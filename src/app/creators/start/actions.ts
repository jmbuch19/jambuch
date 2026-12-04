"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { passesTurnstile } from "@/lib/turnstile";
import { sessionClient } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase-admin";
import { sampleLink } from "@/lib/creators/delivery";
import { OPEN_STATES } from "./limits";
import { sendEmail } from "@/lib/email";
import { alertTo } from "@/lib/creators/team";
import { agentLater } from "@/lib/creators/agent";

// Creator's Space: sign-in by emailed code (no Claude call for anyone who isn't signed in),
// the writer's link to their sample, and withdrawing a request. The question flow itself
// is in flow-actions.ts (docs/CREATORS_QUESTION_FLOW.md).

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function signedInUser() {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  return user?.email ? { id: user.id, email: user.email.toLowerCase() } : null;
}

// ---------------------------------------------------------------- sign-in

export type SignInState = { status: "idle" | "code" | "error"; email?: string; message?: string };

export async function sendCode(prev: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { status: "error", message: "Please enter a valid email address." };
  if (!(await passesTurnstile(String(form.get("cf-turnstile-response") ?? ""), "creator-signin"))) {
    return { status: "error", email, message: "The spam check didn’t go through. Please try again." };
  }
  const origin = (await headers()).get("origin") ?? "https://jambuch.in";
  const { error } = await (await sessionClient()).auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: `${origin}/auth/callback?next=/creators/start` },
  });
  if (error) {
    console.error("creators sign-in email failed:", error.message);
    return { status: "error", email, message: "The email couldn’t be sent. Please wait a minute and try again." };
  }
  return { status: "code", email };
}

export async function verifyCode(prev: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const token = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!EMAIL.test(email) || !/^\d{6,10}$/.test(token)) {
    return { status: "code", email, message: "Please type the number from the email." };
  }
  const { error } = await (await sessionClient()).auth.verifyOtp({ email, token, type: "email" });
  if (error) return { status: "code", email, message: "That code didn’t work. Check the latest email, or send a new one." };
  revalidatePath("/creators/start");
  return { status: "idle" };
}

export async function signOutWriter() {
  await (await sessionClient()).auth.signOut();
  revalidatePath("/creators/start");
}

// ---------------------------------------------------------------- the writer's requests

// A fresh 15-minute link to the writer's own sample (only after the studio sent it, and
// only while its files exist).
export async function listenToSample(id: string): Promise<{ url?: string; error?: string }> {
  const user = await signedInUser();
  if (!user) return { error: "Please sign in again." };
  const { data: row } = await adminClient()
    .from("creator_requests")
    .select("id, user_id, sample_state, sample_key")
    .eq("id", id)
    .maybeSingle();
  if (!row || row.user_id !== user.id || row.sample_state !== "sent" || !row.sample_key) {
    return { error: "This sample isn’t available any more." };
  }
  // The first time the writer opens their sample (evidence if a payment is ever disputed).
  await adminClient().from("creator_requests").update({ sample_listened_at: new Date().toISOString() }).eq("id", id).is("sample_listened_at", null);
  try {
    return { url: await sampleLink(id, row.sample_key) };
  } catch {
    return { error: "The sample couldn’t be opened. Please try again." };
  }
}

