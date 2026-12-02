-- Open projects, part 1 of the director's plan (owner, 4 Dec 2026): a story is made episode by episode; when the
-- director sends an episode to the studio, the next one opens 24 hours later. `episodes_sent` records when each was
-- sent, by episode number: {"1": "2026-12-05T10:00:00Z"}. `welcomed_at`: the welcome screen was read.

alter table public.open_project_claims add column if not exists episodes_sent jsonb not null default '{}'::jsonb;
alter table public.open_project_claims add column if not exists welcomed_at timestamptz;
