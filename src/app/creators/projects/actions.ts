"use server";

import { revalidatePath } from "next/cache";
import { sessionClient } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { signedPrivatePutUrl, uploadPrivate, uploadPublic } from "@/lib/r2";
import { STUDIO_FROM, STUDIO_SIGNATURE, alertTo, studioReplyTo } from "@/lib/creators/team";
import { triggerTakeChecks } from "@/lib/creators/take-job";
import { seal, secretBoxReady } from "@/lib/secret-box";
import { ACCOUNT, IFSC, PAN } from "@/lib/creators/income-share";
import { INCOME_SHARE, OPEN_PERSON, OPEN_POOL, OPEN_REWARDS, OPEN_RULES } from "@/config/open-projects";
import { checksToday, indiaMonth, monthName, personBlock, slotFor } from "@/lib/creators/open-pool";
import { earlyUntil, isFinisher } from "@/lib/creators/open-rewards";
import { episodeDefs, episodeOfScene, makePlan } from "@/lib/creators/open-plan";
import type { Presets } from "@/lib/creators/open-projects";
import {
  CLAIM_DAYS,
  MAX_FILES,
  MAX_TEXT,
  OPEN_TERMS_VERSION,
  claimFields,
  creditLine,
  indiaDate,
  isPart,
  lapsesAt,
  type Claim,
  type Part,
  type Sent,
} from "@/lib/creators/open-projects";

// Open projects: picking one (free; one per login; first come first served), giving it back, and sending the
// writer's part (recordings straight to the private bucket, texts and notes through here). Every check is on the
// server; the database's unique indexes are the last word on "one per project, one per writer".

export type ActResult = { ok: boolean; error?: string };

async function writer() {
  const {
    data: { user },
  } = await (await sessionClient()).auth.getUser();
  return user?.email ? { id: user.id, email: user.email.toLowerCase() } : null;
}

async function liveClaim(userId: string) {
  const { data } = await adminClient().from("open_project_claims").select(claimFields).eq("user_id", userId).eq("state", "active").maybeSingle();
  return (data as Claim | null) ?? null;
}

const clean = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export async function pickProject(slug: string, form: FormData): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const db = adminClient();
  const { data: p } = await db.from("open_projects").select("id, slug, title, status, listed_at, presets").eq("slug", slug).maybeSingle();
  if (!p || p.status !== "listed") return { ok: false, error: "This project isn’t open for picking." };
  // First pick: in its first 24 hours, only for directors who have finished a project.
  const early = earlyUntil(p.listed_at as string | null);
  if (early && !(await isFinisher(me.id))) {
    return { ok: false, error: `For its first day, this project is open to directors who have finished one. It opens to everyone on ${when(early)}.` };
  }
  // Fair shares: one new free project a month; a pause after repeated lapses (src/config/open-projects.ts).
  const blocked = await personBlock(me.id);
  if (blocked) return { ok: false, error: blocked };
  const firstName = clean(form.get("first_name"), 40);
  if (!firstName) return { ok: false, error: "Please give your first name, for the credits." };
  const parts = form.getAll("parts").map(String).filter(isPart);
  if (!parts.length) return { ok: false, error: "Please choose at least one way to make it yours." };
  if (form.get("agree") !== "1") return { ok: false, error: "Please tick the publishing agreement." };
  const showName = form.get("show_name") === "1";
  // The credits pool: the project sets aside its estimate in the first month with room.
  const estimate = Number((p.presets as Presets | null)?.credit_estimate) || OPEN_POOL.defaultEstimate;
  const poolMonth = await slotFor(estimate);

  const { data: claim, error } = await db
    .from("open_project_claims")
    .insert({ project_id: p.id, user_id: me.id, email: me.email, first_name: firstName, show_name: showName, parts, terms_version: OPEN_TERMS_VERSION, pool_month: poolMonth, reserved_credits: estimate })
    .select(claimFields)
    .single();
  if (error) {
    if (error.code === "23505") {
      const mine = await liveClaim(me.id);
      return { ok: false, error: mine ? "You already have a project. Finish it, or give it back, before picking another." : "Someone picked this one a moment ago. Please choose another." };
    }
    console.error("open projects: pick failed", error.message);
    return { ok: false, error: "That didn’t go through. Please try again." };
  }
  const c = claim as Claim;
  const until = indiaDate(lapsesAt(c));
  await sendEmail({
    to: me.email,
    subject: `Open projects: ${p.title} is yours`,
    text: [
      `Dear ${firstName},`,
      "",
      `Thank you for choosing ${p.title}. From today, you are its director.`,
      "",
      "What you can do: lend it your voice, tell it your way, take it into another language, or choose its music and pictures. Saathi guides you at every step, and tells you why.",
      "",
      `How long: it is made episode by episode, about ${OPEN_RULES.sessionHours} hours each, and you have up to ${OPEN_RULES.finishMonths} months. Please send your first part by ${until}; if nothing arrives in ${CLAIM_DAYS} days, the project goes back to the board for someone else.`,
      "",
      `What it costs you: nothing. What you get: your credit ("${creditLine(parts, firstName)}"), your own copy to share, a director's certificate, Saathi's report on your voice, a ₹${OPEN_REWARDS.voucherInr} voucher for a story of your own, and ${INCOME_SHARE.percent}% of the YouTube income for ${INCOME_SHARE.years} years.`,
      "",
      poolMonth !== indiaMonth() ? `When: you can record right away. Our studio makes the episodes from ${monthName(poolMonth)}: we share our studio time fairly between all our directors.` : "",
      "",
      "The terms, in plain words: https://jambuch.in/creators/projects/terms",
      "",
      `Your project: https://jambuch.in/creators/projects/${p.slug}`,
      "",
      ...STUDIO_SIGNATURE,
    ].join("\n"),
    replyTo: studioReplyTo(),
    from: STUDIO_FROM,
  });
  const studio = await alertTo("reviewer");
  if (studio) {
    await sendEmail({
      to: studio,
      subject: `Open project picked: ${p.title}`,
      text: `${firstName} (${me.email}) picked ${p.title} (${parts.join(", ")}). Lapses ${until} if nothing is sent.\nhttps://jambuch.in/admin/creators/projects`,
    });
  }
  revalidatePath("/creators/projects");
  revalidatePath(`/creators/projects/${p.slug}`);
  return { ok: true };
}

