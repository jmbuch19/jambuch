-- Open projects (owner, 2 Dec 2026): public-domain stories a writer picks and makes with Saathi, free, published on
-- our YouTube channel with the writer's credit beside the author's. One project per login, first come first served;
-- a claim lapses 14 days after it was picked if the writer has sent nothing.
--
-- The board, the project pages and every write go through the server (service role): RLS is on with no policies, so
-- no browser can read e-mail addresses or a writer's material. A writer's first name is shown only if they ticked it.
-- The groundwork for each project (text, mood map, characters, pronunciation, picture style) is the home PC's
-- (docs/handoff/2026-12-02-office-to-home-open-projects.md); `presets` holds what it sends. A project is on the board
-- only when the admin lists it.

create table public.open_projects (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  lang             text not null check (lang in ('gu', 'hi', 'en')),
  title            text not null,
  author           text not null,
  author_years     text,                                   -- "1892–1965"
  first_published  text not null,                          -- "તણખા, 1926"
  genre            text not null,                          -- a genre card id (src/lib/creators/genre-cards.ts)
  minutes          integer check (minutes is null or minutes between 1 and 120),
  chars            integer check (chars is null or chars > 0),
  pitch            text not null,                          -- one or two lines, English
  about            text,                                   -- a longer description, English
  rights           jsonb not null default '{}'::jsonb,     -- author_died, first_published_year, source_url, proofread, checked
  presets          jsonb not null default '{}'::jsonb,     -- from the home PC: segments, characters, pronunciation, pictures
  status           text not null default 'prep' check (status in ('prep', 'listed', 'making', 'published', 'retired')),
  youtube_url      text check (youtube_url is null or youtube_url ~ '^https://(www\.)?(youtube\.com|youtu\.be)/'),
  sort             integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
alter table public.open_projects enable row level security;

create table public.open_project_claims (
  id               bigint generated always as identity primary key,
  project_id       uuid not null references public.open_projects (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  email            text not null,
  first_name       text not null check (char_length(first_name) between 1 and 40),
  show_name        boolean not null default true,
  parts            text[] not null check (cardinality(parts) between 1 and 4 and parts <@ array['voice', 'telling', 'language', 'direction']),
  terms_version    text not null,
  state            text not null default 'active' check (state in ('active', 'released', 'expired', 'making', 'published')),
  claimed_at       timestamptz not null default now(),
  started_at       timestamptz,                            -- the writer's first material: the 14-day clock stops
  last_activity_at timestamptz not null default now(),
  reminded_at      timestamptz,
  ended_at         timestamptz,
  sent             jsonb not null default '[]'::jsonb,     -- what the writer sent: [{kind, key?, name?, chars?, at}]
  direction_notes  text check (direction_notes is null or char_length(direction_notes) <= 4000),
  credit_name      text check (credit_name is null or char_length(credit_name) between 1 and 80)  -- the name in the credits
);
alter table public.open_project_claims enable row level security;

-- One live claim per project, and one per writer (first come, first served; one at a time).
create unique index open_claims_one_per_project on public.open_project_claims (project_id) where state in ('active', 'making');
create unique index open_claims_one_per_writer on public.open_project_claims (user_id) where state in ('active', 'making');
create index open_claims_clock on public.open_project_claims (claimed_at) where state = 'active' and started_at is null;

-- The 10 first projects, unlisted until the home PC's groundwork is done and the admin lists them.
-- Years and sources to be confirmed by the home PC (the handoff of 2 Dec 2026).
insert into public.open_projects (slug, lang, title, author, author_years, first_published, genre, minutes, pitch, rights, sort) values
  ('post-office', 'gu', 'પોસ્ટ ઑફિસ', 'ધૂમકેતુ', '1892–1965', 'તણખા, 1926', 'life', 12,
   'An old man walks to the post office every morning for a letter from his daughter.', '{"author_died":1965,"first_published_year":1926}', 1),
  ('rasdhar', 'gu', 'સૌરાષ્ટ્રની રસધાર', 'ઝવેરચંદ મેઘાણી', '1896–1947', '1923', 'folk', 14,
   'One tale of courage and honour from Kathiawad, as Meghani gathered it.', '{"author_died":1947,"first_published_year":1923}', 2),
  ('mithyabhiman', 'gu', 'મિથ્યાભિમાન', 'દલપતરામ', '1820–1898', '1871', 'satire', 15,
   'Jivram Bhatt is too proud to admit he cannot see at night. A classic comedy of vanity.', '{"author_died":1898,"first_published_year":1871}', 3),
  ('gijubhai', 'gu', 'ગિજુભાઈની બાળવાર્તાઓ', 'ગિજુભાઈ બધેકા', '1885–1939', '1920s', 'children', 8,
   'Three short tales for small children, with sounds to play along.', '{"author_died":1939}', 4),
  ('usne-kaha-tha', 'hi', 'उसने कहा था', 'चंद्रधर शर्मा गुलेरी', '1883–1922', '1915', 'all_moods', 15,
   'A boyhood promise in an Amritsar bazaar, kept years later in the trenches of France.', '{"author_died":1922,"first_published_year":1915}', 5),
  ('panch-parmeshwar', 'hi', 'पंच परमेश्वर', 'प्रेमचंद', '1880–1936', '1916', 'life', 13,
   'Two friends, one village court, and what fairness costs a friendship.', '{"author_died":1936,"first_published_year":1916}', 6),
  ('bade-ghar-ki-beti', 'hi', 'बड़े घर की बेटी', 'प्रेमचंद', '1880–1936', '1910', 'life', 11,
   'A quarrel in a joint family, and the daughter-in-law who holds it together.', '{"author_died":1936,"first_published_year":1910}', 7),
  ('the-postmaster', 'en', 'The Postmaster', 'Rabindranath Tagore', '1861–1941', '1891 (Bengali)', 'life', 10,
   'A city clerk in a village post office, and the orphan girl who looks after him.', '{"author_died":1941,"first_published_year":1891,"todo":"choose a pre-1931 English translation"}', 8),
  ('rikki-tikki-tavi', 'en', 'Rikki-Tikki-Tavi', 'Rudyard Kipling', '1865–1936', '1894', 'children', 15,
   'A young mongoose defends a family''s garden against two cobras.', '{"author_died":1936,"first_published_year":1894}', 9),
  ('panchatantra', 'en', 'Panchatantra fables', 'tr. Arthur W. Ryder', '1877–1938', '1925', 'folk', 12,
   'Four short fables, with the old frame story of the king''s foolish sons.', '{"author_died":1938,"first_published_year":1925}', 10);
