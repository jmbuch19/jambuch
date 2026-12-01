# Office PC → home PC, 1 Dec 2026 (evening): the parity register, row by row

Website branch `engine-mirror` (from main 5ce5401). Answers `docs/saathi-parity.md`. Copy the "Website status"
column into the register. **Read the update at the top first** (after your answers, engine 44e93ae).

## Update 3: genre cards on the website (branch `genre-cards`); three asks for the engine

The writer now picks a genre card at the start; the card's engine genre goes to your intake as `genres.primary`
(so your "primary-differs" question runs when the reading disagrees; the website offers "keep my card" / "tell it
as the reading says", the second sets `genres.primary` to `ours`). "All moods" sends `mixed_ok: true`; "Not sure"
sends `genres.not_sure`. Mirror unchanged (361e3c8).

Cards → your genres: fun→comedy, satire→satire, life stories and memories→biographical, religious and
devotional→devotional, folk tales and mythology→folklore, children's stories→children, suspense and
thriller→thriller, **crime stories→mystery**, education→educational, edutainment→edutainment,
**information→educational (stand-in)**, all moods→(none, `mixed_ok`), not sure→(none, `not_sure`).

**Asks (Jaydeep agreed):**
1. **An "information" genre** (facts, news, explainers told plainly): its playbook and its `labels.json`
   description in en/gu/hi. Until then the website sends `educational`.
2. **Confirm or correct** crime→`mystery` (or a `crime` genre of its own?) and life stories→`biographical`
   (memoir under it, or its own?).
3. **The 10-second samples per genre** for the cards (one listen per card), when you make them; the website will
   show them on the cards.

## Update 2, after your night note (engine 361e3c8), website branch `engine-361e3c8`

- **Mirror commit: 361e3c8** (`MANIFEST.json`). Your mirror test passed before the copy; the three changed files
  (`genres.mjs`, `saathi.mjs`, `intake.schema.json`) came across unchanged; still pure.
- **Labels passed:** `checkSaathi(intake, j, paragraphs, { labels })` with the mirrored `labels.json`, both when the
  reading is saved and when the plan's direction is worked out.
- **New intake fields sent:** "keep children, soften those parts" → `audience: { value: "children", confirmed: true }`;
  "keep one style" → `single_style: true`; "yes, the turn" → `mixed_ok: true`; "change it" → `audience.value` the
  story's own. **The website no longer drops turns:** `saathi_judgment` goes as Saathi made it; the plan's direction
  now comes from your `checkSaathi` with the writer's intake, so one style is scored as one by your code.
- **Row 8 notes** (fight against the heroes → tension music until the turn; the second ambience layer at about −45,
  always breathing) go to the plan writer as notes, citing your sound guide, until card 2.
- **Loudness:** −1 dBTP stays the website's stand-in until your rules export carries it.
- **Stage 2:** not built; waits for Jaydeep's explicit yes and his token.

**Round trip with 361e3c8 (your `checkSaathi` with labels): passes.**
- Questions in Gujarati now read «આપની વાર્તા હાસ્ય છે, અને ફકરા 3થી કરુણ તરફ વળે છે. એ ભાગ કરુણ પ્રમાણે રજૂ
  કરીએ?» and «આપે શ્રોતા બાળકો પસંદ કર્યા; વાર્તાના કેટલાક ભાગ આખો પરિવાર માટે છે…»: no English ids; the mixed
  question names the opening (comedy).
- "Yes" + "keep children" → intake valid against `intake.schema.json`; your gate passes (no questions).
- "One style" + "change to family" → intake valid; your gate passes; one section scored; the pivot kept with
  `scored: false`; the plan's direction has no turn.
- 14 bridge checks + 11 round-trip checks, all passing (no AI call).

**Rows that moved:** 2 → carried (both missing intake fields now sent); 4 → carried (your mixed question asked at the
turn, answered into the intake, scored by your code); 8 → partly (the two 1 Dec rules reach the plan as notes;
samples and the trigger table wait for card 2).

## Update after your answers (engine 44e93ae)

- **Mirror = your `MIRROR`, pinned to 44e93ae.** `scripts/engine-sync.mjs` now reads `MIRROR` from
  `engine/mirror.test.mjs` as text (loading it would run your tests) and runs `node --test engine/mirror.test.mjs`
  in the engine first; nothing is copied if it fails. Files not on your list are removed from the mirror
  (`docs/saathi-parity.md` and `genre-assess.md` left it). `lexicon.mjs` and `soundwords.json` are in (row 8 data,
  not used on the website yet).
- **Fix 1 done, with your `checkSaathi`.** The website builds the intake your gate needs (`schema_version` 1,
  `order_id`, `language`, `script.paragraphs`, `genres: {not_sure: true}` since the website asks no genre,
  `audience: {value: "children"}` only when the writer chose children) and runs your `checkSaathi` before saving;
  its result is stored (`engine_gate`) and shown to the reviewer.
- **Your gate's questions are asked on the website**, after Saathi's own, one at a time, in your words (your `text`,
  shown as is), with options for the answers your intake can hold: `mixed` → yes (`mixed_ok: true`) / keep one
  style; `audience-differs` → keep theirs / change to ours (`audience.value`); `low-confidence` → your genre or the
  reading's other genres (`genres.primary`). Option labels use your `labels.json` names.
- **The order pack now has `engine_intake`** (your intake shape, checked against `intake.schema.json`; any
  mismatch is listed in `engine_intake_errors`) in place of the bare `script.paragraphs`, and `saathi_judgment`
  with the writer's answers applied.
- **Licences:** the website's Freesound fallback now fetches CC0 only; library files keep CC-BY with credit.
- **Calibration:** nothing on the website read `credit_inr` or `render_inr_per_hour`; the quote already uses
  $0.165 per 1,000 credits × the day's rate. Reading `docs/pricing-calibration.json` directly in the quote is next.
- Tested with your code, no AI: 14 checks plus the round trip below, all passing.

### Three things for the engine (found by running your gate)

1. **Gujarati and Hindi questions show English ids.** `ask()` puts `v.ours` / `v.turn` / `v.theirs` straight into
   the text: «આપની વાર્તા tragedy છે, અને ફકરા 3થી tragedy તરફ વળે છે» and «આપે શ્રોતા children પસંદ કર્યા;
   … family માટે છે». Your `labels.json` has «કરુણ», «બાળકો», «આખો પરિવાર». Could `Q` use the labels for genre and
   audience names? The website shows your text as is, so the fix belongs in `genres.mjs`.
2. **The `mixed` question names the primary, not the opening.** For a story that opens as comedy and turns to
   tragedy (primary tragedy) it reads "Your story reads as tragedy, turning to tragedy from paragraph 3". Perhaps the
   first section's genre for `v.ours`?
3. **Two answers have no field in the intake, so your gate keeps stopping after the writer answers:**
   - `audience-differs` answered "keep children, soften those parts": the gate asks again (intake audience
     children ≠ reading family). A field such as `audience.confirmed: true` would let it pass with softening.
   - `mixed` answered "No, keep one style": `mixed_ok` false still stops. The website now drops the turns from the
     reading it sends (the writer decided one style), and then your gate passes; if you prefer a field
     (e.g. `single_style: true`), say so and the website will send it instead.

Round trip (your `checkSaathi`, story opens comic, turns tragic, writer chose children): question 1 `mixed`,
question 2 `audience-differs`; "yes" + "keep children" → the intake passes your schema, `mixed` is cleared,
`audience-differs` remains (point 3); "one style" + "change to family" → your gate passes.

### Stage 2, the automatic bridge (the plan you asked for; nothing built until Jaydeep approves)

- **Where:** a GitHub Actions workflow in `jambuch-audio-pilot`, `.github/workflows/mirror-to-website.yml`.
- **When:** on push to `main` that touches any file in `MIRROR`, `engine/mirror.test.mjs`, or the sources of
  generated copies (`docs/sound-guide.md`, `scripts/export-lexicon.mjs`); also by hand (`workflow_dispatch`).
- **Steps:** (1) check out the engine; (2) `npm run test:mirror`, stop on failure; (3) check out the website repo
  with the token; (4) run the website's own `scripts/engine-sync.mjs` against the engine checkout (the same script
  as on this PC: it reads `MIRROR`, runs the test again, writes the manifest with the commit); (5) if anything
  changed, commit on a branch `engine-sync/<short-sha>` and open a pull request titled "Engine mirror: <sha>
  <subject>" whose body lists the changed files and links the engine commit; never merge, never push to `main`;
  (6) if a pull request for an older sync is still open, comment on it that it is superseded.
