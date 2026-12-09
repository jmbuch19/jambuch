-- The Director's Brief as a film order (Jaydeep, 9 Dec 2026: "this kit will also work as a resource for anyone who
-- wants to send a film-making request"). A visitor directs their film on /creators/film by answering the engine's
-- questions (engine/order/film-brief.json, mirrored); the brief (jambuch.film-brief/1) is checked by the engine's own
-- checkBrief and kept here for the studio. Only the server writes (the admin client); nobody reads it from the browser.
create table if not exists public.film_briefs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  film text not null check (char_length(film) between 1 and 200),
  name text,
  email text,
  phone text,
  brief jsonb not null,
  answered int not null default 0,
  total int not null default 0,
  state text not null default 'new' check (state in ('new', 'read', 'quoted', 'ordered', 'declined')),
  note text
);
alter table public.film_briefs enable row level security;
create index if not exists film_briefs_created on public.film_briefs (created_at desc);
