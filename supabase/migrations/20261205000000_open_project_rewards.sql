-- Open projects, part 2: what a director gets (owner, 4 Dec 2026: all eight encouragements and a ₹500 voucher).
--   * their own copy: the finished audio, video and 3 clips, kept and downloadable (deliverables);
--   * a certificate and Saathi's voice report (pages made from the claim and its takes, nothing stored);
--   * a ₹500 voucher for their own story in the paid studio (creator_vouchers; using it at checkout comes next);
--   * first pick: a project listed less than 24 hours ago is open only to directors who have finished one;
--   * a YouTube premiere (premiere_at), and an invitation to narrate paid productions (invited_at);
--   * a creator page on vartavishva.in (creator_profiles), shown once they have a published project.
-- Server only, like the rest (RLS on, no policies).

alter table public.open_projects add column if not exists listed_at timestamptz;
alter table public.open_projects add column if not exists premiere_at timestamptz;
update public.open_projects set listed_at = updated_at where status = 'listed' and listed_at is null;

alter table public.open_project_claims add column if not exists published_at timestamptz;
alter table public.open_project_claims add column if not exists deliverables jsonb not null default '[]'::jsonb; -- [{kind, key, name, bytes, at}]
alter table public.open_project_claims add column if not exists invited_at timestamptz;

create table if not exists public.creator_vouchers (
  id           bigint generated always as identity primary key,
  code         text not null unique check (code ~ '^[A-Z0-9-]{6,24}$'),
  user_id      uuid references auth.users (id) on delete cascade,
  amount_inr   integer not null check (amount_inr > 0),
  reason       text not null,                                  -- "Open project: <title>"
  claim_id     bigint unique references public.open_project_claims (id) on delete set null, -- one per finished project
  created_at   timestamptz not null default now(),
  used_at      timestamptz,
  used_request uuid references public.creator_requests (id) on delete set null
);
alter table public.creator_vouchers enable row level security;

create table if not exists public.creator_profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  handle       text not null unique check (handle ~ '^[a-z0-9][a-z0-9-]{2,30}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  bio          text check (bio is null or char_length(bio) <= 600),
  link         text check (link is null or link ~ '^https://'),
  photo_url    text,
  hidden       boolean not null default false,                -- the admin can take a page down
  updated_at   timestamptz not null default now()
);
alter table public.creator_profiles enable row level security;
