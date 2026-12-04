import "server-only";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { alertTo, STUDIO_FROM, STUDIO_SIGNATURE, studioReplyTo } from "./team";
import { LIMITS } from "./limits";
import { agentLater } from "./agent";

// The end of an order (brief §4 steps 8–9, §6B, §6E; owner, 3 Dec 2026). See the migration
// 20261208000000_final_delivery.sql for the states. The studio uploads, by hand until the engine bridge:
//   preview  creators/<id>/preview/<file>  watermarked, for the writer to approve or flag
//   final    creators/<id>/final/<file>    the clean, mixed files (delivery.ts refuses stems and parts)

export type Stage = "preview" | "final";
export type DeliveryKind = "audio" | "video" | "captions" | "thumbnail" | "credits";
export type Delivery = { stage: Stage; kind: DeliveryKind; key: string; name: string; bytes: number; at: string };

export const STAGE_KINDS: Record<Stage, DeliveryKind[]> = {
  preview: ["audio", "video"],
  final: ["audio", "video", "captions", "thumbnail", "credits"],
};
export const EXTENSIONS: Record<DeliveryKind, string[]> = {
  audio: ["mp3", "wav"],
  video: ["mp4"],
  captions: ["srt"],
  thumbnail: ["png", "jpg"],
  credits: ["txt", "pdf"],
};

export const deliveriesOf = (r: { deliveries?: unknown }) => ((r.deliveries ?? []) as Delivery[]).filter((d) => d && d.key);
export const keyPrefix = (id: string, stage: Stage) => `creators/${id}/${stage}/`;
export const safeName = (n: string) => n.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "file";

const DAY = 86400_000;
const deleteAt = (from: number, days: number = LIMITS.deleteDaysAfterDelivery) => new Date(from + days * DAY).toISOString();
export const dayOf = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

type Lang = "gu" | "hi" | null;
const langOf = (l: unknown): Lang => (l === "gu" || l === "hi" ? l : null);

async function tell(r: { email: string; name: string | null }, subject: string, lines: string[]) {
  return sendEmail({
    to: r.email,
    subject,
    text: [`Dear ${r.name || "writer"},`, "", ...lines, "", ...STUDIO_SIGNATURE].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n"),
    replyTo: studioReplyTo(),
    from: STUDIO_FROM,
  });
}

// The studio sends the preview (first time or after corrections). The 14-day clock starts (owner, 3 Dec 2026: a
// preview not paid for closes the order at day 14, with reminders on days 7 and 12); the writer's open notes on the
// last preview are marked fixed.
export async function sendPreview(id: string): Promise<{ ok: boolean; error?: string }> {
  const db = adminClient();
  const { data: r } = await db.from("creator_requests").select("id, state, email, name, language, deliveries, preview_round, quote").eq("id", id).maybeSingle();
  if (!r) return { ok: false, error: "Request not found." };
  if (!["ordered", "changes_requested", "preview"].includes(r.state)) return { ok: false, error: "The preview is sent once the order is in production." };
  const files = deliveriesOf(r);
  if (!files.some((f) => f.stage === "preview")) return { ok: false, error: "Upload the watermarked preview first." };
  if (!files.some((f) => f.stage === "final" && (f.kind === "audio" || f.kind === "video")))
    return { ok: false, error: "Upload the clean files too: they unlock the moment the writer pays." };
  const now = Date.now();
  const del = deleteAt(now, LIMITS.previewDays);
  const round = r.state === "preview" ? r.preview_round : r.preview_round + 1;
  await db
    .from("creator_requests")
    .update({ state: "preview", preview_sent_at: new Date(now).toISOString(), preview_round: round, files_delete_at: del, delivery_reminders: 0, updated_at: new Date(now).toISOString() })
    .eq("id", id);
  await db.from("creator_sample_notes").update({ status: "fixed", fixed_at: new Date(now).toISOString() }).eq("request_id", id).eq("stage", "preview").in("status", ["open", "added"]).lt("round", round);
  const final = (r.quote as { final?: number } | null)?.final ?? 0;
  const lang = langOf(r.language);
  await tell(
    r,
    lang === "gu" ? "તમારી વાર્તાનો પ્રિવ્યૂ તૈયાર છે · Your preview is ready" : lang === "hi" ? "आपकी कहानी का प्रिव्यू तैयार है · Your preview is ready" : "Creator's Space: your preview is ready",
    [
      lang === "gu" ? "તમારી આખી વાર્તાનો પ્રિવ્યૂ (વૉટરમાર્ક સાથે) તૈયાર છે. સાંભળો/જુઓ, અને કંઈ ખોટું લાગે તો એ જ ક્ષણે નોંધ મોકલો." : "",
      lang === "hi" ? "आपकी पूरी कहानी का प्रिव्यू (वॉटरमार्क के साथ) तैयार है। सुनें/देखें, और कुछ गलत लगे तो उसी पल नोट भेजें।" : "",
      "The preview of your full story is ready (watermarked). Listen or watch, and if anything is wrong, flag it at that moment: we correct only what you flag.",
      `When you are happy with it, approve it and pay the final ₹${final.toLocaleString("en-IN")}; the clean files unlock straight away.`,
      "https://jambuch.in/creators/start",
      "",
      `Your files will be deleted on ${dayOf(del)} if the order isn't completed by then (the advance is not refunded). Sending corrections stops this clock.`,
    ],
  );
  return { ok: true };
}

