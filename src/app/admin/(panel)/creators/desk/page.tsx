import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { agentSettings } from "@/lib/creators/agent";
import { briefVersion, type Job } from "@/lib/creators/agent-core";
import { markSuggestion, replayWaiting } from "./actions";
import a from "../../../admin.module.css";

// The studio agent in shadow mode (docs/agent-studio-design.md): what it would have done, beside what happened.
// Jaydeep marks each one right or wrong. A job moves to the agent after 20 right in a row and the owner's yes.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const JOB: Record<string, string> = {
  hold: "Request held for review",
  sample_hold: "Paid sample held",
  notes: "Writer's notes",
  withdrawal: "Withdrawal",
  morning: "Morning summary",
};
const ACTION: Record<string, string> = {
  let_continue: "let it continue",
  refuse: "refuse",
  ask_writer: "ask the writer",
  wait_for_owner: "wait for you",
  remake: "remake the sample",
  send_as_is: "send as is",
  tell_writer_delay: "tell the writer about a delay",
  sort_notes: "sort the notes",
  call_worth_it: "a call is worth it",
  let_go: "let it go",
  summary: "summary",
};
const pre = { whiteSpace: "pre-wrap" as const, fontSize: 13, margin: "4px 0" };

// The run of rights at the end of a job's marks: one wrong restarts it.
function streak(marks: (string | null)[]) {
  let n = 0;
  for (const m of marks) {
    if (m === "right") n++;
    else if (m === "wrong") n = 0;
  }
  return n;
}