export async function releaseProject(): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const c = await liveClaim(me.id);
  if (!c) return { ok: false, error: "You have no open project." };
  const now = new Date().toISOString();
  await adminClient().from("open_project_claims").update({ state: "released", ended_at: now }).eq("id", c.id).eq("state", "active");
  revalidatePath("/creators/projects", "layout");
  return { ok: true };
}

// The writer's choices, changeable while the project is theirs.
export async function updateClaim(form: FormData): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const c = await liveClaim(me.id);
  if (!c) return { ok: false, error: "You have no open project." };
  const parts = form.getAll("parts").map(String).filter(isPart);
  if (!parts.length) return { ok: false, error: "Please keep at least one way to make it yours." };
  const credit = clean(form.get("credit_name"), 80) || null;
  await adminClient()
    .from("open_project_claims")
    .update({ parts, show_name: form.get("show_name") === "1", credit_name: credit, last_activity_at: new Date().toISOString() })
    .eq("id", c.id);
  revalidatePath("/creators/projects", "layout");
  return { ok: true };
}

async function record(c: Claim, add: Sent[], extra: Record<string, unknown> = {}) {
  const now = new Date().toISOString();
  await adminClient()
    .from("open_project_claims")
    .update({ sent: [...(c.sent ?? []), ...add], started_at: c.started_at ?? now, last_activity_at: now, ...extra })
    .eq("id", c.id);
  if (!c.started_at) {
    const studio = await alertTo("reviewer");
    if (studio) await sendEmail({ to: studio, subject: `Open project started by ${c.first_name}`, text: `${c.first_name} sent their first part.\nhttps://jambuch.in/admin/creators/projects` });
  }
}

const AUDIO = /\.(mp3|m4a|aac|wav|ogg|opus|webm|flac)$/i;
const safeName = (n: string) => n.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "take";

// Step 1 of a recording upload: one short-lived PUT link per file, straight to the private bucket.
// A scene has at most this many takes (the home PC's rule): we pick the best.
const TAKES_PER_SCENE = OPEN_RULES.takesPerScene;

// Saathi's plan for this claim (episodes from the home PC's presets; the 24-hour lock).
async function planFor(c: Claim) {
  const { data: pj } = await adminClient().from("open_projects").select("presets, minutes").eq("id", c.project_id).single();
  return makePlan(episodeDefs((pj?.presets ?? {}) as Presets, pj?.minutes ?? null), c.claimed_at, c.episodes_sent ?? {});
}
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

