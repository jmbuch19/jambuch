import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { claudePrices, usd } from "./flow";
import { readPlan, readStory } from "./files";
import { alertTo } from "./team";
import { briefVersion, decide, modelFor, type CaseData, type Job } from "./agent-core";

// The studio agent, SHADOW MODE (docs/agent-studio-design.md; owner approved the five decisions, 4 Dec 2026).
// It looks at a case where a person steps in today and writes down what it WOULD do. It cannot act: its only tools
// read, and its one writing tool stores a suggestion. Nothing reaches a writer. Money (payments, costs, refunds)
// stays with Jaydeep: no tool touches it. Caps: per run and per day, in settings ("creators.agent").
// The brief, the tools and the loop live in ./agent-core, shared with the test set (evals/studio-agent).

export type { Job };
type JobMode = "off" | "shadow";
export type AgentSettings = { enabled: boolean; jobs: Record<Job, JobMode>; run_cap_usd: number; day_cap_usd: number };
const DEFAULTS: AgentSettings = {
  enabled: true,
  jobs: { hold: "shadow", sample_hold: "shadow", notes: "shadow", withdrawal: "shadow", morning: "shadow" },
  run_cap_usd: 0.5,
  day_cap_usd: 5,
};

export async function agentSettings(): Promise<AgentSettings> {
  const { data } = await adminClient().from("settings").select("value").eq("key", "creators.agent").maybeSingle();
  const v = (data?.value ?? {}) as Partial<AgentSettings>;
  return { ...DEFAULTS, ...v, jobs: { ...DEFAULTS.jobs, ...(v.jobs ?? {}) } };
}

let client: Anthropic | null = null;
const claude = () => (client ??= new Anthropic({ maxRetries: 2, timeout: 120_000 }));

const today = () => new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z").toISOString();

// The facts for one case, from the database. The core keeps only what the agent may see.
// `runId` is the run asking: it is still "running" while it reads, so the overview leaves it out (the 6 Dec morning
// summary flagged itself as a possibly stalled run).
function fromDatabase(id: string | null, runId?: number): CaseData {
  const db = adminClient();
  return {
    async request() {
      if (!id) return null;
      const { data } = await db.from("creator_requests").select("*").eq("id", id).maybeSingle();
      return data as Record<string, unknown> | null;
    },
    async notes() {
      if (!id) return [];
      const { data } = await db.from("creator_sample_notes").select("id, stage, round, kind, at_seconds, word, say_as, note, status, created_at").eq("request_id", id).order("created_at");
      return data ?? [];
    },
    async plan() {
      if (!id) return null;
      const { data: r } = await db.from("creator_requests").select("plan_version").eq("id", id).maybeSingle();
      return r?.plan_version ? await readPlan(id, r.plan_version) : null;
    },
    async story() {
      if (!id) return null;
      try {
        return await readStory(id);
      } catch {
        return null;
      }
    },
    async history() {
      if (!id) return {};
      const { data: pays } = await db.from("creator_payments").select("kind, status, created_at, paid_at").eq("request_id", id).order("created_at");
      const { data: past } = await db.from("agent_suggestions").select("job, action, mark, mark_note, created_at").eq("request_id", id).order("created_at");
      return { payments: pays ?? [], earlier_suggestions: past ?? [] };
    },
    async overview() {
      const { data: rows } = await db
        .from("creator_requests")
        .select("id, state, needs_human_why, sample_state, updated_at, files_delete_at, language")
        .not("state", "in", "(closed,refused,withdrawn)")
        .order("updated_at", { ascending: true })
        .limit(60);
      const day = 86400_000;
      const list = (rows ?? []).map((r) => ({ ...r, days_in_state: Math.floor((Date.now() - Date.parse(r.updated_at)) / day) }));
      const since = new Date(Date.now() - day).toISOString();
      let q = db.from("agent_runs").select("job, status, error, request_id, started_at").gte("started_at", since).neq("status", "ok");
      if (runId != null) q = q.neq("id", runId);
      const { data: runs } = await q;
      const { count: openNotes } = await db.from("creator_sample_notes").select("id", { count: "exact", head: true }).eq("status", "open");
      return { requests: list, agent_problems_last_24h: runs ?? [], open_notes: openNotes ?? 0 };
    },
  };
}

