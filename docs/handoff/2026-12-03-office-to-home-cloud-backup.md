# Office PC → home PC, 3 Dec 2026: back up the engine to the cloud, then make it run without the home PC

## Why

The website already runs without either PC: payments, samples, emails, reminders and downloads all work if both
machines are off. **Full production does not.** The engine's working files live on the home PC's disk. If that PC is
off, orders wait, and their deadline clocks keep running. If its disk fails, anything that exists only there is gone.

Jaydeep decided on 3 Dec 2026 that we move towards production that does not need any particular PC. The first step is
to make sure nothing exists only on the home PC.

## Priority

Start the inventory (step 1) this week. It is small and does not block the Open-projects presets due after 19 Dec.
Steps 2–3 follow when the inventory is done. Step 4 can wait until after the presets.

## What we need from you

### 1. The inventory: what exists only on this PC

A list (a short table is fine) of everything the engine needs to make an order from start to finish that is **not**
in the engine's online repository. For each item, give: what it is, where it lives, its size, how often it changes,
and whether it could be made again if it were lost. At least:

- audio assets: music, sound effects, ambiences, and their licence records;
- voice cards and anything else under `assets/` that is not committed;
- pictures, style references, fonts;
- pronunciation lists and any per-story working folders still needed (open orders, the Open-projects presets);
- local settings and config files the engine reads;
- the software it relies on: Python version and packages, ffmpeg version, any models downloaded to disk, GPU drivers
  if rendering uses the GPU;
- **the names** of the keys and secrets it needs (ElevenLabs, R2 and so on). **Never the values.** Not in the list,
  not in the backup, not in git.

Also note anything that was set up by hand once and is written down nowhere.

### 2. Put it somewhere safe

- **Code, settings, cards, pronunciation lists** (text, small): commit and push to the engine repository. If something
  must stay private even there, say so, and we will decide together.
- **Large files** (audio, pictures, models): a **private** cloud bucket kept only for engine backups, separate from
  the website's buckets. Jaydeep creates the bucket and its key. Tell him the total size first, so he can see the cost
  before anything is uploaded (his rule: ask before any spend).
- Cast and narrator voices that are not cleared for clients (`client_use: no`) may be backed up, but stay private.
  Nothing from the backup is ever copied into the website's public repository.
- A simple way to keep the backup current: a script or a checklist step after each day's work, not a one-off copy.

### 3. Prove the backup works

On a clean folder (ideally a different machine, or at least a fresh clone), restore from the repository plus the
bucket only, **without** copying anything from the working folder, and make one known story end to end. Compare it
with the original. Anything missing is a gap in step 1 or 2.

### 4. Get it ready to run in the cloud (after the presets)

Package production so that it runs with **one command and no screen**: "make story X from these inputs", with every
input coming from the repository, the bucket and the keys in the environment. Then send us:

- that command and what it expects;
- what a render needs: CPU or GPU, memory, disk space, and the time for the 12-minute 1080p test (5 min 40 s on the
  home PC);
- anything that will only work on Windows or only on this PC.

With that we can run a trial render on a cloud machine and measure its time and cost. If the trial works, production
moves to the cloud and the home PC becomes the studio for listening and design, no longer needed for orders.

## Send back

The inventory (step 1), the total size of the large files, and a note when steps 2 and 3 are done. Write them up as a
handoff to the office PC, as usual.
