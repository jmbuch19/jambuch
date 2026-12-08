"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { adminClient } from "@/lib/supabase-admin";

// Jaydeep marks a shadow suggestion right or wrong (docs/agent-studio-design.md: 20 right in a row, then the owner's yes).
// It answers with what happened, so the button can say "Saved" or the real reason it didn't save (8 Dec 2026: a click
// saved nothing and showed nothing, and the server log had no trace).
export type MarkResult = { ok: boolean; message: string } | null;
export async function markSuggestion(_prev: MarkResult, form: FormData): Promise<MarkResult> {
  await requireAdmin();
  const id = Number(form.get("id"));
  const mark = String(form.get("mark") ?? "");
  if (!Number.isInteger(id) || !["right", "wrong", "clear"].includes(mark)) {
    console.error("agent mark: bad form", { id: String(form.get("id")), mark });
    return { ok: false, message: `Not saved: the form sent id “${String(form.get("id"))}” and mark “${mark}”.` };
  }
  const note = String(form.get("note") ?? "").trim().slice(0, 500) || null;
  const { data, error } = await adminClient()
    .from("agent_suggestions")
    .update(mark === "clear" ? { mark: null, mark_note: null, marked_at: null } : { mark, mark_note: note, marked_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) {
    console.error("agent mark: not saved", { id, mark, error: error?.message ?? "no row with that id" });
    return { ok: false, message: `Not saved: ${error?.message ?? "no suggestion with that id"}.` };
  }
  console.log("agent mark: saved", { id, mark });
  revalidatePath("/admin/creators/desk");
  const rid = String(form.get("request_id") ?? "");
  if (rid) revalidatePath(`/admin/creators/${rid}`);
  return { ok: true, message: mark === "clear" ? "Cleared." : "Saved." };
}

// Replay: run the agent now on today's waiting cases that have no suggestion yet (held requests, open notes), so we
// needn't wait for new requests. At most 4 per click; shadow mode, so nothing changes for anyone.
export async function replayWaiting(): Promise<void> {
  await requireAdmin();
  const db = adminClient();
  const { runAgent } = await import("@/lib/creators/agent");
  const { data: held } = await db.from("creator_requests").select("id, sample_state, needs_human_why").eq("state", "needs_human");
  const { data: sampleHeld } = await db.from("creator_requests").select("id").eq("state", "submitted").not("needs_human_why", "is", null);
  const { data: noted } = await db.from("creator_sample_notes").select("request_id").eq("status", "open");
  const { data: done } = await db.from("agent_suggestions").select("request_id, job");
  const has = new Set((done ?? []).map((d) => `${d.job}:${d.request_id}`));
  const queue: { job: "hold" | "sample_hold" | "notes"; id: string }[] = [
    ...(held ?? []).map((r) => ({ job: "hold" as const, id: r.id as string })),
    ...(sampleHeld ?? []).map((r) => ({ job: "sample_hold" as const, id: r.id as string })),
    ...[...new Set((noted ?? []).map((n) => n.request_id as string))].map((id) => ({ job: "notes" as const, id })),
  ].filter((q) => !has.has(`${q.job}:${q.id}`));
  for (const q of queue.slice(0, 4)) await runAgent(q.job, q.id, { trigger: "replay" });
  revalidatePath("/admin/creators/desk");
}
