-- Each book's own "Listen on Spotify" and "Watch on YouTube" links (admin plan phase 2, Jaydeep 6 Dec 2026,
-- docs/admin-ui-plan.md). Until now the Ramayana's came from the podcast settings and Three Men's was written in the
-- code (OTHER_SHOWS in src/app/library/[work]/page.tsx); now they are fields in Book details.
alter table public.works add column if not exists spotify_url text;
alter table public.works add column if not exists youtube_url text;

-- Carry over what is there today, so nothing on the site changes.
update public.works w
set spotify_url = coalesce(w.spotify_url, nullif(s.value ->> 'spotifyUrl', '')),
    youtube_url = coalesce(w.youtube_url, nullif(s.value ->> 'youtubeUrl', ''))
from public.settings s
where s.key = 'podcast.show' and w.slug = 'ramayana';

update public.works
set spotify_url = coalesce(spotify_url, 'https://open.spotify.com/show/2KAmywTt5qIRM7nbvofttB')
where slug = 'three-men';
