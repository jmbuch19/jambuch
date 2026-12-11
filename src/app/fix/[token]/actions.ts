"use server";

import { sendEmail } from "@/lib/email";
import { adminClient } from "@/lib/supabase-admin";
import { passesTurnstile } from "@/lib/turnstile";
// The engine's own check, mirrored unchanged (engine/corrections.mjs; its tests: npm run test:corrections in the engine).
import { CORRECTION_SCHEMA, checkCorrection, nextRound } from "@/engine-mirror/engine/corrections.mjs";

export type FixState = { status: "idle" | "sent" | "error"; message?: string; round?: number };

// Must match the action given to the spam check in fix-form.tsx.
const TURNSTILE_ACTION = "corrections";

// Corrections to a delivered piece arrive as the engine's correction list (Jaydeep, 11 Dec 2026). Two rounds by this
// form; the database's unique (link, round) stops a third and a double send.
export async function submitFix(token: string, _prev: FixState, form: FormData): Promise<FixState> {
  const str = (key: string) => String(form.get(key) ?? "").trim();
  if (str("website")) return { status: "sent" }; // the hidden field bots fill

  const db = adminClient();
  const { data: link } = await db.from("correction_links").select("id, project, title, version, length_s, closed").eq("token", token).is("deleted_at", null).maybeSingle();
  if (!link || link.closed) return { status: "error", message: "This corrections link is closed. Please reply to our email instead." };
  const { count } = await db.from("correction_lists").select("id", { count: "exact", head: true }).eq("link_id", link.id).is("deleted_at", null);
  const next = nextRound(count ?? 0);
  if (next.by === "email") return { status: "error", message: "Both rounds by the form are used. Please send anything more by email, with your files attached." };

  const name = str("name").slice(0, 120);
  const email = str("email").slice(0, 200);
  const phone = str("phone").slice(0, 40);
  let items: unknown[] = [];
  try {
    items = JSON.parse(str("items") || "[]");
  } catch {
    return { status: "error", message: "Your corrections could not be read. Please try again." };
  }
  const list = {
    schema: CORRECTION_SCHEMA, project: link.project, ...(link.version && { version: link.version }), round: next.round,
    submitted: new Date().toISOString(), contact: { ...(name && { name }), email, ...(phone && { phone }) },
    items, ...(str("general") && { general: str("general").slice(0, 4000) }),
  };
  const check = checkCorrection(list, { length: link.length_s ?? 0, previous: count ?? 0 });
  if (check.errors.length) return { status: "error", message: `Please check: ${check.errors[0]}.` };

  if (!(await passesTurnstile(str("cf-turnstile-response"), TURNSTILE_ACTION))) {
    return { status: "error", message: "The spam check didn’t go through. Please try again." };
  }

  const { error } = await db.from("correction_lists").insert({ link_id: link.id, round: next.round, name: name || null, email, list, items: check.items.length });
  if (error) {
    if (error.code === "23505") return { status: "error", message: "We already have your list for this round. Thank you; we'll write when the corrected version is ready." };
    console.error("correction_lists insert failed:", error.message);
    return { status: "error", message: "Something went wrong on our side. Your corrections are still here; please try again in a little while." };
  }

  const to = process.env.ADMIN_EMAIL;
  if (to) {
    await sendEmail({
      to,
      subject: `Corrections, round ${next.round}: ${link.title} (${check.items.length})`,
      text: [`${name || "Someone"} <${email}> sent ${check.items.length} correction(s) for "${link.title}".`, "", "The list (save as JSON, then: node scripts/corrections.mjs <file> <project folder>) is attached.", "", "Inbox: https://jambuch.in/admin/correction_lists"].join("\n"),
      replyTo: email,
      attachments: [{ filename: `${link.project}-r${next.round}.json`, content: new TextEncoder().encode(JSON.stringify(list, null, 2)) }],
    }).catch(() => {});
  }
  await sendEmail({
    to: email,
    subject: `We have your corrections: ${link.title}`,
    text: [
      `Thank you${name ? `, ${name}` : ""}. We have your ${check.items.length} correction(s) for "${link.title}" (round ${next.round} of 2).`,
      "We will write when the corrected version is ready.",
      next.round === 1 ? "If we still miss anything, the same link takes one more list." : "After this round, please send anything more by replying to our email, with your files attached.",
      "", "jambuch.in",
    ].join("\n"),
  }).catch(() => {});
  return { status: "sent", round: next.round };
}
