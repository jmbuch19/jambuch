# Office PC → home PC, 4 Dec 2026: client files are deleted everywhere, by themselves

## Jaydeep's rule (4 Dec 2026)

"No manual delete is required from anywhere." When the website tells a writer their files are deleted, that must be
true on every disk and in every bucket that held them, with no person remembering to do it.

## The website side (built and live)

- Every order's files sit in the private bucket under `creators/<order-id>/` (story, sample, preview, final).
- The daily job (08:30 IST) deletes that whole folder for good when its time is up, then records `files_purged_at`
  on the request. When the time is up:
  - a sample: 7 days after it is sent;
  - a preview not paid for: 14 days;
  - the final files: 7 days after delivery;
  - a withdrawn, refused or closed request: the next morning.
- If a day's run fails, the order stays marked as not deleted, so the next run picks it up.

## New: a deletion list for the engine (live with this note)

`GET https://jambuch.in/api/engine/deletions` with the header `Authorization: Bearer <ENGINE_FEED_TOKEN>`. Optional
`?days=N` (default 60, max 365). It returns order ids and deletion times only, never names or text:

```json
{ "since": "2026-10-05T…Z", "deleted": [{ "id": "<order-id>", "deleted_at": "2026-12-04T03:00:…Z" }] }
```

This token opens that list and nothing else. The engine never needs the database key for this.

**Jaydeep does, once:**
1. Make a long random token (40+ characters, from the password manager's generator) and save it there.
2. Add it in Vercel as `ENGINE_FEED_TOKEN` (Production), then redeploy.
3. At home, put the same value in the engine's own `.env` under the same name.

Until all three steps are done, the list answers "Unauthorized".

## What we need from you

1. **Each client order folder records its website order id**, written at intake (for example `order.json` with
   `{ "order_id": "…" }`). Add it now for the two open client orders. Jaydeep can read their ids on the admin page.
2. **A daily sweep script** (for example `scripts/client-sweep.mjs`) that:
   - reads the deletion list;
   - for each id that matches a client folder: deletes the working folder (inputs, renders, temporary files, and any
     image-cache entries and probe outputs made for that order), and deletes that order's prefix in the engine backup
     bucket;
   - deletes the order's copies at the providers it used, where their API allows (for example generated-audio history
     and Xora outputs), so the deletion record stays true;
   - writes one line per order to a local log: order id, date, files and bytes removed, providers cleared. No client
     names in the log.
3. **Safety, in the script itself:**
   - It deletes only folders whose recorded id is in the list. A client folder with no id is reported, never deleted.
   - It never touches our own projects (Ramayana, Three Men, Open projects, the library).
   - If the list can't be read, it deletes nothing and tries again the next day.
   - First a dry run that only reports; after Jaydeep's OK it runs for real.
4. **Run it by itself:** a scheduled task every day at about 09:00 IST (after the website's 08:30 job), and at start-up
   so that a day the PC was off is caught up. The cloud worker runs the same script later.
5. **Rendering for clients:** a Xora job writes its result straight to our bucket or is downloaded and deleted from Xora
   at once, and its input links expire within minutes. Client work goes through Xora only after the website's privacy
   page lists it (the office PC adds it when Xora is chosen).
6. **Test:** the tester's withdrawn request was deleted on 4 Dec, so it is in the list. The dry run should report it as
   "no local folder". Then test once on a dummy client folder that you give a real deleted id.

## Send back

The script's name, the dry run's report, and a note when the scheduled task is on. Add a parity row if it changes what
the website promises.
