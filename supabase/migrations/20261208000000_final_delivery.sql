-- The end of an order (brief §4 steps 8–9, §6B, §6E, §8; owner, 3 Dec 2026): the studio uploads a watermarked preview
-- and the clean files; the writer approves the preview and pays the final 50% (or flags errors: only flagged items
-- are corrected, and the preview comes again); the clean files unlock; the writer ticks the deletion box and
-- downloads (logged; no refund after it); everything is deleted 7 days after the delivery, with reminders.
--
--   ordered → preview → (changes_requested → preview …) → delivered → closed (day 7)
--   preview not paid for in 7 days → closed, files deleted, advance not refunded (brief §6B).

alter table public.creator_requests drop constraint if exists creator_requests_state_check;
alter table public.creator_requests add constraint creator_requests_state_check
  check (state in ('draft', 'screening', 'questions', 'plan', 'sample_due', 'submitted', 'ordered', 'preview',
                   'changes_requested', 'delivered', 'needs_human', 'refused', 'withdrawn', 'closed'));

alter table public.creator_requests add column if not exists deliveries jsonb not null default '[]'::jsonb;
  -- [{stage: 'preview'|'final', kind: 'audio'|'video'|'captions'|'thumbnail'|'credits', key, name, bytes, at}]
alter table public.creator_requests add column if not exists preview_sent_at timestamptz;
alter table public.creator_requests add column if not exists preview_round integer not null default 0;
alter table public.creator_requests add column if not exists delivered_at timestamptz;      -- clean files unlocked
alter table public.creator_requests add column if not exists downloaded_at timestamptz;     -- first clean download
alter table public.creator_requests add column if not exists delivery_reminders integer not null default 0;

-- Notes on the sample and now on the preview ("Flag an error here").
alter table public.creator_sample_notes add column if not exists stage text not null default 'sample'
  check (stage in ('sample', 'preview'));
alter table public.creator_sample_notes add column if not exists round integer not null default 0;

-- Every clean download, with when and from where (evidence: no refund after the download).
create table if not exists public.creator_downloads (
  id          bigint generated always as identity primary key,
  request_id  uuid not null references public.creator_requests (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  file_key    text not null,
  ip          text,
  user_agent  text,
  at          timestamptz not null default now()
);
alter table public.creator_downloads enable row level security;
create index if not exists creator_downloads_request on public.creator_downloads (request_id, at);
