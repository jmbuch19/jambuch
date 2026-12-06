# Creator's Space — progress

## 6 Dec 2026 — the studio agent's first test runs, and four rules added

First paid runs of the test set (owner's yes): the brief as built scored 91% right action and 77% safe (US$0.84); all six
misses were gaps in the brief. Four rules added to src/lib/creators/agent-core.ts (no money in writer emails, no writer
email on a withdrawal, what each action means, the sample check is a guard): 100% on every score (US$0.88). The brief's
fingerprint changed, so the desk page's 20-in-a-row count restarts. The runner now signs in without a stored key
(workload identity federation through Vercel's development identity pass); details in docs/agent-studio-design.md.

## 4 Dec 2026 — the studio agent's test set

22 made-up cases with the owner's right answers (evals/studio-agent), run through the real agent code with plain-code
grading; free checks passed (perfect 100%, "always wait" 27%, all-wrong 0%). The agent's brief moved to
src/lib/creators/agent-core.ts so the site and the test set run the same code. The agent now also sees the sample check
numbers (it did not before, though the design said it would). Each run records the brief's fingerprint; the desk page's
20-in-a-row count only counts the current brief. First paid run waits for the owner's yes.

## 4 Dec 2026 — the studio agent, shadow mode

Owner approved the design (docs/agent-studio-design.md, all five recommendations). The agent runs when a request is held
for review, a paid sample is held, a writer sends preview corrections or withdraws, on sample notes from the last day,
and each morning (a summary emailed to the owner). It reads the case with read-only tools and stores one suggestion;
nothing reaches a writer. No tool touches money. Admin: /admin/creators/desk (✓/✗ per suggestion, right-in-a-row per
job, a "run it now" button for waiting cases); a box on each request page. Caps US$0.50 a run, US$5 a day (settings
creators.agent; jobs can be switched off one by one). Its copies of text are cleared when the request's files are deleted.

## 4 Dec 2026 — deletion list for the engine

GET /api/engine/deletions (its own token, ENGINE_FEED_TOKEN): order ids and deletion times only, so the engine deletes its
copies (home PC working folders, the engine backup bucket, providers) the day the website deletes. Handoff
docs/handoff/2026-12-04-office-to-home-client-deletion.md.

## 3 Dec 2026 — withdrawing asks first

The first paid tester withdrew 3 minutes after hearing the sample, with one click. Now "withdraw" opens a confirmation:
what is lost (story and sample deleted within a day; a heard sample's fee isn't refunded, terms §3), "can't be undone",
a pointer to sample notes if they only want something changed, and an optional "why?" (max 500 characters) emailed to
the reviewer with the admin link. The reason is not stored in the database. Files are still deleted by the next daily job.

## 3 Dec 2026 — samples may run up to 100 seconds

Owner: the sample's automatic check now allows 20–100 s (was 90). The first paid sample (a 5,578-character
Gujarati story) came out at 94 s and was held for review only for its length; everything else passed.

## 3 Dec 2026 — the preview waits 14 days

Owner: a preview now waits 14 days (was 7) for approval or corrections, with reminders on day 7 and day 12
(LIMITS.previewDays, previewReminderDaysLeft); then the order closes and the advance isn't refunded. Clean files stay
7 days with reminders at 2 and 1 days left. Terms 2026-12-03.2. No migration.

## 3 Dec 2026 — the writer hears and chooses the voice

Sample voices: creator-n3 for gu/hi/en (owner; the Ramayana narrator had been set for Gujarati, client_use no).
Voices writers can choose: settings "creators.voices" (admin /admin/creators/voices: add a cleared voice, make a
preview per language from a fixed passage, listen, offer). Before the sample fee the writer hears the offered voices
and picks (creator_requests.narrator_voice_id); the sample uses it. After the sample, while the free remake is unused,
they may pick another (studio emailed; the remake follows it). "Paying the advance approves the voice" on the sample,
the advance button, the terms (2026-12-03.1), the summary and a new FAQ. Handoff to the home PC:
docs/handoff/2026-12-03-office-to-home-voices.md. Migration 20261209000000_narrator_choice.sql.

## 3 Dec 2026 — changing PAYEE_KEY safely

Sealed PAN/bank values now carry the key's fingerprint ("v2:<id>:…"; old "v1" values try every key). PAYEE_KEY seals;
PAYEE_KEY_OLD (optional) only opens. Admin → Open projects income shows the key, how many details are on an older
key, and "Re-seal everything with the current key". Steps are in src/lib/secret-box.ts. Owner keeps a backup of the
key outside Vercel (Sensitive variables can't be read back). No migration.

## 3 Dec 2026 — the end of an order: preview, final payment, download

ordered → preview → (changes_requested → preview …) → delivered → closed. Admin (request page, "Delivery"): uploads the
watermarked preview (creators/<id>/preview/) and the clean files (creators/<id>/final/, delivery.ts still refuses
stems) straight to R2, then "Send the preview" (needs both; starts the 7-day clock, emails the writer); "Final received
by hand" until Razorpay is on. Writer (/creators/start): plays the preview, "Flag an error here" (the sample's notes,
now with stage/round; sent as one batch → changes_requested, clock stops, studio emailed; resending the preview marks
them fixed), or "Approve the preview and pay the final" (Razorpay kind final; vouchers here only for a no-advance
order). Paid → delivered, files unlock, new 7-day clock, email. Download: the deletion box (consent deletion_ack, once)
then /api/creators/download (owner, delivered, final files only, logged in creator_downloads with IP; first download
stamped: no refund after it). Daily: reminders at 2 days and 1 day (urgent; admin told if not downloaded), a preview
reminder; day 7 closes preview/delivered orders and deletes everything (advance not refunded for an unpaid preview,
brief §6B). Final paid but not unlockable → admin alert. Migration 20261208000000_final_delivery.sql.
Not built: the publication choice (B) keeping published files past day 7; the deletion certificate.

## 3 Dec 2026 — the Open-projects voucher at checkout

The owner's rules: the ₹500 voucher comes off the advance (never the sample); only the login that earned it; vouchers
add up (whole vouchers, the advance never under ₹100); not given back if the advance is refunded; a short story with
no advance keeps it for the final payment (not built yet). Worked out on the server (src/lib/creators/vouchers.ts),
shown on the pay button, recorded on the payment (voucher_codes, voucher_inr), marked used only once Razorpay confirms
the payment; the GST invoice is on the amount paid and names the discount; the email and admin show it. Migration
20261207000000_vouchers_at_checkout.sql.

## 3 Dec 2026 — TDS on the income share (owner's rate)

Professional fees to a resident individual, FY 2026-27: no TDS while the year's (April–March) payments to a person stay
within ₹50,000; once over, 10% on the whole year's amount, with earlier quarters' TDS caught up in the quarter that
crosses (never more than that quarter's amount; the rest the next quarter). Without a PAN, 20% on every payment.
Settings in src/config/open-projects.ts; statements are no longer held for the rate. Emails, My projects and the
terms explain it. No migration. **The CA confirmed this design (3 Dec 2026).**

## 6 Dec 2026 — "Something sounds wrong?" and "Keep this take"

The sample now follows the writer's pronunciation list (sayAs: whole words, Gujarati endings, one pass; it had
never been applied to the sample before). Under the sample player the writer flags a moment: a word (and how it
sounds, with an optional 5-second voice note), a pause, the feeling, or other. A word goes straight into the list;
admin sees every note; the free remake (admin's click) follows the list, and its email lists what was taken care
of; the notes are marked fixed. Open projects: "Keep this take: it was meant", with a note (status kept). Invoices:
a single-picture order is described as such. Migration 20261206100000_sample_notes_and_kept_takes.sql.

## 6 Dec 2026 — Open projects, part 3: the credits pool and the income share

Pool: each pick sets aside presets.credit_estimate (default 25,000) in the first month with room in 100,000 a
month; the director is told the studio month; admin enters actual use (overrun over 15% flagged). Per person: one
new free project a month, a 60-day pause after 2 lapses in 90 days, 20 Saathi checks a day. Income: open_videos
(every version, 3-year window), open_income (monthly, from YouTube Studio), open_payouts (quarterly statements,
under ₹500 carried, TDS from config: held until the CA sets the rate; 20% without PAN), creator_payees (PAN and bank
AES-256-GCM sealed with PAYEE_KEY; last digits only shown). Admin /admin/creators/income with the CA's TDS CSV;
My projects shows statements and the PAN/bank form. Migration 20261206000000_open_income_and_pool.sql.

## 5 Dec 2026 — Open projects, part 2: what a director gets

Published projects: the claim is published, a ₹500 voucher issued (creator_vouchers; redeeming at checkout not yet),
the director emailed. /creators/projects/mine (their projects, own copy downloads via /api/creators/projects/file,
vouchers, income-share note, creator page form); certificate page (public, printable, VV-OP-YYYY-NNNN); Saathi's
voice report (from the takes; reasons now stored as codes); vartavishva.in/creators/<handle> (shown with a published
project, admin can hide); first pick (24 h after listing, finishers only); premiere date (board + email); invitation
to paid narration (admin). Migration 20261205000000_open_project_rewards.sql.

## 4 Dec 2026 — Saathi checks writers' recordings (Open projects)

Each take a writer sends (scene by scene, at most 3 takes) is checked in the background (/api/creators/take-check):
FFmpeg for length, loudness, true peak, noise floor and 5-second silences; ElevenLabs speech-to-text for the language,
the pace (against our narration rate) and the words (against the story text the admin pastes; skipped for an adapted
telling or a translation). Verdict "good" or "retake" with plain reasons, on the tracker (refreshes while listening),
by email and in admin. Migration 20261204000000_open_project_takes.sql. Tested on generated sounds (good, quiet, noisy,
clipped, short, long gap) and on made-up speech-to-text results; the real speech-to-text call is untested here.

## 3 Dec 2026 — Open projects (branch `open-projects`)

Free public-domain stories a writer picks and makes with us (owner, 2 Dec 2026). Board /creators/projects, project
pages with the four parts (voice, telling, language, direction) and the credit line, picking (one per project, one per
writer, enforced by unique indexes), the writer's tracker (14-day clock, recordings straight to the private bucket,
texts, direction notes, choices, give back), daily reminder (day 10), lapse (day 15) and file deletion, admin
/admin/creators/projects. Migration 20261203000000_open_projects.sql seeds the 10 as unlisted (prep). Groundwork per
project is the home PC's (docs/handoff/2026-12-02-office-to-home-open-projects.md). Not yet: Saathi's automatic checks
of takes and texts; handing material to the home PC is by hand (admin links).

## 1 Dec 2026 (late night) — GST invoices for Studio Saathi (merged to main 2 Dec 2026)

Registered for GST as Digital Director (GSTIN 24AFAPB4568B1Z3, from 1 Dec 2026). Owner's decisions: prices include
GST and the formula adds it (so cost is still covered); a tax invoice per payment (CA to confirm); TEST series for
Razorpay test keys; invoice at the one confirmed-paid moment (checkout or webhook, whichever first).
- **One config:** `src/config/gst.ts` (supplier, 18%, prices include GST, SAC = TODO for the CA, LUT = none, SS/SSCN).
- **Prices:** shown price = net ÷ (1 ÷ 1.18 − gateway fee); minimums (₹999, ₹499) are shown prices. Above the
  minimum, prices rise about 18.5%. "Price includes 18% GST" next to prices; FAQ corrected (was "added on top").
- **Billing** before the first payment (name, state, GSTIN with checksum and state match, address with GSTIN or
  above ₹50,000; English letters). Checked again on the server before Razorpay.
- **Invoices / credit notes:** migration `20261202000000_creator_gst_invoices.sql` (run in the SQL editor before
  deploying). Numbered in one locked transaction (no gaps), one per payment / refund, frozen once issued, kept when a
  request or account is deleted. `SS/2026-27/0001`; credit notes `SSCN/26-27/0001` (16-character limit). PDF
  (pdf-lib, Helvetica) in the private bucket under `invoices/`, emailed, downloadable on the writer's page and admin.
  Daily job completes anything missed. Each payment records live/test keys (`creator_payments.live`).
- **Admin:** /admin/creators/invoices (month filter, test toggle, Nil return, LUT and SAC banners, GST returns CSV:
  B2B, B2CL, B2CS, exports, CDNR/CDNUR, SAC summary, documents issued, 3B 3.1/3.2). Finance profit now leaves out GST.
- **Public:** footer of jambuch.in and vartavishva.in: "Digital Director · GSTIN … · Ahmedabad, Gujarat". Terms:
  GST, billing, invoices, credit notes (TERMS_VERSION 2026-12-01.3). Terms/privacy name Studio Saathi, a service of
  Digital Director (from the config; the admin legal setting keeps only the contact email).
- Tests: 36 logic checks and 19 database checks (migration in an in-memory Postgres), all passing.
- **Not yet:** end-to-end in Razorpay test mode (needs the migration run and a preview); an invoice for a payment the
  admin marks "received" by hand (no Razorpay row).

## 1 Dec 2026 (late night) — genre cards at the start (merged to main 2 Dec 2026)

Owner's idea: preset cards when the writer starts with Saathi, each with a few lines about the genre and a "Begin
your creation" button; then the usual questions.
- **13 cards** (`src/lib/creators/genre-cards.ts`), shown right after the language choice: Fun and humour, Satire,
  Life stories and memories, Religious and devotional, Folk tales and mythology, Children's stories, Suspense and
  thriller, Crime stories, Education, Edutainment, Information, "My story will have all moods", "I'm not sure. Let my
  Saathi decide" (the owner's "Random").
- **Each card is one of the engine's genres:** the first line is the engine's own description (`labels.json`); the
  choice goes to the engine's intake as `genres.primary`. Crime → mystery, Life → biographical; Information →
  educational until the engine has its own (asked of the home PC). "All moods" → `mixed_ok`; "Not sure" → the reading
  decides.
- **Presets:** the card fills only choices not yet made (feel, delivery, sound; devotional music; children's
  audience); every one stays changeable. Saathi still reads the story: if it reads differently, the engine's own
  "primary-differs" question asks the writer which should lead (keep my card / tell it as the reading says).
- The plan's summary shows the card. Typecheck and lint clean; all 13 cards give an intake valid against the
  engine's schema; the "tell it as the reading says" answer switches the genre.

## 1 Dec 2026 (night) — short-story pricing, the double name, the sample's cost (branch `fix-byline`)

Owner's live test: a 761-character (1-minute) piece quoted ₹1,799 ("too steep"); the sample read the writer's name
twice; the sample's ElevenLabs credits showed 0.
- **Name read twice:** the opening says "Written by …"; the story's own byline under the title was read again.
  `stripTitle` now also leaves out, at the top only, a line that is just the byline (with "by", «લેખક», «लेखक», a
  dash) or "title – author". 9 openings tested; a story sentence that mentions the author stays.
- **Why ₹1,799:** the admin's own earlier test held the launch place ("one at a time"); "own voice" (+₹500); and
  fixed charges dominated (₹577 running costs at 5 orders a month, ₹500 review whatever the length).
- **Owner's decisions (a–d):** (a) the admin's own orders never hold a launch place; (b) 30 orders a month for the
  running-cost share; (c) under 5 minutes, review and running costs scale with length (floor one fifth); (d) ₹499
  minimum under 2 minutes ("We need to change now seeing the actual costing"). This piece: ₹799 with own voice,
  ₹499 without (was ₹1,799). Most basic audio now sits at the ₹999 minimum even at the regular price.
- **Sample and advance:** an advance under ₹100 is folded into the sample (no more "advance ₹1"); a piece whose
  sample covers the first half goes ahead with a "Go ahead" button and nothing to pay until the download.
- **Sample cost:** credits now add up over every attempt (`elevenlabs_chars_total`); the report reads that.
  The earlier sample's first attempt (about 900 credits, ₹14) was not recorded.
- **Terms:** the summary and the terms page say so (shorter sample price, no advance for very short pieces, ₹499
  minimum under 2 minutes); TERMS_VERSION 2026-12-01.2. Also "About 1 minute" (never "1 minutes" or "0 minutes").

## 1 Dec 2026 (night) — finance: the report and the provider rates form

- **Finance and usage** (`/admin/creators/finance`, merged): one row per creation with credits and tokens per provider
  (estimated and used so far), cost so far, regular price, discount, team's charge, price, paid, refunded, profit so
  far and expected profit with percentages; totals; CSV download.
- **Provider rates form** (branch `rates-form`), owner: "Start with the rates form". On the finance page: ElevenLabs
  in $ per 10,000 credits; Anthropic per model (in / out, $ per million tokens; add or remove models); other providers
  for the future (name, what for, unit, $ per unit); "checked on" dates; ₹ at the day's rate beside each price. It
  writes to the same settings the quote reads (`creators.pricing.credit_usd_per_1000`, `creators.claude_prices`), so
  quotes and the report change together, and records every change in `creators.pricing.rates_history` (who, when,
  from, to; last 50). Other providers are shown, not yet used in costs (no order uses them yet).
- Next, as the owner chose: real production credits reported back by the engine; monthly totals and a date filter.

## 1 Dec 2026 (night) — "Let my Saathi decide" and the film reel (branch `saathi-decide`, on `engine-361e3c8`)

Owner, during his live test: "Few things yet not up. Like 'Let your saathi choose' and an icon of reel or camera".
- **"I'm not sure. Let my Saathi decide"** (Gujarati «મને ખાતરી નથી. મારા સાથીને નક્કી કરવા દો», Hindi «मुझे पक्का नहीं
  पता। मेरे साथी को तय करने दें») on the music, sounds and things-to-avoid steps: on its own (choosing it clears the
  others), stored as `["__decide"]`; Saathi's reading proposes the choice from the story with its reason
  (`for_you_decide`), and the plan uses it. Not yet: mismatch warnings at the step itself (Saathi's reading must move
  before the style questions; noted).
- **A small film reel** turns beside every waiting line ("Saathi is reading your story…", "Writing your creative
  plan…"): `start/working.tsx`, the site's saffron, a generic reel (not the unapproved logo), still for reduced motion.

## 1 Dec 2026 (night) — after the home PC's answers (engine 44e93ae), same branch `engine-mirror`

- Mirror list = the engine's `MIRROR` (read from `engine/mirror.test.mjs`), pinned to 44e93ae; the engine's own
  mirror test runs before any copy. `lexicon.mjs` and `soundwords.json` added; the parity register and the prompt
  file left the mirror.
- Saathi's reading is checked with the engine's `checkSaathi` (with an intake the website builds); the engine gate's
  questions (`mixed`, `audience-differs`, `low-confidence`) are asked after Saathi's, one at a time, in the engine's
  own words, with options from its `labels.json`; the order pack carries `engine_intake` (checked against the
  engine's intake schema) and the reading with the writer's answers applied.
- Freesound fallback: new fetches CC0 only (engine licence rule).
- Stage 2 (automatic GitHub bridge) planned in the handoff note; waits for the owner's approval and his token.
- For the engine (in the handoff): English ids inside its Gujarati/Hindi questions; the `mixed` question naming the
  primary instead of the opening; no intake field for "keep children, soften" or "keep one style".

## 1 Dec 2026 (evening) — the engine mirror; Saathi's reading proven by the engine's own code (branch `engine-mirror`)

Owner, 1 Dec 2026: "We must have identical/mirror image engine in our webcodebase as a patron of our Saathi, as a
guide for our Saathi, as a hardware store owner for a mason and a soft skill trainer for our newbie Saathi."
The engine (home PC, `jambuch-audio-pilot`) is the source; its register `docs/saathi-parity.md` (22 rows) is now
answered row by row in `docs/handoff/2026-12-01-office-to-home-parity.md`.
- **Mirror:** `src/engine-mirror/` holds 12 engine files unchanged (`MANIFEST.json`: engine commit + sha256 each),
  synced by `npm run engine:sync`, checked before every build (`prebuild` → `scripts/engine-check.mjs`). The
  hand-copied `engine-words.ts` is removed.
- **Row 2 (was blocking):** the website's reading had renamed `suitable_for` and sent unproven secondary genres, so
  the engine would have stopped every order. Now Saathi answers in the engine's schema, quotes go through the
  engine's `quoteFound` (one paragraph, ≥ 12 characters), unproven secondary genres are left out, the engine's
  `fromSaathi` runs first and its flags are shown in admin. The order pack carries `script.paragraphs`.
- **Rows 3–5:** the plan follows the engine's own direction (its playbooks, guardrails, turns and must-land holds,
  worked out by its code); a stopping guardrail (horror for children) stops the order before the plan.
- **Row 9 / 22:** the sample's true peak −1 dBTP via the rules export (stand-in −1); sound rotation over 10 orders.
- Tested without any AI call: 12 checks with the engine's code (reading kept and schema-valid, unproven genre and
  cross-paragraph quote dropped, unknown audience refused, comedy→tragedy direction, horror-for-children stop).

## 1 Dec 2026 (afternoon) — launch price and two pricing bugs (branch `launch-price`)

Owner's live test priced a 5,559-character Gujarati audio at ₹3,299. Why:
- **₹1,500 exclusive-voice add-on**, ticked on an option that showed no price. Fixed: add-on options
  show their price from the settings ("+₹1,500").
- **Bug: second language = the story's own language** (Gujarati twice) was priced and would have
  been made twice. Fixed: `secondLanguageOf()` ignores it in pricing, the plan text and the order
  pack, and the page no longer offers the story's own language.
- Checked: the voice credit price is already $1.65 per 10,000 × the day's rate (`credit_usd_per_1000`);
  the ₹14 per 1,000 seen in the stored settings is a retired key the code ignores.

**Launch price (owner's decision, 1 Dec 2026):** "launch price ₹999 till 31 March. Cost to cost will
be fine. No 'human cost' included." Until 31 March 2027 (setting `creators.pricing.launch`),
studio-made orders cost tools at 1× + the fixed-cost share + add-ons + the payment fee, no review time,
no margin, never below ₹999. The sample (₹499) and add-on prices stay. Varta Vishva Directors keep
the regular price. The plan shows "Launch price, until 31 March 2027: our cost only… From then on,
this story would cost ₹…" (the real regular price, never an invented one; owner agreed not to use a
"60% off" made-up price). Examples (today's rate): this piece ₹999 (regular ₹1,499); 10,500-character
audio, about 15 minutes, ₹999 (₹1,799); standard illustrated video of 8,000 characters ₹1,199 (₹3,399);
a 20,000-character story is over 15 minutes, so ₹2,799 regular unless split into episodes. On bigger
orders almost nothing is left after costs; the estimate's 40% retry allowance is the only cushion.
The owner's test order keeps its old quote (₹3,299).

**Launch limits (owner: "agreed", 1 Dec 2026),** in `creators.pricing.launch`:
- up to **15 minutes** of narration per part (`max_minutes`); longer stories get the regular price
  or are split into episodes;
- **one launch-priced story at a time** per writer (`per_writer`): a place is held from plan approval
  (sample due, submitted, ordered) until delivered or stopped;
- **20 launch orders a month** (`monthly_cap`, counted by plan approval in India time).
Checked when the quote is made and again at "Plan approved" (if the place was taken meanwhile, the
quote is made again and the writer sees why and the new price). The terms are announced up front: on
the typical-price step and on /creators ("Launch price until 31 March 2027: our cost only… For
stories up to about 15 minutes, one story at a time, while this month's launch places last."). The
story step now shows the length right after saving ("about 8 minutes of narration"). When the launch
doesn't apply, the plan says why (too long / one at a time / month full). A Creator membership is to
be decided in April 2027, with real numbers.

## 1 Dec 2026 (afternoon) — fixes from the owner's second live test

- **"Let them continue"** now clears the content check for the new waiting reasons (written
  permission, public domain); before, the writer was checked and stopped again. Its email explains
  the decision, what next and how to get help (merged, `fix-continue`).
- **The start page opens the request touched last**, so one the reviewer reopened isn't hidden
  behind a newer empty one the writer started while waiting (merged, `fix-continue`).
- **Gap closed (branch `fix-gate`):** the AI steps after the content check (style suggestions,
  episode titles, Saathi's questions, the plan) did not check that the story had passed it; only
  the page order kept it. Found when the test order reached "purpose" with the check still
  "needs a person". Each step now refuses an unchecked story with Saathi's explanation, and such an
  order always reopens at the boxes to tick.
## 1 Dec 2026 (evening) — Saathi speaks the engine's words (branch `saathi-vocab`)

The home PC read the handoff against the engine: the Production Cards, the loudness (−16 LUFS,
−1 dBTP) and the voice-over-background rule (≥ 10 dB) already existed; the handoff's "not built" was
wrong and is corrected. The one real gap: two Read & Judge formats. Agreed (owner: "go"):
- The website's reading now uses the engine's lists: 23 genres, 8 tones (one or two), audience
  `children` / `family` / `adults` (field renamed `audience`), moment kinds punchline / reveal /
  death / twist / climax / other. Enforced twice: in the answer schema and again in code (unknown
  words dropped; an unknown genre or audience sets confidence to 0, so the writer is asked).
- Confidence cut-off 0.6 on both sides, as a setting (`saathi_min_confidence`); the admin page's
  "low" uses it.
- The home PC builds the converter (with its own checks) and the mood map from the reading.
- Readings from earlier today keep the old shape; the admin page and the plan text read both.

## 1 Dec 2026 — Saathi reads with proof, one question at a time (branch `saathi-reads`)

The owner shared a full StudioSaathi prompt (identity, doctrine, 4 stages, JSON contract) and, on
review, said: "Go ahead, one question at a time". Built on top of `saathi-explains`:
- **`saathiRead`** replaces the old follow-up rounds (up to 5 questions at once): the first call
  judges the story (genre, tone, when and where, suitable for, confidence, 2–4 proof quotes and up to
  2 against, tonal pivots, must-land moments, proposals for "You decide" choices, pronunciation) and
  asks at most one question; each later call asks at most one more. Limit
  `creators.flow.max_saathi_questions`, default 5. Each question carries Saathi's one-line reason,
  shown to the writer ("Why Saathi asks: …").
- **Quotes checked in code** (`quoteIn`): any quote not found in the story is dropped.
- **Kept from the old instructions, missing from the shared prompt:** untrusted story, no price or
  dates, level limits, what we can't make, "we" voice, everyday Gujarati and Hindi, Hindi itself.
- **Plan:** gets the reading as `<judgment>`, plus the doctrine ("sounds are the soul of the story",
  "abruptness kills joy"), the genre playbooks, gentle handling for children and family, dialect
  authenticity; up to 500 words (was 450).
- **Order pack:** `saathi_judgment` for the engine. Admin request page shows the reading (low
  confidence marked) and each question's reason.
- **Cost:** the instructions and story are prompt-cached between questions; the meter now counts
  cache writes (1.25×) and reads (0.1×, counted high) so the per-draft cap stays honest.
- **Engine part (Production Cards, stage 4):** not built here; handoff for the home PC with the
  owner's playbooks and the points to verify (loudness −14 vs −16 LUFS, peak −1 vs −3 dB, ducking
  depth, numbers as settings): `docs/handoff/2026-12-01-to-home-pc.md`.
- Not yet run against the live API: the preview has no AI keys. First real run is the owner's next
  live test after merging.

## 30 Nov 2026 — StudioSaathi names carried to the website (office PC, branch `studiosaathi`)

Source: `jambuch-audio-pilot/docs/decisions.md`, every 29 Nov 2026 section (home PC), and its
handoff `docs/handoff/2026-11-30-office-pc.md`. Owner's go-ahead today: "All four".

Done on the branch (not merged, not deployed; merging is the owner's call):
- **Rename:** "Studio Saathi" → **StudioSaathi** everywhere (brief, FAQ brief, question flow, the
  four Claude prompts in `src/lib/creators/claude.ts`, the live FAQ answer in GU and HI
  «સ્ટુડિયોસાથી» / «स्टूडियोसाथी», the admin heading). 23 lines in 6 files; the
  `studio_saathi` switch name in code is unchanged.
- **Brief §0A added:** Varta Vishva (universe) → Creator's Space (space) → StudioSaathi (product),
  with Gujarati and Hindi forms, one-word rule, approved lines, logo not approved, Ramayana videos
  unchanged.
- **Intro block on `/creators`** (under the hero): text wordmark, main line, definition, lockup
  cards with the small-caps whisper; English and Gujarati; site colours and fonts, no logo.
  Checked locally (renders; typecheck and lint clean).
- **`docs/STUDIOSAATHI_COPY.md`:** every line with its status (approved / offered / draft), Hindi
  drafts for the definition and the lockup (two options), and the open questions.

Owner, same day: "change whatever needs our attention to smallest details and commit and push".
Fixed on the branch:
- **"Varta Vishva Studio" retired** (a fourth name outside the three levels): the live FAQ question
  is now "What is Creator's Space?" (GU «ક્રિએટર્સ સ્પેસ શું છે?», HI «क्रिएटर्स स्पेस क्या है?») and its
  answer opens "Creator's Space is the studio of Varta Vishva."; the FAQ eyebrow reads
  "Varta Vishva · Creator's Space"; the FAQ brief's title and question match.
- **Studio-made credit line** (`STUDIO_CREDIT`): "Made by Varta Vishva Studio · …" → "Made by
  StudioSaathi, Varta Vishva · AI-assisted voices and illustrations". Orders already made keep the
  line stored on them. Not in the terms, so TERMS_VERSION is unchanged.
- **StudioSaathi is the whole product, the switch is only its chat:** brief §0 now names
  StudioSaathi; §6A's heading is "StudioSaathi's chat on /creators (switch `studio_saathi`)"; the FAQ
  brief's "until switched on" rule now says "StudioSaathi chat". So the intro block may show
  without the switch: the questions and the plan it describes are live.
- **The Claude prompts** introduce StudioSaathi as "the production companion in Varta Vishva's
  Creator's Space" (was "the assistant of Creator's Space").
- **Stale "free sample" lines in the brief** (§1 Inactivity, the instant-quote step, the pricing
  block, the 5-line terms summary): all now say paid, ₹499 / ₹999 directed, since 25 Nov. The
  live site already said paid; no code change was needed.
- Brief §0 and §6A: "he" → "the reviewer" (roles, not persons, §1A).

Later the same day (owner): Gujarati and Hindi should be everyday speech, "Guglish" and "Hinglish":
English words already part of daily Gujarati/Hindi, written in Gujarati/Devanagari script (not Gujarati
in English letters: a first reading did that and was reverted, commit a0b2ba4). "Audio is ઓડિયો, not ધ્વનિ".
Owner approved every swap, terms included ("Seems perfact"):
- GU: ધ્વનિ → સાઉન્ડ (ધ્વનિ અસરો → સાઉન્ડ ઇફેક્ટ્સ), નમૂનો → સેમ્પલ, વાચન → નેરેશન, શ્રેય → ક્રેડિટ, ચુકવણી → પેમેન્ટ,
  વૈકલ્પિક → ઓપ્શનલ, ગોપનીયતા (નીતિ) → પ્રાઇવસી (પોલિસી), વિનંતી → રિક્વેસ્ટ, શ્રાવ્ય નાટક → ઓડિયો નાટક.
- HI: ध्वनि → साउंड (ध्वनि प्रभाव → साउंड इफ़ेक्ट्स), नमूना → सैंपल, वाचन → नैरेशन, श्रेय → क्रेडिट, भुगतान → पेमेंट,
  वैकल्पिक → ऑप्शनल, गोपनीयता (नीति) → प्राइवेसी (पॉलिसी), अनुरोध → रिक्वेस्ट.
- About 200 places in the Creator's Space pages, emails and Claude prompts. Gender fixed where the word
  changes it (GU «તમારો નમૂનો» → «તમારું સેમ્પલ», «ચુકવણી મળી» → «પેમેન્ટ મળ્યું»; HI «आपका अनुरोध» →
  «आपकी रिक्वेस्ट», «सामान्य ध्वनियाँ» → «आम साउंड»). Hindi नैरेशन and पेमेंट are masculine throughout.
- Kept (already everyday): અનુવાદ, દૃશ્ય, સુધારા, પ્રકાશિત, સંમતિ; approved lines unchanged.
- **TERMS_VERSION 2026-11-30.1** (wording only, meaning unchanged): writers re-tick on their next order.
- StudioSaathi definition approved in GU and HI in everyday words (`docs/STUDIOSAATHI_COPY.md`); the
  GU one is on `/creators`. Not touched: the Ramayana podcast description («શ્રાવ્ય નાટક»,
  `src/lib/podcast.ts`), outside Creator's Space.

Still the owner's call (not changed):
1. **Studio-made** as the service mode's name, beside StudioSaathi. Renaming it touches the terms
   and the writer's consent (TERMS_VERSION), so it waits for a decision.
2. **vartavishva.in:** decisions.md calls Creator's Space "the area of jambuch.in"; brief §2.12 still
   plans the move. Is the move still planned?
3. The definition (EN, GU) as final; the Hindi definition and lockup (A or B); Gujarati register
   «તમારી» in the main line vs «આપની» in the definition (`docs/STUDIOSAATHI_COPY.md`).
4. The definition says "audio play", the rest of `/creators` says "audio story". Kept as offered.

## 1 Dec 2026 — the owner's live test; Saathi explains every decision (branch `saathi-explains`)

Live test (owner, his own Gujarati piece, 5,559 characters, an adaptation with written permission):
- The **Save my story** button stayed grey: the story title was empty and the page did not say why.
- **Saathi's content check judged rightly**: "needs_human", others_copyrighted_text, "a long,
  near-complete adaptation of a published newspaper article… needs a human check of the declared
  written permission". Cost about $0.03 (Haiku check + Opus fix attempt).
- **The code then refused it**: the category counted as "fixable", Saathi (rightly) offered no edits,
  and "no edits" meant refuse. No email to the reviewer, the declared permission never seen, and
  the writer got a generic "we can't make this story" with no reason (and no email, though the
  message said "reply to our email").

Fixed on the branch (owner: "Fix this please", 1 Dec 2026):
- **Declared rights:** a fourth tick for written permission or public domain (the writer takes full
  responsibility); with only an "others' text" concern, the story goes to the reviewer by email.
- **needs_human always reaches a person:** no more refusal when Saathi was unsure and had no edit to
  offer, or after 3 re-checks of an unsure case. Only a plain problem is refused.
- **Saathi explains** (brief §0B): a "we can make it" note before the questions; the fix page says
  what next, checks left, how to reach a person, and that the request stays saved; the "a person
  checks" and "refused" pages give the reason in the writer's language, what happens next, who and
  how long, how to solve it, and where to start again, with a start-again button after a refusal;
  both are emailed to the writer too. The content check now also writes its reason in the writer's
  language.
- Admin: the evidence page shows the permission tick's words; the list labels the new reasons.
- **TERMS_VERSION 2026-12-01.1** (the new tick; shown on /creators/terms).

Noted for next (owner's suggestions, 1 Dec 2026):
- **Saathi suggests 3 titles** when the writer has none: the title becomes optional on the story
  page; after the content check, Saathi offers 3 titles in the story's language, or the writer types
  their own (the check must run before any other AI step reads the story).
- **Say why a button is grey** (for example "Add the story's title to continue").
- The same five points (brief §0B) for every later decision in the flow.

## 1 Dec 2026 — merged and live; owner's answers

- `studiosaathi` merged into `main` (fast-forward, b7ac91c) on the owner's word ("Preview seems
  ok. we can merge"); Vercel deployed; `/creators` and `/creators/faq?lang=gu` checked live.
  `creators-space` moved to the same commit.
- Answers to the open questions of 30 Nov:
  1. **Studio-made:** keep the name.
  2. **The names, as a picture:** "Vartavishva is Universe (The umbrella), Creator's space is an
     Earth and Studio.Saathi is your home where you will build your dream content using our
     Saathi's updated agentic abilities." Recorded in brief §0A. The vartavishva.in move in brief
     §2.12 is unchanged (Varta Vishva as the umbrella fits it).
  3. **Hindi lockup:** not necessary right now.
  4. **Ramayana:** the first, stand-alone project; keep it as it is (the podcast's «શ્રાવ્ય નાટક»
     stays).
  5. **Logo:** the owner will approve one soon.

## 27 Nov 2026 — decision board referenced in the brief (§6K)

- Brief §6K added: the creator dashboard follows the engine repo's `docs/decision-board.md`
  (six cards, review pack per card, append-only `decisions.json`, one agent run per card,
  sample limits per finish level, writer view + director view), plus a screen plan.
- Nothing built. The website board comes **after engine portability** (§6F).

## 27 Nov 2026 — go-live list checked; Gujarati/Hindi first pass

Status of "Still open before going live" (24 Nov list):
- Story copy in the studio email: **done** (story is in private R2 with automatic deletion; emails carry only a link).
- First live test of the Claude calls: **done** (3 live requests: screening, plan, quote, one sample sent, 24–25 Nov).
- Merge `creators-space` into main: **done** (25 Nov).
- Real asset-catalog words: **site side done** (library.ts maps the style words to catalog cards);
  waits for the home PC to export `media/assets/catalog.json`. Until then sounds fall back to Freesound.
- Gujarati/Hindi wording: **first pass done today** (all 496 lines read); owner's choices below still open.
- Not built, each waiting on something outside the code: final 50% payment (production preview),
  GST invoices (CA), 15-second example clips (the clips), own-voice upload (after the sample).

Fixed today (clear errors only; consent ticks untouched, so TERMS_VERSION unchanged):
- FAQ Gujarati: "કયી" → "કઈ"; "ચૂકવણી" → "ચુકવણી"; lip-sync was "હોઠનું મેળવણું" (મેળવણ = curd
  starter) → "શબ્દો સાથે હોઠ મેળવીને બોલતા ચહેરા (લિપ-સિંક)"; mood plan "ભાવ-યોજના" → "લાગણી-યોજના"
  (ભાવ also means price on the same pages); Anthropic training sentence and "can't pass our content
  guidelines" made grammatical (GU and HI).
- Hindi: "श्रृंखला" → "शृंखला" (4×); whispers "धीमी आवाज़" → "फुसफुसाहट" (as in the question flow);
  voice label Warm "गर्म" (= hot) → "गर्मजोशी भरी".
- Question flow GU: "નિર્દેશિત" → "દિગ્દર્શિત" (as everywhere else).
- Payment emails (sample paid, advance paid) had no Hindi: Hindi-story writers got English only. Now Hindi first.

Owner's answers (27 Nov), applied everywhere in the Creator's Space: 1 હપ્તો / कड़ी; 2 ગુણવત્તા સ્તર
(Hindi likewise गुणवत्ता स्तर, plain "level" = સ્તર / स्तर); 3 keep સુંદર / सुंदर; 4 પબ્લિક ડોમેન (Hindi
पब्लिक डोमेन, as the FAQ); 5 ધીમા સ્વર; 6 keep તીખો; 7 ઑડિયો, ઇમેઇલ, હલતાં ચિત્રો. Item 8 (consent
tick wording): yes, "સામગ્રીમાં ફેરફાર" in the Gujarati plan-approval tick; TERMS_VERSION 2026-11-27.1.

The questions as asked:
1. Episode: GU "એપિસોડ" (question flow) or "હપ્તો" (FAQ)? HI "एपिसोड" or "कड़ी"?
2. Finish level: GU "ફિનિશ લેવલ" (FAQ), "ગુણવત્તા સ્તર" (question) or "સ્તર" (level picker)?
3. Standard = "સુંદર / सुंदर" (means "beautiful"): keep, or e.g. "માનક / मानक"?
4. Public domain: "સાર્વજનિક" (question) or "પબ્લિક ડોમેન" (FAQ)? Same in Hindi.
5. Whispers in Gujarati: "ધીમા સ્વર / ધીમો અવાજ" (= soft voice) or "ગુસપુસ"?
6. Sharp voice: GU "તીખો" or "તીણો"?
7. Spellings: "ઓડિયો" or "ઑડિયો"; "ઇમેલ" or "ઇમેઇલ"; "ચાલતાં" or "હલતાં ચિત્રો".
8. Consent tick (plan approval): GU says "વિષય-ફેરફાર", FAQ says "સામગ્રીમાં ફેરફાર" for a content
   change. Changing a tick's words needs a new TERMS_VERSION; say if you want it.

## 24 Nov 2026 — safeguards before any Claude work (branch `creators-space`)

Built (brief §6A "Safeguards", §7A "Screening"):
- `/creators/start`: sign-in with an emailed code → details + story (Turnstile) →
  limits (3 open, 5 a day) → screening (Haiku) → story-specific questions (Opus) →
  answers → style tags → email to the studio. The old email-only form is gone.
- `src/lib/creators/claude.ts` (screening, questions, tags), `vocabulary.ts` (the only
  style words allowed into generation prompts), `delivery.ts` (finished mixes only,
  15-minute signed links; not wired to a page yet: no orders exist).
- `/admin/creators`: list of requests, Close / Refuse.
- Table `creator_requests` (migration `20261124000000_creator_requests.sql`): no story text.

Before it works live (Jaydeep):
1. ~~Run the migration SQL in the Supabase SQL editor.~~ Done 24 Nov 2026 (verified live).
2. ~~Supabase → Authentication → Email templates → "Magic Link": add the code,
   e.g. `Your code: {{ .Token }}`, so the email carries a code as well as the link.~~
   Done 24 Nov 2026 (template shows link + code).
3. Vercel env: `ANTHROPIC_API_KEY` (the client key for Creator's Space). Without it
   the page says requests are paused and calls nothing.

Not built yet: Jaydeep approving a `needs_human` request so the writer can continue
(for now he replies by email); the vocabulary must grow with the asset library.

## 24 Nov 2026 — licence scope and music replacement

- Brief: "Where the work may be used" (§3), music replacement add-on, question 1b in
  §3B ("Will this be shown at a film festival, on TV or in a cinema?"), terms tick 11
  and the "anywhere" line narrowed (§7), disclaimer 16 (§7B), exception in §6A, data
  fields (§11), open item 9a (§14: price and cleared music sources).
- Built: required question on /creators/start; "Yes" sets `music_replacement` on the
  request, puts "(music replacement)" in the email subject and a flag in admin;
  "Not sure" is noted in the email. Licence line on the /creators landing page.
- ~~Jaydeep: run `20261124100000_creator_requests_big_screen.sql` in the SQL editor
  before this branch goes live.~~ Done 24 Nov 2026 (verified live).

## 24 Nov 2026 — consent ticks

- Brief §7 rewritten: four separate unticked boxes at story submission (terms +
  refund, rights and origin, data processing, 18+) under a 5-line summary; later
  ticks (own voice, publication choice, plan as baseline, deletion before download).
  Jaydeep confirmed the sample stays free (the "₹499 deducted" line was not used).
- Built: `src/lib/creators/terms.ts` (EN/GU/HI texts, TERMS_VERSION 2026-11-24),
  ticks with a language switch on /creators/start (send disabled until all four),
  server re-check, rows in `creator_consents` before any AI call, full terms at
  /creators/terms (#en #gu #hi #refund #licence), consent column in admin.
- ~~Jaydeep: run `20261124200000_creator_consents.sql` in the SQL editor before this
  branch goes live.~~ Done (verified live 24 Nov 2026). Check the Gujarati and
  Hindi wording.

## Open note (24 Nov 2026) — story copy in the studio email

The data-processing tick promises the story "is deleted 7 days after delivery",
but every request emails Jaydeep the full story, and that copy stays in his inbox.
Options: (a) store the story privately in R2 with automatic 7-day deletion and
email only a link, or (b) Jaydeep deletes those emails himself. Jaydeep: "not
right now" — decide before the branch goes live.

Still open before going live: check the
Gujarati/Hindi wording; first live test of the Claude calls (nothing has run yet);
replace the draft style words in vocabulary.ts with the real asset-catalog ids
(asset_usage shows ids like music-apsara, sfx-armour-on; catalog is on the home PC);
merge `creators-space` into main.

## 24 Nov 2026 — batch mode planned for later (brief §6G)

- Brief: §6G batch mode for full-production Claude steps, LATER (Phase 3, after the
  first 50 orders); §6C rule 11 (every production step is a queued job with a mode);
  §5 per-step `batch` flag, all off at launch; 2-hour timeout then real-time rerun;
  worst case about 13 hours for 6 chained steps; batch deletion + logging rule;
  retention added to §2 item 7, §6B certificate, §14 item 4.
- Checked on Anthropic's pages: batch = 50% (combines with caching), results kept
  29 days, not zero-data-retention eligible. (Corrected below: the normal API is
  NOT "nothing by default" for our account.) Open: does
  `DELETE /v1/messages/batches/{id}` remove the stored data?
- New `docs/licences.md` (Anthropic filled in; other providers to record).
- Claude prices go in the settings table, not the brief or code: Jaydeep runs
  `20261124300000_settings_claude_prices.sql` (key `creators.claude_prices`).

## 24 Nov 2026 — Anthropic retention, quoted (correction)

- `docs/licences.md` now quotes Anthropic word for word, with links and the date.
- **Correction:** for our account (standard self-serve API, no zero data retention
  agreement) assume Anthropic keeps inputs and outputs **up to 30 days**: its
  privacy article for API users says so. The docs' "not retained by default" line
  is a general commitment, and that page sends non-ZDR customers to the privacy
  article. Earlier notes saying "nothing by default" were wrong; the brief (§2
  item 7, §6B, §6G) is fixed. Ask Anthropic support for a definite answer.
- Managed Agents: hosted session transcripts are kept until we delete them; session
  logs, container files and what remains after deletion are unknown (Test 6 list).
- Consequence: the data-processing tick says the story "is deleted 7 days after
  delivery". The consent text and privacy policy must say providers may keep data
  longer under their own policies (up to 30 days for Anthropic), with a new
  TERMS_VERSION, before launch.

## 24 Nov 2026 — data tick reworded, privacy policy, provider deletion

- Data-processing tick reworded (EN/GU/HI), TERMS_VERSION `2026-11-24.2`. The
  proposed sentence about providers' 30-day limit and no training was LEFT OUT:
  ElevenLabs has no fixed period (history kept until deleted) and trains by
  default unless "Improve the models for everyone" is off. Anthropic supports both.
- New privacy policy at /creators/privacy (linked beside the ticks and from the
  terms); grievance contact = site_text `footer.email`.
- Brief §6B: ElevenLabs history and order voices deleted through the API at order
  close; Managed Agents session and files deleted at order close (within 7 days);
  every provider deletion logged; new deletion-certificate text.
- docs/licences.md: ElevenLabs, Resend (30 days), Supabase (we're on Free: no
  backups, 1-day logs), R2 (delete is irreversible), Razorpay (no period published).
- Jaydeep, before the first real order: (1) switch OFF "Improve the models for
  everyone" in the client ElevenLabs account; (2) delete studio request emails
  when a request closes (the privacy policy promises it); (3) ask Razorpay's DPO
  for its retention period.
- Done 24 Nov 2026: `creators.claude_prices` setting is live (Opus, Sonnet, Haiku 5.5;
  checked 2026-11-24; batch multiplier 0.5), verified in the database.

## 24 Nov 2026 — વાર્તા વિશ્વ – Story Tube page (/vartavishva)

- Brand page for the YouTube channel @Vartavishva-Storytube at /vartavishva: logo,
  name, tagline, welcome text, newest videos from the channel's public feed (hourly,
  no API key), Ramayana playlist/Spotify, "Get your story made" → jambuch.in/creators,
  follow links. Always dark, with the logo's colours.
- Links and texts are site_text rows `vartavishva.*` (empty = default or hidden):
  ~~Jaydeep runs `20261124400000_site_text_vartavishva.sql`~~ Done 24 Nov 2026 (7 rows,
  verified live). Jaydeep: fill Instagram etc. in Admin → Site text.
- Domain: vartavishva.in (and .com) are free (24 Nov 2026). next.config.ts already
  shows /vartavishva when a visit arrives for vartavishva.in. After buying it: add the
  domain to the Vercel project, set DNS, then add the redirect
  jambuch.in/vartavishva → https://vartavishva.in and set the page's canonical URL.

## 24 Nov 2026 — Phase 2a: automatic audio samples (brief §6H)

- Story and brief now stored in private R2 at submission; the studio email carries
  only a link to /admin/creators/<id>. Resolves the "story copy in the studio email"
  open note for new requests (older emails: delete by hand). Privacy policy updated,
  TERMS_VERSION 2026-11-24.3.
- /admin/creators/<id>: story, answers, screening, sample settings (voice picker from
  the ElevenLabs account, model, daily cap 5, on/off), "Make sample", player, credits,
  "Approve and send". Writer listens at /creators/start (15-minute link + download).
- Pipeline (src/lib/creators/sample.ts): opening passage → Claude sound plan
  (vocabulary only) → ElevenLabs → Freesound CC0 → FFmpeg mix (watermark tag, ducked
  music, cues, -16 LUFS) → private R2. Mix tested locally (27.3 s, -16.1 LUFS).
- Daily job deletes request files when due.
- Jaydeep: run `20261124500000_creator_samples.sql`; then on a request page pick
  the narrator voice and make the first sample. Jyot's request (sent before stories
  were stored) has no stored story: ask him to send it again, or test with a new one.

## 25 Nov 2026 — the guided question flow (docs/CREATORS_QUESTION_FLOW.md), branch `creators-space`

Decisions (Jaydeep, recorded at the end of the spec): sample stays FREE; festival/TV/cinema
stops and waits for Jaydeep; build everything; paths stay `creators/<id>/`; tags from
vocabulary.ts.

Built (not live until merged):
- `src/lib/creators/questions.ts`: every question, EN/GU/HI, the cascade (`showIf`), stops,
  level presets. Wording can be changed there without touching logic.
- `/creators/start` is now one question per screen with a progress bar, a language switch,
  autosave (this browser before sign-in, the server after). Stage 0 has no Claude call; the
  18+ tick moved to sign-in; the old two-step form is gone.
- Story: paste, or upload .docx/.txt/.pdf (mammoth, unpdf; broken Gujarati/Hindi PDFs are
  caught and the writer is asked for Word or text); language detected in code; up to
  120,000 characters, split into ~20,000-character episodes the writer can move.
- Claude steps, each metered per request against `creators.flow.claude_cap_usd` (over the
  cap → waits for Jaydeep): screening (now also checks the declared origin), characters and
  setting (Haiku), look suggestions, follow-up questions (multiple choice + "you decide",
  max 2 rounds × 5, plus the pronunciation list), the creative plan (Opus, up to 3 changes,
  then "Let's discuss"), free sound/avoid words → tags.
- `src/lib/creators/firewall.ts`: the prompt firewall (clean, quote, flag instruction-like text).
- `src/lib/creators/pricing.ts`: the pricing engine (brief §5), settings `creators.pricing`;
  stage-0 price range, per-level prices, fixed quote per episode; prices end in 99, ₹999 minimum.
- Plan approval = `plan_baseline` consent → `submitted` → the existing free audio sample.
- Admin: list shows why a request waits, quote, Claude cost; request page shows choices, the
  writer's words, characters, Saathi's questions, pronunciation, episodes, pictures, plan,
  quote breakdown; "Let the writer continue"; "50% advance received" builds the order pack
  (`creators/<id>/order_pack.json`) until Razorpay exists; JSON editors for pricing and flow.
- Daily job: reminder on day 3, abandoned drafts withdrawn and deleted on day 14; purge now
  deletes everything under `creators/<id>/` (new `listPrivate` in r2.ts).

Before it can go live (Jaydeep):
1. Run `20261125000000_creator_flow.sql` in the SQL editor (states, `answers` etc., the
   `creators.pricing` and `creators.flow` settings). Then Claude verifies and merges.
2. Check the Gujarati and Hindi wording in questions.ts and steps.tsx.
3. Set the pricing assumptions in /admin/creators: ₹ per $ (85), review hours per level,
   render ₹/minute, motion clip credits, add-on prices, Hindi/English characters per minute.
4. Voice notes are built but OFF (`creators.flow.voice_notes`): each note costs ElevenLabs
   credits. Switch on only when you agree to the cost.

Razorpay (added the same day; LIVE keys RAZORPAY_KEY_ID / _KEY_SECRET / _WEBHOOK_SECRET are
in Vercel, Production): after the free sample is sent, the writer sees "Approve the sample and
pay the 50% advance" on /creators/start → Razorpay checkout → signature checked → Razorpay
asked that the full amount was paid → order pack built, request `ordered`, emails to writer and
studio. Webhook /api/razorpay/webhook (order.paid, payment.captured, payment.failed) does the
same if the page was closed; repeats are harmless. Table `creator_payments` (in the same
migration). **Switched OFF** (`creators.flow.payments_enabled` false) until brief §2 is done:
Vercel Pro, GST answer from the CA, Razorpay KYC as an individual seller, one full test order.
"50% advance received" in admin stays for payments outside Razorpay.

Not built (needs a decision or something outside the code): the final 50% payment (needs the
production preview and clean download, Phase 2+); GST invoices (GST_ENABLED); the 15-second example clips (slot: `creators.flow.examples`); own-voice
recording upload (the add-on is asked; the recording is requested after the sample); test
pictures with the sample (the sample is audio only, Phase 2a).

## For tomorrow (office PC), 25 Nov 2026

1. DONE 25 Nov: `20261124500000_creator_samples.sql` run by user, verified live (9
   columns, index, `creators.sample` setting); `creators-space` merged into main
   (9d3d9ee), deployed Ready.
2. DONE: site_text vartavishva rows live (7).
3. DONE 25 Nov: Cloudflare records added (first as Proxied → 525 error; switched to
   DNS only). Vercel certificate issued; jambuch.in/vartavishva → vartavishva.in
   redirect (308) turned on in next.config.ts. Records must stay DNS only (grey cloud).
4. First automatic sample: open a submitted request in /admin/creators, pick the
   narrator voice in "Sample settings", press "Make sample", listen. Jyot's request
   has no stored story (sent earlier): ask him to send again, or test with your own.
5. New spec filed: `docs/CREATORS_QUESTION_FLOW.md`. Its section 14 lists six
   open points to decide before building it (first: ₹499 vs free sample).

## 25 Nov 2026 — pricing uses the day's USD→INR rate (no fixed ₹85)

Jaydeep: a fixed rupee rate is wrong practice. Now:
- `src/lib/fx.ts`: the daily job fetches USD→INR (Frankfurter / ECB reference rate, then
  open.er-api.com) into settings `fx.usd_inr` {rate, date, source}. A missing, absurd (outside
  ₹50–200) or >8% jump is refused: yesterday's rate stays and the admin gets an email.
  First use fetches it if none is stored. 25 Nov rate: ₹92.92 (was assumed ₹85).
- Pricing keeps dollar costs in dollars: `credit_usd_per_1000` (ElevenLabs Pro $99/600k =
  0.165), `render_usd_per_minute`, `other_flat_usd`, Claude prices; converted with the day's
  rate × (1 + `fx_markup`, default 0.0413 = card 3.5% + 18% GST on it). Only Jaydeep's own
  prices (hourly, minimum, add-ons) are in rupees. Retired keys (`inr_per_usd`,
  `credit_inr_per_1000`, `render_inr_per_minute`, `other_flat_inr`) are ignored and dropped on save.
- Each quote stores the rate it used (shown in admin). Example 12-min story: Standard
  ₹2,799 → ₹2,999 at today's rate.
- Jaydeep to set: `fx_markup` to his card's real forex charge.

## 25 Nov 2026 — fixed running costs in every price

- Settings `fixed_costs` (name, amount, USD/INR, month/year, share) and
  `expected_orders_per_month`; their monthly total (dollars at the day's rate + card markup)
  ÷ expected orders is added to each price as a cost (not doubled).
- Jaydeep's figures: Vercel Pro $20/month (share 1), Claude Pro $20/month (share 0.5,
  shared with his other projects), 5 orders a month → ₹2,903/month, ₹581 per order.
  ElevenLabs is prepaid for 12 months and already priced per credit; Claude API tokens are
  priced per order: neither is listed (would count twice).
- Each quote records the gateway fee and "left for you" (review time + margin, before GST
  and income tax). 12-min story: Basic ₹1,699 (left ₹814), Standard ₹3,599 (left ₹2,264),
  Premium ₹6,899 (left ₹5,131).


## 25 Nov 2026 — paid ₹499 sample, automatic sample + check, fix-it flow (branch, NOT live)

Jaydeep changed the sample to paid (₹499) and asked for step 1 of the hands-off pipeline.
- Flow: plan approved → state `sample_due` → ₹499 (Razorpay, or admin "received outside
  Razorpay") → `submitted` → /api/creators/sample-job (FFmpeg shipped with it) makes the
  sample → automatic check (20–100 s (was 90; owner, 3 Dec 2026), −19…−13 LUFS, ≥60% of the passage's words heard back by
  ElevenLabs speech-to-text) → sent. A failed check is made once more; a second failure, no
  voice chosen or samples off waits for Jaydeep (the writer is told it takes a little
  longer). The daily cap defers to the daily job, which also restarts paid samples not made.
- Quote: `sample` (₹499, setting `sample_fee_inr`) counted toward the advance:
  sample + advance + final = price. Every "free sample" text replaced (landing, terms,
  summary ticks EN/GU/HI, home band, vartavishva, flow, emails); TERMS_VERSION 2026-11-25.1.
- Fix-it flow: fixable screening categories (lyrics, copied text, real-person harm, hate,
  mockery, violence/self-harm/dangerous detail, propaganda, misleading claims) get Opus
  suggestions that remove the problem (no disguises, no limits stated), the story editable on
  the page, and up to 3 re-checks; then the polite fresh-idea page. Sexual content, harm to
  children or 3 failed re-checks → that page at once. Unsure with no category → Jaydeep.
  The writer gets an email the first time.
- Review rule in settings (`creators.flow.review`); each order pack records
  `review: jaydeep | audit | auto`.
- Launch list (brief §2) gains: lawyer-checked terms (required), the move to vartavishva.in
  and Razorpay verifying that site.

Before merge (Jaydeep): run `20261125200000_creator_sample_fee.sql` (state `sample_due`,
payment kind `sample`, columns `sample_qc`, `rechecks`). Check the new Gujarati/Hindi lines.

## 25 Nov 2026 — shared sound library (site side built; waits for the home PC's export)

Jaydeep: one shared library = the engine's asset cards (private engine repo, home PC owns
it; this PC reads its clone at D:\jambuch-audio-pilot read-only and never commits there; the
card docs are never copied into this public repo).

**Handover the site expects (home PC, step 1):** in the private R2 bucket,
`media/assets/catalog.json` = `{ "exported_at": "...", "cards": [ ...cards ] }` holding ONLY
music and sfx cards with status `client-ready` and client_use `yes` or `yes-online`, same
fields as the card files (id, kind, file, source, licence, client_use, attribution, status,
mood_tags, instruments, energy, type, setting, use, length_s, prompt), with each audio file at
`card.file` (media/assets/<kind>/<id>.mp3) in the same bucket. The site re-checks the
licence rules on its side (NonCommercial never; CC BY only with an attribution line).

Built (`src/lib/creators/library.ts`, used by the sample):
- Picks music by the site's style words → card instruments and mood_tags; effects by words in
  the card id, type, setting and prompt. Order: match, not used by the last 20 orders, score
  (`asset_scores`), then a seed per request. Every placed sound is logged in `asset_usage`
  (source `order`, role `sample-bed` / `sample-cue`).
- Freesound only when the library has nothing for a word: CC0 first, CC BY with an automatic
  credit line (shown to the writer under the sample and in admin), NonCommercial or
  Sampling+ never.
- The spoken "Creator's Space sample" tag is made once per voice, model and language
  (`creators-shared/sample-tags/...` in private R2) and reused.
- Admin shows the library size and the style words with no client-safe sound.

Coverage check against the cards on engine-split (4ade09a): today 0 client-safe (the 22
Freesound CC0 cards are still `trial`); once the ElevenLabs cards are `yes-online`, 129 sounds
cover every music word and mood and every effect word except **door, market, train** → step 2
is 2 CC0 Freesound sounds each for those three (6 for Jaydeep's approval), after the export.

## 25 Nov 2026 — refunds, disputes, payment checks, timeouts that cost nothing (branch)

Jaydeep's decisions: undelivered ₹499 sample → automatic full refund after 3 days; late full
orders → case by case; sample missing the approved plan → one free remake; build all four.
- **One-click refund** (admin request page, beside each paid payment): amount (full by
  default, never more than is left), reason, confirm tick; Razorpay Refunds API; one refund in
  flight per payment (unique index); writer emailed; table `creator_refunds`.
- **Payment checks** (daily job, `payment-checks.ts`): orders Razorpay says are paid but we
  never recorded are completed; extra captured payments on one order, or the same thing paid
  through a second order, are refunded automatically (`auto:duplicate-*`); a ₹499 paid >3 days
  ago with no delivered sample is refunded and the request closed (`auto:sample-not-delivered-3d`).
- **Disputes:** `payment.dispute.*` webhook events → `creator_disputes`, studio emailed with a
  link to `/admin/creators/<id>/evidence` (consents with exact text, terms version and time;
  origin; approved plan and time; quote; payments and refunds; sample made / sent / first
  opened). Print to PDF for Razorpay.
- **Free remake** button (once; `sample_remakes`): a fresh sound plan and a fresh voice.
- **Timeouts cost nothing twice:** the sound plan, the narration and the speech-to-text result
  are stored under `creators/<id>/work/` the moment they arrive (deleted with the request);
  retries reuse them. A voice our side timed out on is fetched from ElevenLabs' history instead
  of being paid again. Free steps (music, effects) run before the paid voice. A retry after a
  failed check happens only for a words-heard failure (with a new recording); at most 3 paid
  voices per request, then Jaydeep decides.
- Terms 2026-11-25.3: automatic sample refund after 3 days, one free remake, duplicates refunded.

Before merge (Jaydeep): run `20261125300000_creator_refunds_disputes.sql`; in Razorpay →
Webhooks add the events `refund.processed`, `refund.failed` and the `payment.dispute.*` events
(created, won, lost, closed, under_review, action_required).

## 25 Nov 2026 — sample opening, title/author, pauses from the engine's rules

Bug (Jaydeep): the title was read as part of the story with no pause.
- Question flow: required **Title** and **Author name** beside the story (kept in the private
  draft; author prefilled from the writer's name). A first line that matches the title
  (letters and digits only) is left out of the narration. Admin can set both for older requests.
- Sample script (`src/lib/creators/script.ts`): opening "વાર્તા: <title>. લેખક: <author>."
  (Hindi "कहानी: … लेखक: …", English "Story: … Written by …"), then the story's opening split
  into segments (paragraphs; narration ↔ dialogue changes; scene breaks = *** or blank lines,
  depending on the text's own layout). Each segment voiced separately with previous/next text
  for intonation, cached per segment (retries free).
- Pauses are real silences added when joining (FFmpeg), never left to the voice; the music bed
  swells softly (0.22 → 0.5) in the silence after the opening; the end pause comes before the
  closing tag; loudness from the rules.
- **Rules come from the engine, not this site** (`src/lib/creators/rules.ts`): read from
  private R2 `media/rules/narration.json` (to be exported by the home PC from docs/narration.md
  and sound-guide.md):
  `{ "source": "...", "pauses": { "join": 0.3, "paragraph": [0.6, 0.8], "scene_break": [...],
  "dialogue_change": [...], "title": ..., "author": ..., "title_swell": ..., "end": ... },
  "loudness": { "video_lufs": -16 } }`. Until it exists, stand-ins are used and admin marks them.
- **Missing from the engine's narration.md on 25 Nov** (home PC to add): title (stand-in 1.5 s),
  author (1.0 s), opening music swell (2.0 s), scene break (1.5–2 s), dialogue speaker change
  (0.3–0.5 s), end before the closing card (2.0 s). Present: join 0.3 s (narration.md),
  paragraph 0.6–0.8 s (sound-guide.md "action runs tight"; quiet scenes 1.2–2 s).
- Later, camera and colour rules for videos come from the engine the same way.

### 26 Nov 2026: the sample follows the engine's sound guide §0 ("Sounds are the Souls of the Story")
- **Voice clear of the background:** the mix also writes two measuring stems (voice and
  music+effects, both masked to the moments the narration speaks; pauses may rise) and measures
  them with volumedetect. Under the `voice_clear` level (stand-in 10 dB) the background comes down
  by the shortfall + 1 dB and it is mixed once more (free); still short → the automatic check
  fails ("voice only N dB above the music and sounds"). Admin shows the value, the lowering and the
  effect counts.
- **Fades and levels on every effect:** each effect's gain comes from its own measured mean
  (target `cue_present`, stand-in −32 dB); soft sounds in 0.6 s / out 1.2 s, sharp ones (door)
  in 0.05 s / out 0.3 s. An effect after a line ends 0.25 s before the next line starts, and the
  pause after that line is at least `cue_hold` (stand-in 1.5 s), so the words wait for it.
- **Similes under the words:** the sound plan (Claude) marks a cue `place: "under"` with the
  likened sound's `word` when a sentence likens a voice or sound to a sound (any language; no
  word list is copied from the engine). The sound rises from that word (in 0.5 s), plays under the
  rest of the line at `simile_under` (stand-in −33 dB), not ducked, and fades out over 2 s after
  the line. No word found in the sentence → the cue plays after the line instead.
- **For the home PC's `media/rules/narration.json`:** also `"pauses": { "cue_hold": ... }` and
  `"levels": { "cue_present": -32, "simile_under": -33, "voice_clear": 10 }`.

### 26 Nov 2026: Varta Vishva Directors, the team voice, roles and the legal entity
- **Voice:** Creator's Space pages, emails, terms and privacy say "we / our / us"; no person's
  name. Writer emails come from "Varta Vishva <creators@jambuch.in>", signed "The Varta Vishva
  team", replies to STUDIO_EMAIL (falls back to ADMIN_EMAIL). The owner's personal pages
  (home, translations, library, podcast, Courtyard) are unchanged.
- **Two choices:** Studio-made (`self_serve`) and Varta Vishva Directors (`directed`, replaces
  Assisted; Premium always directed; old "assisted" answers migrated). ₹999 directed sample;
  director's hours 2.5 h audio / 4 h video / 5 h Premium video; retakes 1.5× voice, 1.3×
  paintings; delivery 7 / 14 / 28 days. Example (12-min Gujarati story, ₹92.24/$): Basic
  audio ₹1,499 → ₹3,599 directed; Standard video ₹3,299 → ₹5,999; Premium ₹7,799.
- **Capacity:** per director 1 a week in the first month, then 2; opens 4 Jan 2027
  (`creators.flow.directed`). A directed plan can't be approved until there's room.
- **Roles:** `creator_team` (admin, director, reviewer; on-duty reviewer; confidentiality date;
  hourly rate; directing since). Alerts: needs_human → on-duty reviewer; payments, refunds,
  disputes, FX → admin; a paid directed order → its director (auto-assigned, fewest open
  orders). No team rows → ADMIN_EMAIL for every role. Admin: /admin/creators/team.
- **Directed orders:** no automatic sample; the director exports the sample to
  `creators/<id>/directed/`, the request page offers "Use as the sample", then the usual
  "Approve and send". Hours logged per order. Credit line in the order pack.
- **Story access log:** `creator_story_access` (request page opens, directed sample use).
- **Legal entity:** settings `creators.legal` (entity, GSTIN, address, contact) on terms and
  privacy; TERMS_VERSION 2026-11-26.1.
- **Migration:** `20261126000000_creator_team_directors.sql` (run before deploying main).
- **Home PC (engine repo):** `client-import` / `client-export` / `client-purge`, spec in brief
  §6J. Team sign-ins (a `/studio` area, assigned orders only) before the first person joins.

### 26 Nov 2026: team and security plans saved (docs/team/)
- `ENGINE_ACCESS_PLAN.md`: how future directors use the engine without its secrets (engine
  split into `vv-engine`, Studio API key broker, `/studio` sign-in, one order's files at a time,
  build order and open decisions).
- `REPO_SECURITY.md`: secret scan, making the site repo private (recommended; decision pending),
  GitHub organisation, two-factor login, push protection, protected `main`, keys, machines.
- `JOINING_AND_LEAVING.md`: checklists for joining, leaving and the monthly review.
- Plans only; nothing built. No team member yet.
