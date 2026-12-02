-- Open projects, part 3 (owner, 4 Dec 2026).
--
-- 1. The credits pool: each claim sets aside its project's estimate in a month (pool_month, "YYYY-MM"); the home PC's
--    actual use is entered by the admin (used_credits). Limits: src/config/open-projects.ts (OPEN_POOL, OPEN_PERSON).
--
-- 2. The income share: 15% of the YouTube income of every version that uses a director's work, for 3 years from each
--    version's publishing, paid each quarter once it reaches ₹500, after TDS, with a PAN.
--    open_videos   which YouTube videos use whose work (a claim may have several versions);
--    open_income   what YouTube paid us for a video in a month (entered by the admin from YouTube Studio);
--    open_payouts  a director's quarterly statement: earned, carried in, TDS, net, paid or carried forward;
--    creator_payees the director's PAN and bank account, ENCRYPTED by the server (AES-256-GCM, key PAYEE_KEY in the
--                  environment), with only the last digits kept readable for display.
-- Server only (RLS on, no policies).

alter table public.open_project_claims add column if not exists pool_month text check (pool_month is null or pool_month ~ '^\d{4}-\d{2}$');
alter table public.open_project_claims add column if not exists reserved_credits integer check (reserved_credits is null or reserved_credits >= 0);
alter table public.open_project_claims add column if not exists used_credits integer check (used_credits is null or used_credits >= 0);

create table if not exists public.open_videos (
  id            bigint generated always as identity primary key,
  claim_id      bigint not null references public.open_project_claims (id) on delete restrict,
  youtube_id    text not null unique check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  title         text not null,
  version       text not null check (version in ('first', 'illustrated', 'ai_clips', 'film', 'other')),
  published_on  date not null,
  share_until   date not null,            -- published_on + 3 years
  created_at    timestamptz not null default now()
);
alter table public.open_videos enable row level security;

create table if not exists public.open_income (
  id          bigint generated always as identity primary key,
  video_id    bigint not null references public.open_videos (id) on delete restrict,
  month       text not null check (month ~ '^\d{4}-\d{2}$'),
  income_inr  numeric(12, 2) not null check (income_inr >= 0),
  entered_at  timestamptz not null default now(),
  unique (video_id, month)
);
alter table public.open_income enable row level security;

create table if not exists public.open_payouts (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users (id) on delete restrict,
  quarter       text not null check (quarter ~ '^\d{4}-Q[1-4]$'),   -- Indian financial year quarters: Q1 = Apr–Jun
  earned_inr    numeric(12, 2) not null default 0,                -- this quarter's share
  carried_in    numeric(12, 2) not null default 0,                -- below the minimum last time
  gross_inr     numeric(12, 2) not null default 0,                -- earned + carried in
  tds_percent   numeric(5, 2),
  tds_inr       numeric(12, 2) not null default 0,
  net_inr       numeric(12, 2) not null default 0,
  status        text not null default 'carried' check (status in ('carried', 'due', 'held', 'paid')),
  held_why      text,
  lines         jsonb not null default '[]'::jsonb,               -- per video and month: income and share
  paid_at       timestamptz,
  reference     text,                                             -- the bank transfer's UTR
  emailed_at    timestamptz,
  created_at    timestamptz not null default now(),
  unique (user_id, quarter)
);
alter table public.open_payouts enable row level security;

create table if not exists public.creator_payees (
  user_id        uuid primary key references auth.users (id) on delete restrict,
  legal_name     text not null check (char_length(legal_name) between 2 and 120),
  pan_enc        text,                    -- encrypted
  pan_last4      text,
  bank_enc       text,                    -- encrypted: {"account": "...", "ifsc": "..."}
  bank_last4     text,
  ifsc           text check (ifsc is null or ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
  updated_at     timestamptz not null default now()
);
alter table public.creator_payees enable row level security;
