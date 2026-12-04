-- The studio agent in shadow mode (docs/agent-studio-design.md; owner approved the five decisions, 4 Dec 2026).
-- It runs on real cases and writes what it WOULD do; nothing it writes reaches a writer. Only the service role
-- reads or writes these tables (RLS on, no policies).

create table if not exists public.agent_runs (
  id          bigint generated always as identity primary key,
  job         text not null check (job in ('hold', 'sample_hold', 'notes', 'withdrawal', 'morning')),
  request_id  uuid references public.creator_requests (id) on delete set null,
  trigger     text not null default 'live' check (trigger in ('live', 'replay', 'daily')),
  model       text,
  status      text not null default 'running' check (status in ('running', 'ok', 'failed', 'capped', 'no_answer')),
  cost_usd    numeric(10, 4) not null default 0,
  tool_calls  integer not null default 0,
  error       text,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz
);
alter table public.agent_runs enable row level security;
create index if not exists agent_runs_started on public.agent_runs (started_at desc);

create table if not exists public.agent_suggestions (
  id                  bigint generated always as identity primary key,
  run_id              bigint not null references public.agent_runs (id) on delete cascade,
  request_id          uuid references public.creator_requests (id) on delete cascade,
  job                 text not null,
  action              text not null,
  reason              text,                 -- cleared when the request's files are deleted
  writer_email        text,                 -- the email it WOULD send; cleared when the files are deleted
  note_for_owner      text,
  note_sorting        jsonb,                -- job "notes": [{ note_id, verdict, why }]
  state_at_suggestion text,
  why_at_suggestion   text,
  mark                text check (mark in ('right', 'wrong')),
  mark_note           text check (mark_note is null or char_length(mark_note) <= 500),
  marked_at           timestamptz,
  created_at          timestamptz not null default now()
);
alter table public.agent_suggestions enable row level security;
create index if not exists agent_suggestions_request on public.agent_suggestions (request_id, created_at desc);
create index if not exists agent_suggestions_job on public.agent_suggestions (job, created_at desc);

-- On, every job in shadow; caps per the owner's decision (US$0.50 a run, US$5 a day).
insert into public.settings (key, value)
values ('creators.agent', '{"enabled": true, "jobs": {"hold": "shadow", "sample_hold": "shadow", "notes": "shadow", "withdrawal": "shadow", "morning": "shadow"}, "run_cap_usd": 0.5, "day_cap_usd": 5}'::jsonb)
on conflict (key) do nothing;
