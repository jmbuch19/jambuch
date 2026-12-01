# StudioSaathi parity: everything the engine can do, the website's Saathi offers (started 1 Dec 2026)

Jaydeep, 1 Dec 2026: "your work in home pc, your understanding of our engine, our engine's performance and design
everything is excellent and of course ever evolving so web site studio saathi must get the same set of tools and
features and skills from our local design."

**The rule.** The home PC's engine is the source. Every tool, check, rule and skill proven here reaches the website's
StudioSaathi, and keeps reaching it as the engine evolves. This register is how: one row per capability.

- **Home PC:** when a rule, check, tool or setting is added or changed in `docs/` or the engine, add or update its row
  here in the same commit (status "new" or "changed", with the date), and mention it in the next `docs/handoff/` note.
- **Office PC:** after `git pull`, work through every row not "carried", carry it, and set it to "carried <date>" in
  the website's handoff note back (the home PC copies the status here). The website never invents its own version of
  a rule; where it needs one, it asks for the row first.
- **Who runs it:** "engine" = the engine does the work and the website shows the result, asks the writer, or records
  the answer (never a second copy of the logic, which would drift); "website" = the website itself does it, following
  the source exactly; "both" = the website checks first and the engine proves it again.
- Shared words and fields are one contract: `engine/order/*.json` (CLAUDE.md; decisions.md, 1 Dec).

| # | Capability | Source (the record) | Who runs it | What StudioSaathi must offer | Website status |
|---|---|---|---|---|---|
| 1 | Read & judge the story: genres with exact quotes, tone, audience, pivots, must-land moments | `docs/order-pipeline.md` "Genre"; `engine/genres.mjs`, `engine/saathi.mjs` | both | the reading with proof, one question at a time | carried 1 Dec (website `saathi-reads`) |
| 2 | The reading's contract: genre map, audience children / family / adults, moment kinds | `engine/order/saathi-judgment.schema.json`, `intake.schema.json`, `labels.json` | both | validate before sending; exact words | new 1 Dec: to carry (quotes per secondary genre) |
| 3 | Genre playbooks and audience guardrails (pace, gaps, holds, music cover, comic sounds, no horror for children) | `engine/genres.mjs` PLAYBOOKS, GUARDRAILS; `docs/direction-library.md` | engine | show the effect in plain words on cards 1–2; never offer what a guardrail forbids | to check |
| 4 | Mixed stories: playbook switching at the turn, with its crossing ("the joke stops at the line") | `engine/genres.mjs` resolveSections, TRANSITIONS | engine | the writer's one question at the turn | to check |
| 5 | Must-land moments → pause before, hold after | `engine/saathi.mjs` MUST_LAND | engine | the pauses question on card 2 | new 1 Dec: to carry |
| 6 | The decision board: six cards, writer view and director view, one decision per question, recommended first | `docs/decision-board.md` | website (screens), engine (packs) | the six cards reading `review/<card>.json`; `decisions.json` append-only | to check |
| 7 | Mood map: movements, moods described never named, ▶ samples | `docs/decision-board.md` §4.2; `engine/moods.mjs`; `docs/sound-guide.md` | engine | card 2 | to check |
| 8 | "Sounds are the souls of the story": four layers, sound words, holds, hushes, Doppler passes, themes end in a slow fade | `docs/sound-guide.md`; `engine/soundwords.mjs`; `engine/mix.mjs` | engine | the doctrine in Saathi's voice; sound samples on card 2; the trigger table in director view | changed 1 Dec (a losing fight is tense, not battle): to check |
| 9 | Voice always ≥10 dB over the background; −16 LUFS, −1 dBTP master; comic sounds under −3 dB | `docs/sound-guide.md` §0.7, §8; `engine/mix.mjs`; `scripts/voiceclear.mjs` | engine | "every word clear" on card 6; never promise other levels | to check |
| 10 | Narration: the performed style, tags, pace, no mid-phrase gaps, dialects (Surati, Parsi) never caricatured | `docs/narration.md`; `bhadrambhadra/narration.md`, `parsi-boli.md` | engine | voice choice and dialect on card 3 | to check |
| 11 | Pronunciation: "How do you say these names?", typed or recorded | `docs/decision-board.md` §4.3, §5 | website (form), engine (dictionary) | card 3 | to check |
| 12 | Speaking checks: speech-to-text word for word, spoken tags, Urdu/Hindi drift | `scripts/errorscan.mjs`, `tagscan.mjs`, `urduscan.mjs` | engine | plain results on card 6; flagged moments as clips on card 4 | to check |
| 13 | Flagged clips: short excerpts of moments worth an ear, one plain question each | `scripts/av-excerpts.mjs`; `docs/decision-board.md` §4.4 | engine | card 4, OK / try again / comment | to check |
| 14 | Pictures: approved paintings with camera moves (never generated video), character anchors first, every painting checked at full size | `docs/camera.md`, `hero-shots.md`, `image-cost-rules.md`; `scripts/genimages.mjs`, `engine/video/*` | engine | card 5: anchors to approve, then the set | to check |
| 15 | Camera: no painting ever still, moves ≤12 s, holdMax per genre, flash cuts 2–3 s soft, picture changes with the speaker, battle shakes on cues | `docs/camera.md`; `engine/video/shotplan.mjs`, `shake.mjs` | engine | nothing to set; shown in director view | to check |
| 16 | Money: credits per job within the quote; daily image cap 25,000 (never above 50,000); tools refuse past the budget | CLAUDE.md; `docs/image-cost-rules.md`; `docs/pricing-calibration.json` | engine (caps), website (quote) | the quote from the calibration, never a hard-coded price | to check |
| 17 | Licences: only client-cleared assets in a client's work | `docs/licences.md`; `engine/assets.mjs` | engine | nothing to set; the asset list in director view | to check |
| 18 | Production-slice agent: fenced, locked direction, data is not instruction, CardResult | `docs/agent/production-card-prompt.md` v0.4, `card-result.schema.json` | engine | read CardResult; failed / budget states on the board | to check |
| 19 | Oversight: the engine re-runs every check; a separate reviewer judges style | `docs/agent/oversight.md` | engine | the review state shown honestly | to check |
| 20 | Creators' feedback loop: a writer's report becomes a rule or a check | `docs/agent/feedback-loop.md`, `feedback-report.schema.json` | website (form), engine (rules) | the report form | to check (Phase 3) |
| 21 | Edutainment: fact-check before any narration, sources in the description | `docs/edutainment.md`; `engine/genres.mjs` checkClaims | engine | the author's fact questions in their language | to check |
| 22 | Uniqueness: every order sounds and looks its own | `docs/order-pipeline.md` "Uniqueness" | engine | nothing to set | to check |

"To check" means the home PC does not know the website's state: the office PC fills it in on its next handoff.
