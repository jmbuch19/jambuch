-- Open projects: each recording a writer sends, and Saathi's automatic check of it (owner, 3 Dec 2026: "Build Saathi's
-- automatic checks for recordings next"). One row per take; a scene has at most 3 takes (the home PC's rule). The
-- check (FFmpeg: length, loudness, distortion, background noise, long gaps; speech-to-text: language, pace, the right
-- words) runs in the background after the upload and writes `status` and `result`. Server only (RLS, no policies).

create table public.open_project_takes (
  id          bigint generated always as identity primary key,
  claim_id    bigint not null references public.open_project_claims (id) on delete cascade,
  key         text not null unique,                        -- the file in the private bucket
  name        text not null,
  bytes       bigint not null default 0,
  scene       integer not null check (scene between 1 and 60),
  take        integer not null check (take between 1 and 3),
  status      text not null default 'checking' check (status in ('checking', 'good', 'retake', 'unreadable', 'not_checked')),
  result      jsonb not null default '{}'::jsonb,          -- measures and Saathi's notes
  created_at  timestamptz not null default now(),
  checked_at  timestamptz,
  unique (claim_id, scene, take)
);
alter table public.open_project_takes enable row level security;
create index open_takes_checking on public.open_project_takes (claim_id) where status = 'checking';
