-- "Something sounds wrong?" on the sample, and "Keep this take: it was meant" (owner, 2 Dec 2026).
--
-- creator_sample_notes: what a writer flags while listening to their sample, at the moment they heard it: a word said
-- wrong (and how it should sound, maybe in their own voice), a pause, the feeling of a line, or anything else. A word
-- goes straight into the request's pronunciation list, which the sample's voice now follows; the free remake (the
-- admin's click) uses it, and the notes are then marked fixed and the writer told.
--
-- open_project_takes: a director may keep a take Saathi suggested redoing ("it was meant"); the studio hears it with
-- their note.

create table if not exists public.creator_sample_notes (
  id          bigint generated always as identity primary key,
  request_id  uuid not null references public.creator_requests (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  at_seconds  numeric(7, 2),
  kind        text not null check (kind in ('word', 'pause', 'feeling', 'other')),
  word        text check (word is null or char_length(word) <= 80),
  say_as      text check (say_as is null or char_length(say_as) <= 120),
  note        text check (note is null or char_length(note) <= 500),
  voice_key   text,                                   -- the writer saying the word (private bucket)
  status      text not null default 'open' check (status in ('open', 'added', 'fixed', 'declined')),
  created_at  timestamptz not null default now(),
  fixed_at    timestamptz
);
alter table public.creator_sample_notes enable row level security;
create index if not exists creator_sample_notes_request on public.creator_sample_notes (request_id, created_at);

alter table public.open_project_takes drop constraint if exists open_project_takes_status_check;
alter table public.open_project_takes add constraint open_project_takes_status_check
  check (status in ('checking', 'good', 'retake', 'kept', 'unreadable', 'not_checked'));
alter table public.open_project_takes add column if not exists kept_note text check (kept_note is null or char_length(kept_note) <= 300);
