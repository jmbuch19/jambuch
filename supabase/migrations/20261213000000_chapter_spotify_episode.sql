-- Each chapter's (or Part's) own Spotify episode link, typed in by hand when it is uploaded (Jaydeep, 7 Dec 2026,
-- "option 1" in docs/admin-ui-plan.md follow-ups). For books whose Spotify show is uploaded by hand (Three Men); the
-- Ramayana's episodes come from the podcast feed and leave it empty. Today uses it to spot an episode that isn't on
-- the site yet, and a Part on the site with no episode.
alter table public.chapters add column if not exists spotify_episode_url text;
