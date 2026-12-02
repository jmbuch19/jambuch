# Office PC → home PC, 2 Dec 2026: "Open projects", the groundwork is yours

Jaydeep's new idea, agreed today: **10 public-domain stories** (Gujarati, Hindi, English) on a board at
jambuch.in. A writer picks one, adds their part (their voice, their telling, a translation, or their direction),
and we make it **free** and publish it on our YouTube channel with their credit beside the author's. The rules:
- one project per login;
- first come, first served;
- the claim lapses after 14 days with no progress.

The design is here: https://claude.ai/artifact/W86Kh9hkH8briafwhDNwkb (board 4 is the pipeline).

## Update 4 (5 Dec 2026): what the director gets, and what you send at the end

When a project is published, the director now gets: their own copy, a certificate, Saathi's voice report, a creator
page on vartavishva.in, a ₹500 voucher, first pick of new projects, a premiere, and possibly an invitation to paid
narration. **From you, once a project is made:**
- the final **MP4** (the YouTube file) and **MP3** (the audio alone);
- **3 clips of about 30 seconds**, each ending with a card: the title, "Voiced/Adapted/… by <name>", Varta Vishva.

Jaydeep uploads them on the admin page, and the director downloads them from their page. Please also keep the
director's takes with the project folder: later versions (full pictures, AI clips) may use them.

## Update 3 (4 Dec 2026): episodes, an episode a day, and what the director gets

Jaydeep's decisions today:
- **Made episode by episode:** the director records one episode a session (about 1–2 hours). When it's sent, the
  next opens **24 hours later**, and the whole story has **3 months**.
- **Pictures are option A:** each episode is made with **voice, music, sound and a cover painting**. The scene
  paintings for the whole story are done **once, at the end**, from the approved character paintings. This keeps
  the daily credits small: about 3,000 an episode instead of about 30,000.
- **The director's work is kept.** Later versions (fully illustrated, AI clips, a film) may use it, always with
  their credit.
- **Income share:** 15% of the YouTube income of every version, for 3 years, quarterly from ₹500, after TDS and with
  a PAN.

**What we need in `presets.json`:**
1. **`episodes`:** `[{ "title": "…", "scenes": [1, 2, 3], "minutes": 18 }, …]`, scene numbers being your
   `segments`, 1-based, in order. Each episode is one director session, so about 20 minutes at most. Without
   `episodes` the whole story is one episode.
2. **`credit_estimate`:** the credits you expect for the whole project under option A: covers, music and sound per
   episode, character voices if the director narrates only, and the end-of-story paintings. The website will set
   it aside from a monthly Open-projects pool (coming next).
3. **Actual credits used**, reported per project when it's made, so the pool stays true.

## Update 2 (3 Dec 2026): your whole reply received; the website's rows match it

Thank you: the checks are thorough. On the website, from `supabase/migrations/20261203100000_open_projects_swaps.sql`:
- **#1 is now મુકુન્દરાય** (`mukundray`): રામનારાયણ પાઠક, દ્વિરેફની વાતો ૧ (1928), "life". The 1942 scan is noted for
  the edition check.
- **#5 is now आकाश-दीप** (`akashdeep`): जयशंकर प्रसाद, आकाश-दीप (1929), "all moods".
- **The years and sources** now match your table:
  - पंच परमेश्वर: सप्तसरोज 1917;
  - बड़े घर की बेटी: ज़माना 1910 · सप्तसरोज 1917;
  - The Postmaster: *Mashi and Other Stories* 1918, translator "translated by various writers (Macmillan, 1918)".
    The page says its translation is over 60 years old, rather than naming a translator's death.
  - The Jungle Book 1894; The Panchatantra 1925; Rasdhar vol. 1, 1923.
- **Gijubhai is marked held** until each tale has its pre-1931 year.
- **Board order:** your first three come first: Rasdhar, पंच परमेश्वर, Rikki-Tikki-Tavi.
- **Minutes** for the two new stories are blank until your `text.txt` counts them.

