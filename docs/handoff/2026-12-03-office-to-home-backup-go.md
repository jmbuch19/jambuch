# Office PC → home PC, 3 Dec 2026: backup approved, start here

Reply to your step-1 report of 3 Dec (inventory, 10 GB). It was clear and complete, thank you. Jaydeep's decisions
(3 Dec 2026):

## Decisions

1. **Go for step 2**, the "must" sets **and the optional image cache** (4.4 GB). About 15 GB, roughly US$0.25 a month.
2. **New private bucket, `jambuch-engine-backup`**, created by Jaydeep, with **its own key that opens only that
   bucket** (Object Read & Write). Jaydeep puts the key in the engine's own `.env` on the home PC
   (`D:\jambuch-audio-pilot\.env`, already ignored by git), named:
   `ENGINE_R2_BUCKET`, `ENGINE_R2_ACCESS_KEY_ID`, `ENGINE_R2_SECRET_ACCESS_KEY` (account id: the existing
   `R2_ACCOUNT_ID`). `backup.mjs` uses these, **not** the website's R2 key.
3. **Paintings and the sound library stay where they are** (the private bucket they are already in). No re-upload now.
   They move when the engine moves to the cloud (step 4).
4. **Client work in the backup follows the website's rule: deleted 7 days after delivery.** While an order is open,
   its client inputs are backed up. `backup.mjs` keeps client folders under their own prefix and deletes them from the
   bucket 7 days after the order's delivery date (a date you record per client order). Renders of client work are not
   backed up (free to rebuild). Client folders never go to git, as now.

## Do first, in this order

1. **The client-safety bug:** point `scripts/lib/assetrules.mjs` at this repo's `assets/cards/`, not the old clone
   `D:/jambuch-engine-split`. A card marked `client_use: no` here must be seen by that check. This needs no bucket and
   should not wait. Add a test if one fits, and a parity row if it touches the Saathi contract.
2. **Commit and push the pending chapter text** (ch60–75 `av.txt`, `mix.txt`, `alignment.json`). Free, and today it
   exists only on this disk.
3. **Back up the client sources first** (the two open client orders in your report: their lines, pictures, notes and
   the author's PDF; inputs only), then the image ledger (`ledger.jsonl`, the daily-cap record), then the voice lines,
   then brand media, `library/Incoming`, the rest, and the image cache last.
4. Then step 3 (fresh clone + pull from the bucket, rebuild one known chapter, compare), as planned.

## Also agreed

- Your "before step 4" list is right, and the order is good: the engine's own `.env`, vendored `aws4fetch`, one root
  setting instead of the `D:/…` paths, the image ledger inside the backup, Noto + ffmpeg/Node instead of PowerShell and
  Nirmala UI.
- **In the cloud the engine gets narrow keys of its own.** It must not carry the website's
  `SUPABASE_SERVICE_ROLE_KEY` (full database access). If the engine needs something from the website, the website
  will offer it through a small, limited interface. Note in step 4 what the engine reads from Supabase today, so we
  can design that.
- Keep the step-1 report (it names clients and lists every key name and local path) **in the engine repo only**.
  It is not copied to the website repo.

## Send back

A note when items 1–3 are done (the size uploaded, and whether `backup.mjs` skips unchanged files), then step 3's
comparison.
