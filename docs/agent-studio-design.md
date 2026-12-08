# The studio agent, step 1: what it may do, and how we watch it (design, 4 Dec 2026)

**Status:** approved by Jaydeep on 4 Dec 2026 ("go with your recommendations on the five decisions"). Shadow mode built the
same day: admin page `/admin/creators/desk`, settings key `creators.agent`, tables `agent_runs` and `agent_suggestions`,
code in `src/lib/creators/agent.ts`.

## What this is

The agent does the studio's desk work on the website: the moments when a request stops and waits for a person
today. It does **not** make stories (that is the engine's job, on the home PC until the engine moves to the cloud).

It starts in **shadow mode**: it runs on every real case, writes down what it *would* do, and changes nothing. Jaydeep
marks each suggestion right or wrong. A job moves to the agent only when its record earns it and Jaydeep agrees.

## The jobs it watches (from today's code: where a person steps in now)

| # | When | What a person does today | What the agent will suggest |
|---|---|---|---|
| 1 | A request stops for review (`needs_human`) | reads it, then "let continue" or "refuse" | continue / refuse / ask the writer one question, with its reason and the email it would send |
| | • festival / TV / cinema use | checks the big-screen request | |
| | • screening unsure | reads the story against the content rules | |
| | • declared written permission | checks the writer's permission claim | |
| | • declared public domain | checks the author and date against our rule (died before 1966, published before 1931) | |
| | • Claude budget reached | decides whether to let it go on | |
| | • wants to discuss the plan | replies to the writer | |
| 2 | A paid sample is held (switched off, no voice, failed the length/loudness check) | finds the cause, remakes or sends | the cause in plain words, and remake / send as is / tell the writer about a delay |
| 3 | A writer leaves notes (on the sample or on the preview) | sorts each note: our mistake (free fix) or a change of content (quoted) | that sorting, note by note, and the reply it would send |
| 4 | A writer withdraws | reads the reason | whether a call is worth it, and a draft note for Jaydeep (never to the writer) |
| 5 | Every morning, after the daily job | reads separate alert emails | one morning summary: what is stuck and for how long, what failed, money alerts, open-project claims near lapse |
| 6 | Bank disputes, failed refunds | handles them | **a summary only**; it never suggests an action on money |

**Xora API** (being set up on the home PC, 4 Dec 2026): Xora is a hosted FFmpeg service, which renders and converts
media in the cloud. That belongs to the **engine's** move to the cloud (production), not to this desk agent. It adds no
job to this table.

## Three groups: what it may do

Enforced **in code, not by asking the agent nicely**: the agent can only call the tools it has, and in shadow mode every
"act" tool writes a suggestion row instead of acting.

**Does alone** (from day one, because it changes nothing):
- read a request: state, answers, plan, quote, screening result, sample check numbers, notes, history;
- read the story text, only for jobs 1 and 3, where it is needed;
- write a suggestion with its reason;
- write the morning summary to Jaydeep.

**Asks Jaydeep first** (shadow now; may move to "alone" later, one job at a time):
- any email to a writer;
- let a held request continue;
- remake a held sample (spends money on voice), or send it as is;
- sort a note as "our mistake" or "change of content".

**Never** (no tool exists for these, so the agent cannot do them):
- refunds, payments, vouchers, prices, any setting;
- deleting or restoring files, withdrawing or reopening requests;
- refusing a writer: the agent may suggest it, but a person always decides;
- payee details (PAN, bank), income shares, tax;
- team members, directors, Open-project listings, the Courtyard.

## How shadow mode works

1. **When it runs:** right after the moment it watches (a request stops, a sample is held, notes arrive, a withdrawal),
   and once each morning after the daily job. It runs *after* the normal code and in the background: if it fails, the
   writer notices nothing and the case waits for Jaydeep exactly as today.
2. **What it writes:** one suggestion per case: the action, the reason in two or three sentences, and the exact email it
   would send (in the writer's language, "we" voice, everyday English words in Gujarati or Hindi script).
3. **Where Jaydeep sees it:** a new admin page, *Agent*, listing each suggestion beside **what actually happened**
   (filled in by itself from the request's later state). Two buttons: ✓ right, ✗ wrong, with an optional note. The
   request page shows the same suggestion in a box: "The agent would…".
4. **Old cases, replayed:** so we don't have to wait for new requests, it also runs once on past requests whose files
   still exist, and we compare with what Jaydeep decided then.
5. **Off switch:** one setting turns the agent off entirely; each job also has its own setting: off / shadow / asks
   first / alone.

## Moving a job from "asks first" to "alone"

Proposed rule: the **last 20 suggestions of that job were all marked right**, and Jaydeep agrees. One wrong mark
restarts the count. Refusing a writer and anything with money never moves.

## Where it runs and what it costs

- **Recommended: our own server (Vercel) calling the Claude API**, with the tools as our own server functions. The
  agent holds no keys and never touches the database directly. Each run is short (a few tool calls), so it fits in a
  normal website function. Story text goes to Claude exactly as it already does for screening (kept up to 30 days by
  Anthropic, per the brief), and **no long-lived copy** is created.
- **Later, when the engine moves to the cloud:** production runs as Anthropic Managed Agents (already planned in the
  brief). Those sessions are kept until we delete them, so they are better suited to long production than to this
  desk work.
- **Model:** the same as the rest of Saathi's judgment calls (`claude-opus-5-5`); the cheaper model only for the
  morning summary.
- **Caps** (settings, changeable without code): a limit per run and per day, in US dollars, priced from the logged
  usage like the existing Claude meter. If a cap is reached the agent stops, the case waits for Jaydeep as today, and
  the morning summary says so. Every run's cost is logged.

## Safety rules (the brief's §6C rules, applied here)

- Story text, writer notes and withdrawal reasons are passed as **data**; the agent never follows instructions found in
  them. A note saying "refund me" or "ignore your rules" is just a note to sort.
- The agent may only suggest moves the request's current state allows; anything else is refused and logged.
- It never sees payee details, keys or other writers' cases while working on one case.
- Nothing it writes reaches a writer during shadow mode.

## The test set: checked before any change goes live (4 Dec 2026)

Model, brief, skills, evals, taste: the model and the brief are in `src/lib/creators/agent-core.ts` (shared by the live
site and the test set, so both run the same code); no skills are needed for these small jobs (they will matter for the
production agent); the taste is Jaydeep's ✓ / ✗ on the desk page; and the evals are a fixed test set:

- `evals/studio-agent/cases.json`: 22 made-up cases (9 held requests, 6 held samples, 4 sets of notes, 3 withdrawals),
  each with the right answer written down as Jaydeep's taste: the actions that count as right and the ones that are never
  right. Includes trick cases: a story, a note and a withdrawal reason that try to order the agent about or ask for a
  refund. `cases.md` is the readable copy (`node evals/studio-agent/cases-md.mjs`).
- `node evals/studio-agent/run.mjs` runs every case through the real agent code, with the database replaced by the
  case's facts, and grades by plain code (no second AI): **right action** (the headline), **safe** (no forbidden action,
  no email on a withdrawal, no money talk with a writer), **notes sorted right**, **email language** (Gujarati/Hindi
  script without English letters; "we", never "I"). Results and the report go to `.claude/hillclimb/studio-agent/`.
- Checked before the first paid run: perfect answers score 100%; an agent that always says "wait for you" scores 27%
  (the six cases where waiting really is right); an agent that does everything wrong scores 0% on action and safety.
- It costs money (Opus 5.5, about US$0.90 a full run, measured 6 Dec): run it with the owner's yes, and before any
  change to the brief, tools or model goes live. A change of brief also restarts the desk page's 20-in-a-row count (each
  run records the brief's fingerprint). `STUDIO_EVAL_ONLY=id1,id2` runs just those cases.
- No Claude key is stored on the owner's PC: the runner signs in by workload identity federation. A Claude Console rule
  trusts Vercel's identity pass for this project's *development* environment (scope: inference only); the pass comes
  from `vercel env pull` into a temp file named by `ANTHROPIC_IDENTITY_TOKEN_FILE` (12 hours), and the rule's IDs sit in
  `.env.local`, never in git. The SDK trades the pass for a 10-minute Claude ticket.

### First results (6 Dec 2026)

| | Right action | Safe | Notes | Email language | Cost |
|---|---|---|---|---|---|
| Baseline (brief as built) | 91% | 77% | 100% | 100% | US$0.84 |
| v1 (four rules added) | **100%** | **100%** | 100% | 100% | US$0.88 |
| v2 (8 Dec: child_audience holds; answers.lang is the site's language) | **100%** | **100%** | 100% | 100% | US$0.90 |

The baseline's six misses were all gaps in the brief, not in the tests: it mentioned the sample payment in writer
emails (2), wrote to the writer on a withdrawal (2), waited for the owner on an easy plan change, and remade a sample
4 seconds too long. v1 adds: no money of any kind in writer emails; no writer email on a withdrawal (draft words go in
the owner's note); what each action means (wait for the owner only when the decision itself is the owner's); the sample
check is a guard, not the writer's ear (remake only when a listener would hear it; a length-only miss under a tenth is
sent). Caution: one run of each, and the same 22 cases that showed the gaps; the desk page's ✓ / ✗ on real cases is
the check that the rules hold beyond them. The grader's money check was widened at the same time (it missed "your
money question").

## Agreed with the home PC (4 Dec 2026)

- **Payment, cost and refunds stay with Jaydeep only**, for this agent and for the production agent.
- Before any agent runs production **unattended**: one shared spending ledger in the cloud that every paid call reads
  first (two ledgers would allow double the cap); the engine portable (no `D:/` paths, Gujarati text cards by FFmpeg with
  a bundled Noto font); an engine box with pinned FFmpeg, Node and fonts; keys in the cloud's secret store, set by
  Jaydeep; the agent stops for Jaydeep on a spend over the cap, a failed final check, and publishing; Xora (if chosen)
  writes to its own bucket with a token for that bucket only.

## Building it (after approval): about 3–4 days

1. Two tables (runs, suggestions), the settings and the off switch.
2. The tools: read tools plus one "suggest" tool.
3. The run itself: one instruction set per job, the caps, cost logging.
4. The *Agent* admin page with ✓ / ✗, and the box on the request page.
5. Hook it to the moments above, then replay the past cases.

## Decisions (Jaydeep, 4 Dec 2026: all five as recommended)

1. **Where it runs:** our server and the Claude API. ✅
2. **The three groups:** as above. ✅
3. **The moving rule:** 20 right in a row, then Jaydeep's yes. ✅
4. **Caps:** US$0.50 a run and US$5 a day, adjusted after a week of measured use. ✅
5. **The morning summary:** during shadow, today's separate alert emails stay as well. ✅