// The writer sends their flags as one batch: the studio corrects only those; the deletion clock stops while it works.
export async function correctionsRequested(id: string, userId: string): Promise<{ ok: boolean; error?: string }> {
  const db = adminClient();
  const { data: r } = await db.from("creator_requests").select("id, user_id, state, email, name, preview_round").eq("id", id).maybeSingle();
  if (!r || r.user_id !== userId || r.state !== "preview") return { ok: false, error: "This preview can't be changed now." };
  const { data: notes } = await db.from("creator_sample_notes").select("kind, at_seconds, word, say_as, note, voice_key").eq("request_id", id).eq("stage", "preview").eq("round", r.preview_round).in("status", ["open", "added"]);
  if (!notes?.length) return { ok: false, error: "Flag at least one moment first." };
  await db.from("creator_requests").update({ state: "changes_requested", files_delete_at: null, updated_at: new Date().toISOString() }).eq("id", id).eq("state", "preview");
  const mmss = (s: number | null) => (s === null ? "" : ` at ${Math.floor(Number(s) / 60)}:${String(Math.floor(Number(s) % 60)).padStart(2, "0")}`);
  const studio = await alertTo("reviewer");
  if (studio)
    await sendEmail({
      to: studio,
      subject: `Preview corrections from ${r.name || r.email} (${notes.length})`,
      text: [
        ...notes.map((n) => `- ${n.kind}${mmss(n.at_seconds)}: ${n.word ? `«${n.word}» → «${n.say_as ?? "?"}» ` : ""}${n.note ?? ""}${n.voice_key ? " (voice note)" : ""}`),
        "",
        "Only the flagged items are corrected (brief §6E). Upload the new preview and send it again.",
        `https://jambuch.in/admin/creators/${id}`,
      ].join("\n"),
    });
  await agentLater("notes", id, { event: "preview corrections sent" }); // shadow
  await tell(r, "Creator's Space: we have your corrections", [
    `We have your ${notes.length} note${notes.length > 1 ? "s" : ""} on the preview. We correct exactly those and send you the preview again; a mistake of ours costs you nothing.`,
    "Your files are not deleted while we work on it.",
  ]);
  return { ok: true };
}