// Why a scene can't be recorded now, in plain words (null: it can).
async function episodeClosed(c: Claim, scene: number): Promise<string | null> {
  const plan = await planFor(c);
  const e = episodeOfScene(plan, scene);
  if (!e) return "That scene isn’t part of this story.";
  if (e.state === "sent") return `${e.title} is with our studio now. Thank you!`;
  if (e.state === "locked") return `${e.title} opens on ${when(e.opensAt!)}, 24 hours after you sent the one before. Rest your voice till then.`;
  if (e.state === "waiting") return `Please finish and send episode ${e.n - 1} first.`;
  return null;
}

// The director sends an episode to the studio: each of its scenes has a take, none still being checked. The next
// episode opens 24 hours later (the owner's daily rhythm; the studio makes it meanwhile).
export async function sendEpisode(n: number): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const c = await liveClaim(me.id);
  if (!c) return { ok: false, error: "You have no open project." };
  const plan = await planFor(c);
  const e = plan.episodes.find((x) => x.n === n);
  if (!e || e.state !== "open") return { ok: false, error: "This episode can’t be sent now." };
  const { data: takes } = await adminClient().from("open_project_takes").select("scene, status").eq("claim_id", c.id);
  const mine = (takes ?? []).filter((t) => (e.scenes ? e.scenes.includes(t.scene as number) : true));
  if (c.parts.includes("voice")) {
    if (mine.some((t) => t.status === "checking")) return { ok: false, error: "Saathi is still listening to a take. Please wait a minute." };
    const missing = (e.scenes ?? []).filter((s) => !mine.some((t) => t.scene === s));
    if (missing.length) return { ok: false, error: `Scene${missing.length > 1 ? "s" : ""} ${missing.join(", ")} still need${missing.length > 1 ? "" : "s"} a recording.` };
    if (!mine.length) return { ok: false, error: "Please record this episode first." };
  }
  const now = new Date().toISOString();
  await adminClient()
    .from("open_project_claims")
    .update({ episodes_sent: { ...(c.episodes_sent ?? {}), [String(n)]: now }, last_activity_at: now, started_at: c.started_at ?? now })
    .eq("id", c.id);
  const studio = await alertTo("reviewer");
  if (studio) await sendEmail({ to: studio, subject: `Open project: ${c.first_name} sent ${e.title}`, text: `${c.first_name} sent ${e.title} (${plan.episodes.length} in all).\nhttps://jambuch.in/admin/creators/projects` });
  revalidatePath("/creators/projects", "layout");
  return { ok: true };
}

// The welcome screen has been read.
export async function welcomed(): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false };
  const c = await liveClaim(me.id);
  if (c && !c.welcomed_at) await adminClient().from("open_project_claims").update({ welcomed_at: new Date().toISOString() }).eq("id", c.id);
  return { ok: true };
}

async function takesOf(claimId: number, scene: number) {
  const { data } = await adminClient().from("open_project_takes").select("take").eq("claim_id", claimId).eq("scene", scene);
  return (data ?? []).map((x) => x.take as number);
}

// Step 1 of a recording upload: one short-lived PUT link per take, straight to the private bucket.
export async function recordingLinks(names: string[], scene: number): Promise<{ ok: boolean; error?: string; links?: { key: string; url: string; name: string }[] }> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const c = await liveClaim(me.id);
  if (!c || !c.parts.includes("voice")) return { ok: false, error: "Recordings are for a project you voice yourself." };
  if (!Number.isInteger(scene) || scene < 1 || scene > 60) return { ok: false, error: "Please choose the scene first." };
  if ((await checksToday(me.id)) >= OPEN_PERSON.checksPerDay) return { ok: false, error: `That’s ${OPEN_PERSON.checksPerDay} takes today, our daily limit. Rest your voice: you can send more tomorrow.` };
  const closed = await episodeClosed(c, scene);
  if (closed) return { ok: false, error: closed };
  const files = names.map(String).filter((n) => AUDIO.test(n));
  if (!files.length) return { ok: false, error: "Please choose audio files (mp3, m4a, wav, ogg…)." };
  const have = (await takesOf(c.id, scene)).length;
  if (have + files.length > TAKES_PER_SCENE) {
    return { ok: false, error: have >= TAKES_PER_SCENE ? `Scene ${scene} already has ${TAKES_PER_SCENE} takes, our limit: we’ll use the best one.` : `Scene ${scene} can take ${TAKES_PER_SCENE - have} more.` };
  }
  if ((c.sent ?? []).filter((s) => s.kind === "audio").length + files.length > MAX_FILES) return { ok: false, error: `Up to ${MAX_FILES} recordings per project.` };
  const stamp = Date.now();
  const links = await Promise.all(
    files.map(async (name, i) => {
      const key = `open-projects/${c.id}/voice/s${scene}-${stamp}-${i}-${safeName(name)}`;
      return { key, name, url: await signedPrivatePutUrl(key) };
    }),
  );
  return { ok: true, links };
}

