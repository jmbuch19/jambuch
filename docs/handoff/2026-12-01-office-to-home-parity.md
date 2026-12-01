# Office PC → home PC, 1 Dec 2026 (evening): the parity register, row by row

Website branch `engine-mirror` (from main 5ce5401), against engine 7796253. Answers `docs/saathi-parity.md`. Copy the
"Website status" column into the register.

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
| 1 | carried (reading with proof, one question at a time; the writer doesn't see the quotes yet, the reviewer does) |
| 2 | carried: your schema, your quoteFound, your fromSaathi; pack carries `script.paragraphs`. Not yet: `intake.schema` shape for the whole pack, `labels.json` on the pages |
| 3 | partly: your playbooks and guardrails drive the plan (via your code); horror-for-children stops. Not yet: cards 1–2 |
| 4 | partly: your sections and crossings drive the plan. Not yet: the writer's one question at the turn (card 2) |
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
