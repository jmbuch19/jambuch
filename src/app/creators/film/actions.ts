"use server";

import { sendEmail } from "@/lib/email";
import { adminClient } from "@/lib/supabase-admin";
import { passesTurnstile } from "@/lib/turnstile";
import questions from "@/engine-mirror/engine/order/film-brief.json";
// The engine's own check, mirrored unchanged (engine/filmbrief.mjs; its tests: npm run test:film in the engine).
import { checkBrief, slugOf } from "@/engine-mirror/engine/filmbrief.mjs";

export type BriefState = { status: "idle" | "sent" | "error"; message?: string };

// Must match the action given to the spam check in brief-form.tsx.
const TURNSTILE_ACTION = "film_brief";

// The Director's Brief arrives as a film order (owner, 9 Dec 2026). The questions and the check are the engine's own
// (mirrored unchanged), so the studio's film kit reads this brief exactly as written.
export async function submitBrief(_prev: BriefState, form: FormData): Promise<BriefState> {
  const str = (key: string) => String(form.get(key) ?? "").trim();
  if (str("website")) return { status: "sent" }; // the hidden field bots fill

  const film = str("film").slice(0, 200);
  const name = str("name").slice(0, 120);
  const email = str("email").slice(0, 200);
  const phone = str("phone").slice(0, 40);
  if (!film) return { status: "error", message: "Please give your film a name." };
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: "error", message: "We need an email address to reply to you about the film." };

  let answers: Record<string, unknown> = {};
  try {
    answers = JSON.parse(str("answers") || "{}");
  } catch {
    return { status: "error", message: "Your answers could not be read. Please try again." };
  }
  const brief = { schema: "jambuch.film-brief/1", film, slug: slugOf(film), updated: new Date().toISOString(), contact: { name, email, ...(phone && { phone }) }, answers };
  const check = checkBrief(questions, brief);
  if (check.errors.length) return { status: "error", message: `Something in the brief is not right: ${check.errors[0]}.` };
  if (check.answered < 8) return { status: "error", message: "Please answer at least the first questions (the story, the audience, the length and the look) before sending." };

  if (!(await passesTurnstile(str("cf-turnstile-response"), TURNSTILE_ACTION))) {
    return { status: "error", message: "The spam check didn’t go through. Please try again." };
  }

  try {
    const { error } = await adminClient().from("film_briefs").insert({ film, name: name || null, email, phone: phone || null, brief, answered: check.answered, total: check.total });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error("film_briefs insert failed:", err instanceof Error ? err.message : err);
    return { status: "error", message: "Something went wrong on our side. Your answers are still here; please try again in a little while." };
  }

  const to = process.env.ADMIN_EMAIL;
  if (to) {
    await sendEmail({
      to,
      subject: `New film brief: ${film}`,
      text: [`${name || "Someone"} <${email}> directed a film on jambuch.in.`, `Film: ${film}`, `Answered: ${check.answered} of ${check.total}`, ...check.warnings.slice(0, 6).map((w: string) => `Note: ${w}`), "", "Inbox: https://jambuch.in/admin/film_briefs"].join("\n"),
      replyTo: email,
    }).catch(() => {});
  }
  return { status: "sent" };
}