export default async function DeskAgentPage() {
  const { db } = await requireAdmin();
  const s = await agentSettings();
  const { data: rows } = await db
    .from("agent_suggestions")
    .select("id, run_id, request_id, job, action, reason, writer_email, note_for_owner, note_sorting, state_at_suggestion, why_at_suggestion, mark, mark_note, created_at, agent_runs(brief)")
    .order("created_at", { ascending: false })
    .limit(100);
  const ids = [...new Set((rows ?? []).map((r) => r.request_id).filter(Boolean))] as string[];
  const { data: reqs } = ids.length ? await db.from("creator_requests").select("id, name, state, needs_human_why").in("id", ids) : { data: [] };
  const byId = new Map((reqs ?? []).map((r) => [r.id, r]));
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  const { data: runs } = await db.from("agent_runs").select("job, status, cost_usd, error, started_at").gte("started_at", since).order("started_at", { ascending: false });
  const todayStart = new Date().toISOString().slice(0, 10);
  const todayUsd = (runs ?? []).filter((r) => r.started_at >= todayStart).reduce((x, r) => x + Number(r.cost_usd), 0);
  const weekUsd = (runs ?? []).reduce((x, r) => x + Number(r.cost_usd), 0);
  const problems = (runs ?? []).filter((r) => r.status !== "ok" && r.status !== "running").slice(0, 10);

  // Oldest first for the streak, counting only suggestions made with today's brief: a changed brief starts again.
  const briefOf = (r: { agent_runs?: unknown }) => {
    const x = Array.isArray(r.agent_runs) ? r.agent_runs[0] : r.agent_runs;
    return (x as { brief?: string | null } | null)?.brief ?? null;
  };
  const marksByJob: Record<string, (string | null)[]> = {};
  for (const r of [...(rows ?? [])].reverse()) if (briefOf(r) === briefVersion(r.job as Job)) (marksByJob[r.job] ??= []).push(r.mark);

  return (
    <>
      <p className={a.crumb}>
        <Link href="/admin/creators">← Creator’s Space requests</Link>
      </p>
      <h1 className={a.title}>Studio agent (shadow mode)</h1>
      <p className={a.intro}>
        It writes what it <b>would</b> do; nothing reaches a writer. Mark each one ✓ or ✗. A job can pass to the agent after
        20 right in a row and your yes. Money stays with you. {s.enabled ? "On." : <b>Off.</b>} Caps: US${s.run_cap_usd} a run,
        US${s.day_cap_usd} a day (settings key creators.agent). When its instructions, tools or model change, the count
        starts again; the test set (evals/studio-agent) is run before such a change goes live. Spent today US${todayUsd.toFixed(2)}, last 7 days US$
        {weekUsd.toFixed(2)}.
      </p>

      <table className={a.table}>
        <thead>
          <tr>
            <th>Job</th>
            <th>Mode</th>
            <th>Right in a row (this brief)</th>
            <th>Brief</th>
          </tr>
        </thead>
        <tbody>
          {Object.keys(JOB).map((j) => (
            <tr key={j}>
              <td>{JOB[j]}</td>
              <td>{s.jobs[j as keyof typeof s.jobs]}</td>
              <td>{j === "morning" ? "—" : `${streak(marksByJob[j] ?? [])} / 20`}</td>
              <td className={a.mutedSmall}>{briefVersion(j as Job)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <form action={replayWaiting} className={a.actions}>
        <button type="submit" className={a.secondary}>
          Run it now on waiting cases without a suggestion (up to 4)
        </button>
      </form>

      {problems.length > 0 && (
        <div className={a.warn}>
          <b>Runs that didn’t finish (7 days):</b>
          <ul>
            {problems.map((p, i) => (
              <li key={i}>
                {JOB[p.job]} · {p.status} · {new Date(p.started_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                {p.error ? ` · ${p.error}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!(rows ?? []).length && <p className={a.empty}>No suggestions yet. They appear when a case waits for a person, and each morning.</p>}

      {(rows ?? []).map((r) => {
        const q = r.request_id ? byId.get(r.request_id) : null;
        return (
          <div key={r.id} className={a.tile} style={{ margin: "16px 0", display: "block" }}>
            <p>
              <b>{JOB[r.job] ?? r.job}</b> · {new Date(r.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
              {q && (
                <>
                  {" "}· <Link href={`/admin/creators/${q.id}`}>{q.name || q.id.slice(0, 8)}</Link>
                </>
              )}
            </p>
            {r.job !== "morning" && (
              <p>
                It would: <b>{ACTION[r.action] ?? r.action}</b>
                {r.why_at_suggestion ? ` (it waited for: ${r.why_at_suggestion.replace(/_/g, " ")})` : ""}.{" "}
                <span className={a.mutedSmall}>
                  What happened since: now <b>{q ? q.state : "?"}</b>
                  {q?.needs_human_why ? `, waiting for ${q.needs_human_why.replace(/_/g, " ")}` : ""}.
                </span>
              </p>
            )}
            {r.reason && <p style={pre}>{r.reason}</p>}
            {Array.isArray(r.note_sorting) && r.note_sorting.length > 0 && (
              <ul>
                {(r.note_sorting as { note_id: number; verdict: string; why: string }[]).map((n) => (
                  <li key={n.note_id}>
                    note {n.note_id}: <b>{n.verdict.replace(/_/g, " ")}</b>: {n.why}
                  </li>
                ))}
              </ul>
            )}
            {r.note_for_owner && <p style={pre}>{r.note_for_owner}</p>}
            {r.writer_email && (
              <details>
                <summary>The email it would send (not sent)</summary>
                <p style={pre}>{r.writer_email}</p>
              </details>
            )}
            {r.job !== "morning" && (
              <form action={markSuggestion} className={a.actions}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="request_id" value={r.request_id ?? ""} />
                <input name="note" placeholder="Note (optional): what you did instead" defaultValue={r.mark_note ?? ""} maxLength={500} style={{ minWidth: 280 }} />
                <button type="submit" name="mark" value="right" className={r.mark === "right" ? a.primary : a.secondary}>
                  ✓ right
                </button>
                <button type="submit" name="mark" value="wrong" className={r.mark === "wrong" ? a.dangerButton : a.secondary}>
                  ✗ wrong
                </button>
                {r.mark && (
                  <button type="submit" name="mark" value="clear" className={a.linkButton}>
                    clear
                  </button>
                )}
              </form>
            )}
          </div>
        );
      })}
    </>
  );
}