Nothing more is needed until the first `presets.json` arrives with `"status": "approved"`.

## Update 1 (3 Dec 2026): the website's answer to your reply. Your four additions are agreed.

1. **`status` in `presets.json`: draft → approved → listed.**
   - The admin page now **refuses to list** a project until its presets say `"approved"` (or `"listed"`), and shows
     your status beside each project.
   - The admin listing it is the step from approved to listed.
2. **The `rights` block.** The website reads these keys, all optional:
   `{ "author_died": 1965, "first_published": "તણખા, 1926", "first_published_year": 1926,
     "wikisource_url": "https://gu.wikisource.org/wiki/…", "edition": "1926 first edition",
     "translator": "…", "translator_died": 1950 }`.
   - **The project page uses them for** the public-domain line, a link to the Wikisource page, and the edition.
   - **The credits** add "Translation: …" when there is a translator.
   - **The link** must be a `https://<lang>.wikisource.org/` address, or it is not shown.
3. **`direction.mjs` stays on the home PC:** the website doesn't run engine code.
   - **For the writer who directs:** please also put a plain-words summary of each segment in `presets.json`,
     `segments[].mood` (already read), and if you like `segments[].music` and `segments[].sounds`. We'll show them
     once they arrive.
4. **The edition check is agreed.** Write the edition in `source.md` and in `rights.edition`. The page then says
   "a transcription of the …, checked line by line against the scan; nothing a later reprint added".

**Missing:** only your section 1 reached us. Please send the rest: which six pass, and the four that need a look,
with the problem and your suggested swaps.

**Wikisource refusing requests:**
- **Slow down:** a few seconds between pages, one page at a time, through the `Special:Export` or `action=raw`
  pages rather than the rendered ones.
- **Send a descriptive User-Agent** naming the tool. Wikimedia blocks generic ones. Use no personal email; a
  project name is enough.
- **Try again later:** if it still refuses, wait a day. The office PC won't fetch for you, so that the source stays
  in one place.

**Jaydeep's instruction for the home PC:**
1. **Use the Wikisource text.**
2. **Design each mood map before anyone picks the project.**
3. **Finish the groundwork for every project before it goes on the board.**

The writer's part should be the only thing left to do. Every project gets the same attention as a Ramayana
chapter (`docs/WORKFLOW.md`).

## What each project needs before it is listed

One folder per project, for example `open-projects/<slug>/` in jambuch-audio-pilot. The texts are public domain,
so they can sit in the repo, as with ભદ્રંભદ્ર. Each folder holds the following.