// Withdrawn requests keep nothing: their stored story is deleted by the daily job
// within a day (brief §6B), and marked for deletion now. The writer confirms first and may
// say why (withdraw-button.tsx); the reason goes to the studio by email, not into the database.
export async function withdrawRequest(id: string, reason: string): Promise<{ ok: boolean }> {
  const user = await signedInUser();
  if (!user || typeof id !== "string" || !id) return { ok: false };
  const now = new Date().toISOString();
  const { data, error } = await adminClient()
    .from("creator_requests")
    .update({ state: "withdrawn", files_delete_at: now, updated_at: now })
    .eq("id", id)
    .eq("user_id", user.id)
    .in("state", OPEN_STATES)
    .select("id, name, email, sample_state, sample_listened_at")
    .maybeSingle();
  if (error || !data) return { ok: false };
  revalidatePath("/creators/start");

  const why = String(reason ?? "").trim().slice(0, 500);
  const to = await alertTo("reviewer");
  if (to)
    await sendEmail({
      to,
      subject: `Withdrawn: ${data.name || data.email}`,
      text: [
        `${data.name || data.email} withdrew their request.`,
        data.sample_state === "sent"
          ? `Their sample was sent${data.sample_listened_at ? " and they listened to it" : " (not listened to yet)"}.`
          : "No sample had been sent.",
        why ? `\nWhy, in their words:\n${why}` : "\nThey didn't say why.",
        "\nThe story and sample are deleted by the next daily job (08:30 IST). If it was a mistake, it can be restored before then.",
        `https://jambuch.in/admin/creators/${data.id}`,
      ].join("\n"),
    }).catch(() => false);
  await agentLater("withdrawal", data.id, { reason: why, event: "withdrawn" }); // shadow
  return { ok: true };
}

// A short piece whose sample fee already covers the first half (advance ₹0, owner's pricing of 1 Dec 2026): after
// the sample the writer goes ahead with nothing to pay now; the rest is paid before the final download.
export async function goAheadNoAdvance(form: FormData) {
  const user = await signedInUser();
  if (!user) return;
  const id = String(form.get("id") ?? "");
  const { data: r } = await adminClient().from("creator_requests").select("user_id, state, sample_state, quote").eq("id", id).maybeSingle();
  const advance = (r?.quote as { advance?: number } | null)?.advance;
  if (!r || r.user_id !== user.id || r.state !== "submitted" || r.sample_state !== "sent" || advance !== 0) return;
  const { buildOrder } = await import("@/lib/creators/orders");
  await buildOrder(id);
  revalidatePath("/creators/start");
}


// ---------------------------------------------------------------- "Something sounds wrong?" on the sample

export type SampleNote = { id: number; at: number | null; kind: string; word: string | null; say_as: string | null; note: string | null; status: string; voice: boolean };
const NOTE_KINDS = ["word", "pause", "feeling", "other"];
const MAX_NOTES = 20;

// The writer's request with something they can comment on: their sample (sent, not yet ordered), or the preview of
// the full story (owner, 3 Dec 2026; brief §6E: flags on the preview are sent as one batch, and only those are
// corrected).
async function sampleForNotes(id: string) {
  const user = await signedInUser();
  if (!user) return null;
  const { data: r } = await adminClient().from("creator_requests").select("id, user_id, state, sample_state, email, name, preview_round").eq("id", id).maybeSingle();
  if (!r || r.user_id !== user.id) return null;
  if (r.state === "preview") return { user, r, stage: "preview" as const, round: r.preview_round as number };
  if (r.sample_state !== "sent" || r.state !== "submitted") return null;
  return { user, r, stage: "sample" as const, round: 0 };
}

export async function sampleNotes(id: string): Promise<SampleNote[]> {
  const ok = await sampleForNotes(id);
  if (!ok) return [];
  const { data } = await adminClient()
    .from("creator_sample_notes")
    .select("id, at_seconds, kind, word, say_as, note, status, voice_key")
    .eq("request_id", id)
    .eq("stage", ok.stage)
    .eq("round", ok.round)
    .order("created_at");
  return (data ?? []).map((n) => ({ id: n.id, at: n.at_seconds === null ? null : Number(n.at_seconds), kind: n.kind, word: n.word, say_as: n.say_as, note: n.note, status: n.status, voice: !!n.voice_key }));
}

// A short-lived link to upload the writer saying the word (a few seconds from the phone's microphone).
export async function noteVoiceLink(id: string): Promise<{ key?: string; url?: string; error?: string }> {
  const ok = await sampleForNotes(id);
  if (!ok) return { error: "Please sign in again." };
  const { signedPrivatePutUrl } = await import("@/lib/r2");
  const key = `creators/${id}/notes/${Date.now()}.webm`;
  return { key, url: await signedPrivatePutUrl(key, 600) };
}

