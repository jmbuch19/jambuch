"use server";

import { revalidatePath } from "next/cache";
import { sessionClient } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { signedPrivatePutUrl, uploadPrivate } from "@/lib/r2";
import { STUDIO_FROM, STUDIO_SIGNATURE, alertTo, studioReplyTo } from "@/lib/creators/team";
import { triggerTakeChecks } from "@/lib/creators/take-job";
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
  const { data: p } = await db.from("open_projects").select("id, slug, title, status").eq("slug", slug).maybeSingle();
  if (!p || p.status !== "listed") return { ok: false, error: "This project isn’t open for picking." };
  const firstName = clean(form.get("first_name"), 40);
  if (!firstName) return { ok: false, error: "Please give your first name, for the credits." };
  const parts = form.getAll("parts").map(String).filter(isPart);
  if (!parts.length) return { ok: false, error: "Please choose at least one way to make it yours." };
  if (form.get("agree") !== "1") return { ok: false, error: "Please tick the publishing agreement." };
  const showName = form.get("show_name") === "1";

  const { data: claim, error } = await db
    .from("open_project_claims")
    .insert({ project_id: p.id, user_id: me.id, email: me.email, first_name: firstName, show_name: showName, parts, terms_version: OPEN_TERMS_VERSION })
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
      `${p.title} is yours. It's free, and the finished piece goes on our YouTube channel with your credit: "${creditLine(parts, firstName)}".`,
      "",
      `Please send your first part by ${until}. If nothing arrives in ${CLAIM_DAYS} days, the project goes back to the board for someone else. We'll remind you a few days before.`,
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
const TAKES_PER_SCENE = 3;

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
