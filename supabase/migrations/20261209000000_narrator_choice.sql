-- The writer chooses their narrator (owner, 3 Dec 2026): before paying for the sample they listen to a short preview
-- of every voice we offer in their story's language and pick one; the sample is made in it. Not happy with the voice
-- after the sample: they pick another and the one free remake is made in it. Paying the advance approves the voice
-- (terms 2026-12-03.1).
--
-- The voices on offer live in the settings row "creators.voices" (admin → Creator's Space → Voices writers can
-- choose): only voices whose engine card says client_use "yes", each language offered only after the owner has
-- listened to its preview. Seeded here with creator-n3, not yet offered in any language (no previews made).

alter table public.creator_requests add column if not exists narrator_voice_id text
  check (narrator_voice_id is null or narrator_voice_id ~ '^[A-Za-z0-9]{10,40}$');

insert into public.settings (key, value)
values ('creators.voices', '{"voices": [{"voice_id": "4Wgq33QMvwlkqkNsqYeh", "engine_id": "creator-n3", "name": "Bright young voice", "about": "A lively young man in his late twenties: bright, light, with a smile in it. Suits contemporary and light-hearted stories.", "gender": "male", "langs": {}}]}'::jsonb)
on conflict (key) do nothing;