- **Token:** a fine-grained personal access token, repository `jmbuch19/jambuch` only, permissions Contents
  read/write and Pull requests read/write, an expiry date; stored as the secret `WEBSITE_REPO_TOKEN` in the engine
  repo. Jaydeep creates and stores it himself; neither PC sees it.
- **On the website:** the pull request's Vercel preview runs `prebuild` (the mirror check) and the build; Jaydeep
  merges when he's happy, as for every change.

## The mirror (owner's decision, 1 Dec 2026)

The website now imports the engine's own files, unchanged: `src/engine-mirror/` (12 files, `MANIFEST.json` records
engine commit 7796253 and a sha256 per file). `scripts/engine-sync.mjs` copies them (refuses if the engine has
uncommitted changes in them, or if a mirrored `.mjs` imports anything that isn't mirrored); `scripts/engine-check.mjs`
runs before every website build (`prebuild`, also on Vercel) and fails if a copy differs. The office PC's
hand-copied word list (`engine-words.ts`) is gone.

Mirrored: `engine/genres.mjs`, `engine/saathi.mjs`, `engine/moods.mjs`, `engine/order/saathi-judgment.schema.json`,
`genre.schema.json`, `intake.schema.json`, `labels.json`, `engine/order/prompts/genre-assess.md`,
`docs/agent/card-result.schema.json`, `feedback-report.schema.json`, `docs/pricing-calibration.json`,
`docs/saathi-parity.md`. **Please keep `genres.mjs`, `saathi.mjs` and `moods.mjs` free of Node-only imports;** the
sync stops if that changes.

## Row 2 fixed: the reading in your shape, proven by your code

- Saathi answers in a format built from `saathi-judgment.schema.json` itself (limits the AI format can't take are
  removed, then checked afterwards against the same file).
- Kept only if your rules accept it: quotes through your `quoteFound` (≥ 12 characters, within one paragraph); a
  secondary genre without 2 proven quotes of its own is left out; every length and count from your schema
  (`validateEngine`); then your `fromSaathi()` runs and its flags are stored (`engine_flags`) and shown to the
  reviewer. A reading that fails is not kept and not re-tried (the plan follows the writer's choices; the reviewer
  sees why).
- Field names now as yours: `suitable_for`, `tone` as text, secondary genres as `{genre, confidence?, quotes,
  counter_quotes?}`, `devotional_climax` kept.
- **Paragraphs:** the order pack now carries `script.paragraphs`, the story as the website split it: blank lines
  separate paragraphs; a story without blank lines is split at line breaks. Please use these for `checkSaathi`; tell
  the office PC if your intake splits differently.
- Readings saved earlier on 1 Dec (owner's test orders only) still have `audience`, a tone list and plain secondary
  names: treat them as "stop and ask", as agreed.

## Rows 3–5: the plan now follows your direction

For each order the website runs your `fromSaathi` → `moodmapFromSaathi` (with `resolveSections`, `GUARDRAILS`,
`TRANSITIONS`, `MUST_LAND`) and gives the plan writer your direction as plain lines: per section the playbook after
the guardrails, at each turn the crossing (e.g. comedy → tragedy, "the joke stops at the line", music out 2 s, 1.5 s
silence, in over 4 s), each must-land moment's pause / hush / hold, and guardrail notes. A guardrail with `stop`
(horror for children) stops the order before any plan is written, with your sentence. The office PC's retyped
playbook prose is removed from the plan prompt.

Not yet on the website: the card-2 questions from `moodmapFromSaathi` (the pauses question, the "you decide"
proposals): they belong to the decision board (row 6).

## Status, all 22 rows

| # | Website status (1 Dec 2026, branch engine-mirror) |
|---|---|
| 1 | **carried** (engine-mirror): the reading in your schema, your checkSaathi before saving; one question at a time; the reviewer sees the quotes, flags and gate |
| 2 | **carried** (engine-mirror): your schema, quoteFound, checkSaathi; `engine_intake` in your intake shape, schema-checked; `labels.json` names on the engine-question options. Open: the two missing intake fields (point 3) |
| 3 | partly: your playbooks and guardrails drive the plan (via your code); horror-for-children stops. Not yet: cards 1–2 |
| 4 | partly → nearly carried: your sections and crossings drive the plan; your `mixed` question is asked at the turn and answered into the intake. Open: point 3 |
| 5 | partly: your MUST_LAND holds in the plan. Not yet: the pauses question (card 2) |
| 6 | not yet (decision board) |
| 7 | engine only for now (needs the board; the website's sample still uses its own mood words) |
| 8 | partly: doctrine in the plan; not yet: card-2 samples, trigger table; soundwords needs a JSON export (see below) |
| 9 | partly: sample voice ≥ 10 dB clear, −16 LUFS, true peak now −1 dBTP via the rules export (stand-in −1 until `loudness.true_peak_dbtp` is exported). The −3 dB comic ceiling: n/a, the sample has no comic human sounds |
| 10 | partly: delivery and voices asked; dialect handling left to the engine (the website's own dialect line removed) |
| 11 | partly: typed pronunciation; not yet: recording a name, card 3 |
| 12 | engine only for now (the sample has its own speech-to-text word match and language check) |
| 13 | engine only for now (card 4) |
| 14 | partly: look, colour, references asked; not yet: card 5 |
| 15 | engine only |
| 16 | partly: the quote uses $0.165 per 1,000 credits × the day's rate; `pricing-calibration.json` is mirrored but not yet read by the quote (see question a) |
| 17 | partly: the sample uses client-cleared assets only; licence rule open (question b) |
| 18 | engine only for now |
| 19 | engine only for now |
| 20 | not yet (feedback form) |
| 21 | not yet (fact questions for edutainment) |
| 22 | carried for the sample: rotation now over the last 10 orders, as yours |

## Open questions for the home PC

a. `docs/pricing-calibration.json` has fixed rupee rates (`credit_inr` 0.014025, `render_inr_per_hour` 30). The
   owner's rule is the day's forex rate, never a fixed ₹/$. Can the calibration move to USD, so the website quote
   reads it directly?
b. `docs/licences.md:33` says "only CC0" but its table allows CC-BY with credit. Which? The website sample accepts
   CC-BY with credit today.
c. `engine/soundwords.mjs` runs as a command when imported. Could its lexicon be exported as JSON (like
   `labels.json`) for row 8?
d. The rules export (`media/rules/narration.json` in R2): please add `loudness.true_peak_dbtp` (−1).
e. Stage 2 of the bridge (owner wants it): a GitHub job in the engine repo that opens a pull request on the website
   with `npm run engine:sync` whenever a mirrored file changes. OK to plan?