// One shadow run. Never throws: a failure is logged on the run and the case waits for a person, as without the agent.
export async function runAgent(job: Job, requestId: string | null, opts: { trigger?: "live" | "replay" | "daily"; extra?: Record<string, unknown> } = {}) {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const s = await agentSettings();
  if (!s.enabled || s.jobs[job] !== "shadow") return null;
  const db = adminClient();

  const { data: spent } = await db.from("agent_runs").select("cost_usd").gte("started_at", today());
  const dayUsd = (spent ?? []).reduce((a, r) => a + Number(r.cost_usd), 0);
  const capped = dayUsd >= s.day_cap_usd;
  const { data: run } = await db
    .from("agent_runs")
    .insert({
      job,
      request_id: requestId,
      trigger: opts.trigger ?? "live",
      model: modelFor(job),
      brief: briefVersion(job),
      status: capped ? "capped" : "running",
      error: capped ? `day cap US$${s.day_cap_usd} reached` : null,
      ended_at: capped ? new Date().toISOString() : null,
    })
    .select("id, status")
    .single();
  if (!run || run.status === "capped") return null;

  const prices = await claudePrices();
  let cost = 0;
  let calls = 0;
  const finish = (status: string, error?: string) =>
    db.from("agent_runs").update({ status, error: error?.slice(0, 500) ?? null, cost_usd: Number(cost.toFixed(4)), tool_calls: calls, ended_at: new Date().toISOString() }).eq("id", run.id);

  try {
    const { data: r } = requestId ? await db.from("creator_requests").select("state, needs_human_why").eq("id", requestId).maybeSingle() : { data: null };
    const d = await decide({
      client: claude(),
      job,
      requestId,
      data: fromDatabase(requestId, run.id),
      extra: opts.extra,
      costOf: (m, u) => usd({ model: m, input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 }, prices),
      capUsd: s.run_cap_usd,
    });
    cost = d.costUsd;
    calls = d.toolCalls;
    if (d.status === "capped") {
      await finish("capped", `run cap US$${s.run_cap_usd} reached`);
      return null;
    }
    if (d.status !== "ok" || !d.suggestion) {
      await finish("no_answer", "ended without a suggestion");
      return null;
    }
    const i = d.suggestion;
    await db.from("agent_suggestions").insert({
      run_id: run.id,
      request_id: requestId,
      job,
      action: i.action,
      reason: i.reason.slice(0, 2000),
      writer_email: i.writer_email ? String(i.writer_email).slice(0, 6000) : null,
      note_for_owner: i.note_for_owner ? String(i.note_for_owner).slice(0, 8000) : null,
      note_sorting: job === "notes" && Array.isArray(i.note_sorting) ? i.note_sorting.slice(0, 50) : null,
      state_at_suggestion: r?.state ?? null,
      why_at_suggestion: r?.needs_human_why ?? null,
    });
    await finish("ok");
    if (job === "morning" && i.note_for_owner) {
      const to = await alertTo("admin");
      if (to) await sendEmail({ to, subject: "Studio agent: this morning (shadow mode)", text: `${i.note_for_owner}\n\nhttps://jambuch.in/admin/creators/desk` });
    }
    return { action: i.action, runId: run.id };
  } catch (e) {
    await finish("failed", e instanceof Error ? e.message : String(e));
  }
  return null;
}

// Start a run after the response is sent, so the writer never waits for it and a failure never touches their flow.
export async function agentLater(job: Job, requestId: string | null, extra?: Record<string, unknown>) {
  const work = () => runAgent(job, requestId, { extra }).catch((e) => console.error("agent:", job, e instanceof Error ? e.message : e));
  try {
    const { after } = await import("next/server");
    after(work);
  } catch {
    void work();
  }
}

// When a request's files are deleted, the agent's copies of its text go too (the deletion promise).
export async function forgetAgentText(requestId: string) {
  await adminClient().from("agent_suggestions").update({ reason: null, writer_email: null, note_sorting: null }).eq("request_id", requestId);
}