// Step 2: the browser has uploaded; record what arrived as takes of the scene, and start Saathi's check.
export async function recordingsSent(files: { key: string; name: string; bytes: number }[], scene: number): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const c = await liveClaim(me.id);
  if (!c) return { ok: false, error: "You have no open project." };
  const prefix = `open-projects/${c.id}/voice/s${scene}-`;
  const ok = files.filter((f) => typeof f.key === "string" && f.key.startsWith(prefix) && !f.key.includes(".."));
  if (!ok.length) return { ok: false, error: "Nothing arrived. Please try again." };
  const at = new Date().toISOString();
  const used = await takesOf(c.id, scene);
  const rows: { claim_id: number; key: string; name: string; bytes: number; scene: number; take: number }[] = [];
  for (const f of ok) {
    const take = [1, 2, 3].find((n) => !used.includes(n));
    if (!take) break;
    used.push(take);
    rows.push({ claim_id: c.id, key: f.key, name: clean(f.name, 120), bytes: Math.max(0, Number(f.bytes) || 0), scene, take });
  }
  if (!rows.length) return { ok: false, error: `Scene ${scene} already has ${TAKES_PER_SCENE} takes.` };
  const { error } = await adminClient().from("open_project_takes").insert(rows);
  if (error) {
    console.error("open projects: takes not recorded", error.message);
    return { ok: false, error: "That didn’t go through. Please try again." };
  }
  await record(c, rows.map((r) => ({ kind: "audio" as const, part: "voice" as Part, key: r.key, name: `Scene ${scene}, take ${r.take} (${r.name})`, bytes: r.bytes, at })));
  await triggerTakeChecks(c.id);
  revalidatePath("/creators/projects", "layout");
  return { ok: true };
}

// An adapted telling or a translation, as text.
export async function sendText(part: string, form: FormData): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const c = await liveClaim(me.id);
  if (!c) return { ok: false, error: "You have no open project." };
  if (part !== "telling" && part !== "language") return { ok: false, error: "Unknown part." };
  if (!c.parts.includes(part)) return { ok: false, error: "Add this part to your project first." };
  const text = String(form.get("text") ?? "").replace(/\r\n?/g, "\n").trim();
  if (text.length < 200) return { ok: false, error: "Please send at least a few paragraphs." };
  if (text.length > MAX_TEXT) return { ok: false, error: `Up to ${MAX_TEXT.toLocaleString("en-IN")} characters.` };
  const key = `open-projects/${c.id}/${part}/${Date.now()}.txt`;
  await uploadPrivate(key, new TextEncoder().encode(text).buffer as ArrayBuffer, "text/plain; charset=utf-8");
  await record(c, [{ kind: "text", part, key, name: part === "telling" ? "Adapted text" : "Translation", chars: text.length, at: new Date().toISOString() }]);
  revalidatePath("/creators/projects", "layout");
  return { ok: true };
}

