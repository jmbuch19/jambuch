-- The studio agent: which brief a run used (a short fingerprint of model, effort, instructions and tools; see
-- src/lib/creators/agent-core.ts briefVersion). When the brief changes, the agent being marked is no longer the same,
-- so the admin desk page counts "right in a row" only for suggestions made with today's brief (owner, 4 Dec 2026).
alter table public.agent_runs add column if not exists brief text;