// The final payment is in (Razorpay, or the admin's "received" button): the clean files unlock, and the 7-day clock
// starts again from this delivery (brief §6B).
export async function unlockFinal(id: string): Promise<boolean> {
  const db = adminClient();
  const now = Date.now();
  const del = deleteAt(now);
  const { data: rows } = await db
    .from("creator_requests")
    .update({ state: "delivered", delivered_at: new Date(now).toISOString(), files_delete_at: del, delivery_reminders: 0, updated_at: new Date(now).toISOString() })
    .eq("id", id)
    .in("state", ["preview", "changes_requested"])
    .select("id, email, name, language");
  const r = rows?.[0];
  if (!r) return false;
  const lang = langOf(r.language);
  await tell(
    r,
    lang === "gu" ? "તમારી ફાઇલો ડાઉનલોડ માટે તૈયાર · Your files are ready" : lang === "hi" ? "आपकी फ़ाइलें डाउनलोड के लिए तैयार · Your files are ready" : "Creator's Space: your files are ready to download",
    [
      lang === "gu" ? `તમારી વાર્તાની ક્લીન ફાઇલો તૈયાર છે. ${dayOf(del)} પહેલાં ડાઉનલોડ કરી લો: પછી બધું કાયમ માટે ડિલીટ થશે.` : "",
      lang === "hi" ? `आपकी कहानी की क्लीन फ़ाइलें तैयार हैं। ${dayOf(del)} से पहले डाउनलोड कर लें: उसके बाद सब हमेशा के लिए मिट जाएगा।` : "",
      "Thank you. The clean files of your story are ready:",
      "https://jambuch.in/creators/start",
      "",
      `Your files will be deleted on ${dayOf(del)}. Please download them before then and keep your own copy safe. Downloading ends refunds.`,
    ],
  );
  return true;
}

// The daily job: reminders at day 5 and day 6 (urgent) for clean files; for a preview on day 7 and day 12 (7 and 2
// days left); at day 6 the admin hears of clean files not yet downloaded (the team may call).
export async function deliveryReminders(now: string) {
  const db = adminClient();
  const t = Date.parse(now);
  const { data: rows } = await db
    .from("creator_requests")
    .select("id, state, email, name, files_delete_at, delivery_reminders, downloaded_at")
    .in("state", ["preview", "delivered"])
    .is("files_purged_at", null)
    .gt("files_delete_at", now)
    .lte("files_delete_at", new Date(t + Math.max(2, ...LIMITS.previewReminderDaysLeft) * DAY).toISOString())
    .limit(200);
  let sent = 0;
  for (const r of rows ?? []) {
    const left = Date.parse(r.files_delete_at) - t;
    // How many reminders are due by now: clean files at 2 days and 1 day left; a preview at 7 and 2 days left.
    const [first, second] = r.state === "delivered" ? [2, 1] : LIMITS.previewReminderDaysLeft;
    const due = left <= second * DAY ? 2 : left <= first * DAY ? 1 : 0;
    if (!due || r.delivery_reminders >= due) continue;
    const day = dayOf(r.files_delete_at);
    const urgent = due === 2;
    const ok =
      r.state === "delivered"
        ? await tell(r, `${urgent ? "Urgent: " : ""}your files will be deleted on ${day}`, [
            r.downloaded_at ? "You have downloaded your files. If you need them again, download them now:" : "You haven't downloaded your files yet. Please download them now:",
            "https://jambuch.in/creators/start",
            "",
            `On ${day} everything is deleted for good and can't be recovered.`,
          ])
        : await tell(r, `${urgent ? "Reminder: " : ""}Your preview: the order closes on ${day}`, [
            "Your preview is waiting. Approve it and pay the final to get your clean files, or flag what to correct:",
            "https://jambuch.in/creators/start",
            "",
            `If nothing happens by ${day}, the order closes and the files are deleted.`,
          ]);
    if (!ok) continue;
    await db.from("creator_requests").update({ delivery_reminders: due }).eq("id", r.id);
    sent++;
    if (urgent && r.state === "delivered" && !r.downloaded_at) {
      const admin = await alertTo("reviewer");
      if (admin) await sendEmail({ to: admin, subject: `Not downloaded, deleted in 24 h: ${r.name || r.email}`, text: `The clean files aren't downloaded yet; deleted on ${day}. Maybe call them.\nhttps://jambuch.in/admin/creators/${r.id}` });
    }
  }
  return sent;
}