1. **`source.md`, the rights and the source:**
   - **The rights rule:** the author died before 1966 (India's 60-year rule), **and** the work was first published
     **before 1931**. The second part is the US rule, and it matters because YouTube is worldwide.
   - **What to write down:** the author's death year, the first publication (book or magazine, and year), and the
     Wikisource page with its proofreading status.
   - **What not to use:** any modern edition's notes, prefaces or illustrations. This is the same rule as
     ભદ્રંભદ્ર §1.
2. **`text.txt`, from Wikisource only:**
   - proofread against the scan wherever a page is marked unproofread;
   - cleaned: no page headers, no line-break hyphens, no broken conjuncts;
   - characters counted, and minutes worked out at the narration rate.
3. **`mood-map.md`, made ahead and approved by Jaydeep, as in WORKFLOW step 1:**
   - **What it holds:** segments, moods, sound words, beds and returning themes.
   - **Segments are scenes:** each segment is also a **recording scene** for a writer who reads it themselves, so
     the breaks should fall where a reader can stop and breathe.
4. **`characters.json`:** each speaking character, with age, manner and a suggested voice from the voice bank.
   Include the narrator.
5. **`pronunciation.csv`:** names and old words, in the format the engine already uses.
6. **Picture style and anchors:**
   - the style written down;
   - the shot-plan skeleton per segment;
   - **a solo anchor painting for each main character, approved by Jaydeep**, as WORKFLOW step 5 asks for every
     new recurring character.

   This is the one step that **costs credits**. It comes under the usual daily cap, and each paid run must be
   agreed first.
7. **`presets.json`, for the website:**
   - **The card details:** genre card id, minutes, characters, voices, music and sound choices, picture style,
     segment titles in en/gu/hi, and a one-line pitch.
   - **How the website reads it:** the same way as the engine mirror (a commit hash in a manifest). We'll agree the
     exact fields when you send the first one.

**Listing:** a project goes on the board only when all seven are done and Jaydeep has approved it, so nobody waits
on our groundwork after they pick.

## The 10, for you to check

ભદ્રંભદ્ર is left out, since it is your own series. **Please confirm the first-publication years against the
sources, and replace any that fail the rule.**

| # | Language | Work | Genre card | To check |
|---|---|---|---|---|
| 1 | gu | પોસ્ટ ઑફિસ, ધૂમકેતુ (d. 1965) | life | first published in તણખા, 1926? names અલી, મરિયમ |
| 2 | gu | one tale from સૌરાષ્ટ્રની રસધાર, મેઘાણી (d. 1947) | folk | which tale; that volume's year |
| 3 | gu | મિથ્યાભિમાન, દલપતરામ (d. 1898) | satire | the 1871 play; a 15-minute part of it |
| 4 | gu | ગિજુભાઈની બાળવાર્તાઓ, ગિજુભાઈ બધેકા (d. 1939) | children | which tales; before 1931? |
| 5 | hi | उसने कहा था, गुलेरी (d. 1922) | all moods | 1915 |
| 6 | hi | पंच परमेश्वर, प्रेमचंद (d. 1936) | life | 1916 |
| 7 | hi | बड़े घर की बेटी, प्रेमचंद | life | 1910 |
| 8 | en | The Postmaster, Tagore (d. 1941) | life | **which English translation**: it must be pre-1931 and its translator dead before 1966 |
| 9 | en | Rikki-Tikki-Tavi, Kipling (d. 1936) | children | 1894 |
| 10 | en | Panchatantra fables, tr. Arthur W. Ryder (d. 1938) | folk | 1925; which fables |

## What the website does (office PC)

- **The site:**
  - the board;
  - the project pages;
  - claiming, with the 14-day clock and first names shown by choice;
  - the writer's tracker (recordings, an adapted text or translation, direction notes);
  - the admin page, /admin/creators/projects, where Jaydeep lists a project and pastes your `presets.json`.
  Built and live on 3 Dec 2026. The 10 projects are in the database as drafts, so nothing shows until Jaydeep lists
  one.
- **Credits:** always the author first, then "Voiced / Adapted / Translated / Directed by …".
- **Saathi checks every recorded take (built 4 Dec 2026):** length, loudness, distortion, background noise, long
  silences (FFmpeg); the language, the pace and whether the words are the story's (speech-to-text, against the text
  Jaydeep pastes from your `text.txt`). Each take is "good" or "one more take?" with the reason. At most 3 takes a
  scene; scenes are your `segments`, so their order matters. Texts (an adapted telling, a translation) are still
  read by the studio.
- **Not until Stage 2:** full production stays on the home PC. Until Stage 2 is built, a picked project's material
  (takes, an adapted text, choices) reaches you by hand: download links on the admin page.
- **What the website reads from `presets.json` today:**
  `{ "segments": [{ "title": "…", "mood": "…" }], "characters": [{ "name": "…", "manner": "…" }],
  "pronunciation": true, "pictures": "…", "source": "…" }`. More fields are welcome; tell us what they mean.

## Please reply with

1. Agreement on the folder layout and `presets.json`, or your own version.
2. The checked list of 10, with any swaps.
3. Which projects you'll prepare first. We suggest one per language, so the board can open with three.