export async function addSampleNote(
  id: string,
  n: { kind: string; at: number | null; word?: string; say_as?: string; note?: string; voice_key?: string },
): Promise<{ ok: boolean; error?: string; added?: boolean }> {
  const ok = await sampleForNotes(id);
  if (!ok) return { ok: false, error: "Please sign in again." };
  if (!NOTE_KINDS.includes(n.kind)) return { ok: false, error: "Please choose what sounds wrong." };
  const db = adminClient();
  const { count } = await db.from("creator_sample_notes").select("id", { count: "exact", head: true }).eq("request_id", id).eq("stage", ok.stage).eq("round", ok.round);
  if ((count ?? 0) >= MAX_NOTES) return { ok: false, error: `That’s ${MAX_NOTES} notes, our limit for one sample. Reply to our email with anything more.` };
  const one = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max) || null;
  const word = one(n.word, 80);
  const sayAs = one(n.say_as, 120);
  const note = one(n.note, 500);
  if (n.kind === "word" && !word) return { ok: false, error: "Please type the word that sounds wrong." };
  if (n.kind !== "word" && !note) return { ok: false, error: "Please say in a few words what to change." };
  const voiceKey = typeof n.voice_key === "string" && n.voice_key.startsWith(`creators/${id}/notes/`) ? n.voice_key : null;
  const at = typeof n.at === "number" && Number.isFinite(n.at) && n.at >= 0 ? Math.round(n.at * 100) / 100 : null;
  // A word with how it should sound goes straight into the pronunciation list the voice follows.
  const added = n.kind === "word" && !!word && !!sayAs;
  if (added) {
    const { readDraft, saveDraft } = await import("@/lib/creators/files");
    const d = await readDraft(id);
    d.pronunciation = [...(d.pronunciation ?? []).filter((p) => p.word !== word), { word: word!, say_as: sayAs! }];
    await saveDraft(id, d);
  }
  const { error } = await db
    .from("creator_sample_notes")
    .insert({ request_id: id, user_id: ok.user.id, kind: n.kind, at_seconds: at, word, say_as: sayAs, note, voice_key: voiceKey, status: added ? "added" : "open", stage: ok.stage, round: ok.round });
  if (error) return { ok: false, error: "That didn’t save. Please try again." };
  // Preview notes reach the studio as one batch, when the writer sends them.
  if (ok.stage === "preview") {
    revalidatePath("/creators/start");
    return { ok: true, added };
  }
  const { alertTo } = await import("@/lib/creators/team");
  const { sendEmail } = await import("@/lib/email");
  const studio = await alertTo("reviewer");
  if (studio) {
    const when = at === null ? "" : ` at ${Math.floor(at / 60)}:${String(Math.floor(at % 60)).padStart(2, "0")}`;
    await sendEmail({
      to: studio,
      subject: `Sample note from ${ok.r.name || ok.r.email}`,
      text: `${n.kind}${when}: ${word ? `«${word}» → «${sayAs ?? "?"}» ` : ""}${note ?? ""}${voiceKey ? " (with a voice note)" : ""}\nhttps://jambuch.in/admin/creators/${id}`,
    });
  }
  revalidatePath("/creators/start");
  return { ok: true, added };
}

export async function removeSampleNote(id: string, noteId: number): Promise<{ ok: boolean }> {
  const ok = await sampleForNotes(id);
  if (!ok) return { ok: false };
  const db = adminClient();
  const { data: n } = await db.from("creator_sample_notes").select("id, word, status").eq("id", noteId).eq("request_id", id).maybeSingle();
  if (!n || n.status === "fixed") return { ok: false };
  if (n.status === "added" && n.word) {
    const { readDraft, saveDraft } = await import("@/lib/creators/files");
    const d = await readDraft(id);
    d.pronunciation = (d.pronunciation ?? []).filter((p) => p.word !== n.word);
    await saveDraft(id, d);
  }
  await db.from("creator_sample_notes").delete().eq("id", noteId);
  revalidatePath("/creators/start");
  return { ok: true };
}