// The writer's direction: voices, music, sounds, pictures, in their words.
export async function sendDirection(form: FormData): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const c = await liveClaim(me.id);
  if (!c) return { ok: false, error: "You have no open project." };
  if (!c.parts.includes("direction")) return { ok: false, error: "Add direction to your project first." };
  const notes = String(form.get("notes") ?? "").trim().slice(0, 4000);
  if (notes.length < 20) return { ok: false, error: "Please say a little more: a sentence or two at least." };
  await record(c, [], { direction_notes: notes });
  revalidatePath("/creators/projects", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------- the creator page on vartavishva.in

const HANDLE = /^[a-z0-9][a-z0-9-]{2,30}$/;
const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// A director with a published project keeps a small public page: name, a few lines, a link and a photo.
export async function saveProfile(form: FormData): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const db = adminClient();
  const { count } = await db.from("open_project_claims").select("id", { count: "exact", head: true }).eq("user_id", me.id).eq("state", "published");
  if (!count) return { ok: false, error: "Your creator page opens once your first project is published." };
  const handle = String(form.get("handle") ?? "").trim().toLowerCase();
  if (!HANDLE.test(handle)) return { ok: false, error: "The page address: 3 to 31 small letters, digits or dashes, for example asha-patel." };
  const name = clean(form.get("display_name"), 60);
  if (!name) return { ok: false, error: "Please give the name to show." };
  const bio = String(form.get("bio") ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 600) || null;
  const linkRaw = clean(form.get("link"), 300);
  const link = linkRaw ? (/^https:\/\/[^\s]+$/.test(linkRaw) ? linkRaw : null) : null;
  if (linkRaw && !link) return { ok: false, error: "The link must start with https://" };
  let photo_url: string | undefined;
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    const ext = PHOTO_TYPES[photo.type];
    if (!ext) return { ok: false, error: "The photo must be a JPG, PNG or WebP." };
    if (photo.size > 2 * 1024 * 1024) return { ok: false, error: "Please choose a photo under 2 MB." };
    photo_url = await uploadPublic(`creators/profiles/${me.id}/${Date.now()}.${ext}`, await photo.arrayBuffer(), photo.type);
  }
  const { error } = await db
    .from("creator_profiles")
    .upsert({ user_id: me.id, handle, display_name: name, bio, link, ...(photo_url ? { photo_url } : {}), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return { ok: false, error: error.code === "23505" ? "That page address is taken. Please try another." : "That didn’t save. Please try again." };
  revalidatePath("/creators/projects/mine");
  return { ok: true };
}

// ---------------------------------------------------------------- PAN and bank, for the income share

// Saved encrypted (src/lib/secret-box.ts); only the last digits stay readable, for display.
export async function savePayee(form: FormData): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  if (!secretBoxReady()) return { ok: false, error: "We can’t save these details just yet. Please try again in a day or two." };
  const db = adminClient();
  const { count } = await db.from("open_project_claims").select("id", { count: "exact", head: true }).eq("user_id", me.id).eq("state", "published");
  if (!count) return { ok: false, error: "These are needed only once a project of yours is published." };
  const name = clean(form.get("legal_name"), 120);
  if (name.length < 2) return { ok: false, error: "Please give your name as it is on your PAN card and bank account." };
  const pan = String(form.get("pan") ?? "").trim().toUpperCase().replace(/\s+/g, "");
  const account = String(form.get("account") ?? "").replace(/\s+/g, "");
  const ifsc = String(form.get("ifsc") ?? "").trim().toUpperCase();
  if (pan && !PAN.test(pan)) return { ok: false, error: "A PAN has 10 characters: 5 letters, 4 digits, 1 letter (for example ABCDE1234F)." };
  if (account && !ACCOUNT.test(account)) return { ok: false, error: "The account number should be 9 to 18 digits." };
  if (account && !IFSC.test(ifsc)) return { ok: false, error: "The IFSC code has 11 characters, for example SBIN0001234." };
  const { data: had } = await db.from("creator_payees").select("user_id").eq("user_id", me.id).maybeSingle();
  if (!had && !pan && !account) return { ok: false, error: "Please give your PAN and your bank account." };
  const row: Record<string, unknown> = { user_id: me.id, legal_name: name, updated_at: new Date().toISOString() };
  if (pan) Object.assign(row, { pan_enc: seal(pan), pan_last4: pan.slice(-4) });
  if (account) Object.assign(row, { bank_enc: seal(JSON.stringify({ account, ifsc })), bank_last4: account.slice(-4), ifsc });
  const { error } = await db.from("creator_payees").upsert(row, { onConflict: "user_id" });
  if (error) return { ok: false, error: "That didn’t save. Please try again." };
  revalidatePath("/creators/projects/mine");
  return { ok: true };
}

// "Keep this take: it was meant": the director keeps a take Saathi suggested redoing; the studio hears it with their note.
export async function keepTake(takeId: number, note: string): Promise<ActResult> {
  const me = await writer();
  if (!me) return { ok: false, error: "Please sign in first." };
  const c = await liveClaim(me.id);
  if (!c) return { ok: false, error: "You have no open project." };
  const { data: t } = await adminClient().from("open_project_takes").select("id, status").eq("id", takeId).eq("claim_id", c.id).maybeSingle();
  if (!t || t.status !== "retake") return { ok: false, error: "This take can’t be kept now." };
  await adminClient()
    .from("open_project_takes")
    .update({ status: "kept", kept_note: note.replace(/\s+/g, " ").trim().slice(0, 300) || null })
    .eq("id", takeId);
  revalidatePath("/creators/projects", "layout");
  return { ok: true };
}
