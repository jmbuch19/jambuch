-- Corrections to a delivered piece (Jaydeep, 11 Dec 2026). The studio makes a private link for one piece (an author's
-- video, a client's play); the author sends corrections on /fix/<token> as a jambuch.correction/1 list
-- (engine/order/correction.schema.json, checked by the engine's own checkCorrection, mirrored). Two rounds by the form
-- (the second for what we still missed); a third only by email, with attachments. Only the server reads or writes.
-- Both can be deleted in the admin, so both keep deleted_at / deleted_by (src/lib/admin-tables.ts).
create table if not exists public.correction_links (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  project text not null check (project ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  title text not null check (char_length(title) between 1 and 200),
  watch_url text,
  version text,
  length_s int check (length_s is null or length_s > 0),
  closed boolean not null default false,
  note text,
  deleted_at timestamptz,
  deleted_by uuid references auth.users (id) on delete set null
);
create table if not exists public.correction_lists (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  link_id uuid not null references public.correction_links (id) on delete cascade,
  round int not null check (round between 1 and 2),
  name text,
  email text not null,
  list jsonb not null,
  items int not null default 0,
  state text not null default 'new' check (state in ('new', 'working', 'done')),
  note text,
  deleted_at timestamptz,
  deleted_by uuid references auth.users (id) on delete set null
);
-- One live list a round (a list moved to the Trash frees its round).
create unique index if not exists correction_lists_one_a_round on public.correction_lists (link_id, round) where deleted_at is null;
alter table public.correction_links enable row level security;
alter table public.correction_lists enable row level security;
create index if not exists correction_lists_created on public.correction_lists (created_at desc);
