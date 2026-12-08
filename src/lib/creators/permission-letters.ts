import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// The rights holder's permission letter (Jaydeep, 8 Dec 2026; migration 20261215000000_permission_letters.sql).
// A writer who declares someone else's work "with written permission" may:
//   - upload the letter now (a phone photo is fine), or
//   - carry on and send it within LETTER_DAYS days, by upload or by email (the owner marks an emailed one received).
// One letter may be owed at a time:
//   - a writer who owes one must upload the next such request's letter to go on;
//   - a writer whose letter is over LETTER_DAYS days late can't start another such request until it arrives.
// The letter is evidence: it lives outside the request's folder (creators/<id>/, deleted after the sample) and stays.

export const LETTER_DAYS = 30;
export const REMIND_DAYS_BEFORE = 7;
// Kept as proof while a rights claim about the work could still be brought (privacy policy §3), then deleted.
export const LETTER_KEEP_YEARS = 3;

export const LETTER_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
export const LETTER_MAX_BYTES = 10 * 1024 * 1024;
export const letterKey = (requestId: string, ext: string) => `creator-evidence/${requestId}/permission-letter.${ext}`;

export const declaresWritten = (answers: Record<string, unknown>) =>
  ["translation", "adaptation", "permission"].includes(String(answers.origin)) && answers.permission === "written";

type OwedRow = { id: string; created_at: string; permission_due_at: string; state: string; sample_state: string | null };

// Letters still owed by this writer on their other requests. A request refused or withdrawn, or closed before any
// sample was made, used nothing of the work, so its letter is no longer owed.
export async function owedLetters(db: SupabaseClient, userId: string, exceptId?: string) {
  let q = db
    .from("creator_requests")
    .select("id, created_at, permission_due_at, state, sample_state")
    .eq("user_id", userId)
    .not("permission_due_at", "is", null)
    .is("permission_received_at", null);
  if (exceptId) q = q.neq("id", exceptId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const owed = ((data ?? []) as OwedRow[]).filter(
    (r) => !["refused", "withdrawn"].includes(r.state) && !(r.state === "closed" && !r.sample_state),
  );
  const now = Date.now();
  return { owed, overdue: owed.filter((r) => Date.parse(r.permission_due_at) < now) };
}

export const dueDate = (from = Date.now()) => new Date(from + LETTER_DAYS * 86400_000).toISOString();
