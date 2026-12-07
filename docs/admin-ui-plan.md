# Admin redesign plan: one home per book (planned 6 Dec 2026, all built by 7 Dec)

Jaydeep, 6 Dec 2026: "Currently 'Chapter' tab works as a big list and not project wise. Check in details. Think like a
best UI/UX designer and suggest changes … which pleases us to take action on admin."

**Status (7 Dec 2026): all six phases are built and live** (phases 1–5 on 6 Dec, phase 6 on 7 Dec). Each shipped on
its own, behind Jaydeep's OK to push. Where the build differs from this plan, the phase list at the end says so.

## What the admin is today (read from the code)

- **The menu is one flat list of about 20 links**: every table in `src/lib/admin-tables.ts` (On my desk now, Web
  projects, Reading, Translations, Chapters, Workshop, Recordings, Notebook, Books, Site text, Ideas, Courtyard …), then
  Courtyard invites, Listening, Podcast, Creator's Space, Readers, Listeners, Trash, Delete log. Site content, the
  library, the community and the business all sit side by side with nothing to group them.
- **Chapters is one table for every book** (`[table]/page.tsx`): number, title, section, book, status, published; up to
  500 rows, ordered book by book. Three Men's Parts sit under 76 Ramayana rows; the only way to narrow it is a text
  search on the title. No progress, no audio state, no "what's missing".
- **One book lives in five places**: its card and rights in *Translations*, its text in *Chapters*, its read-aloud and
  audio plays in *Listening*, its episodes in *Podcast*, and (for Three Men) its Spotify link in code
  (`OTHER_SHOWS` in `library/[work]/page.tsx`). To check "is Part 2 ready everywhere?" means visiting all five.
- **The chapter editor** is the generic form: a 20-row textarea for a whole chapter, no reader preview, and no warning
  when an edit changes the paragraph count that the audio play's highlight depends on (Listening only shows
  "outdated" afterwards).
- **The dashboard** counts rows per table (e.g. "Chapters 78"). Counts don't say what needs doing.

What already works well and stays: the reading-order sort (`bookOrder`), the duplicate-number check, the text checks on
the body, bulk Hide/Show/Delete, the Trash, and the Listening page's per-chapter states.

## The idea: the admin is organised around the work, not the database

```
┌──────────────┬──────────────────────────────────────────────────────────────────────┐
│ jambuch admin│  Today                                                     ⌘K Search │
│              │  ───────────────────────────────────────────────────────────────────│
│ ● Today      │  Needs you (5)                                                       │
│              │   ▸ Three Men · Part 2 is on Spotify but not on the site  [Add it]  │
│ LIBRARY      │   ▸ Ramayana · ch65 audio play outdated (text changed)    [Open]    │
│  રામાયણ   76 │   ▸ 2 new ideas in the inbox                               [Read]    │
│  Three Men  4 │   ▸ Courtyard: 1 invite waiting on you                     [Open]    │
│  + New book  │   ▸ Bhadrambhadra has no cover                             [Add]     │
│              │                                                                      │
│ SITE         │  Books                                                               │
│  Desk · Proj │   ┌────────┐ રામાયણ            ███████████████████░  72/75 ready     │
│  Reading …   │   │ cover  │ audio 70 · podcast 70 · Spotify ✓ YouTube ✓             │
│ COMMUNITY    │   └────────┘                                                         │
│  Courtyard 1 │   ┌────────┐ હોડીમાં ત્રણ મિત્રો  ██░░░░░░░░  1/4 on site            │
│  Ideas 2     │   │ cover  │ audio 2 · Spotify 2 episodes ✓                          │
│ CREATORS     │   └────────┘                                                         │
│ SYSTEM       │                                                                      │
│  Trash · Log │                                                                      │
└──────────────┴──────────────────────────────────────────────────────────────────────┘
```

### 1. Library → one page per book (`/admin/library/[slug]`)

The Chapters tab becomes each book's own page, with tabs across the top:

```
 રામાયણ · Ramayana                        Public domain · Published · Spotify ↗ YouTube ↗
 ███████████████████░ 72 ready · 2 on the desk · 1 still ahead          [ + Add chapter 76 ]
 ─────────────────────────────────────────────────────────────────────────────────────
 Chapters │ Listening │ Podcast & links │ Book details
 ─────────────────────────────────────────────────────────────────────────────────────
 Filter: [All] [Ready] [On the desk] [Hidden] [Audio needs work]          search in this book
 ─────────────────────────────────────────────────────────────────────────────────────
  Before the chapters
   ·  પ્રસ્તાવના                          Ready   text ✓   audio ✓   episode ✓   ● live
  Chapters
   ૬૪ ઇન્દ્રજિતનો નાગપાશ                 Ready   text ✓   audio ✓   episode ✓   ● live
   ૬૫ સુગ્રીવની શંકા                     Ready   text ✓   audio ⚠ outdated      ● live
   ૭૬ —                                  On the desk · Expected Jan          ○ hidden
```

- **Only this book's chapters**, in reading order, with its progress bar at the top (the same bar readers see).
- **One row says everything about a chapter**: status, text (paragraph count), audio play (current / outdated /
  none), podcast episode, live or hidden. Each chip is a link to the place to fix it.
- **Quick actions on the row**: change status, Hide/Show, open the reader page, without opening the whole form.
- **"+ Add chapter 76"** already knows the book and the next number (the editor's existing default, made explicit).
- **Filter chips** replace scrolling: Ready, On the desk, Hidden, Audio needs work.
- The book's other tabs are today's pages scoped to this book: *Listening* (its rows of the audio page), *Podcast &
  links* (its episodes, its Spotify and YouTube show links), *Book details* (the Translations form).
- **Links become data**: a work gets `spotify_url` and `youtube_url` fields (and a chapter its episode link), so a new
  book's "Listen on Spotify" button needs no code change (replaces `OTHER_SHOWS`).
- Books told in Parts show the chapter label under each Part ("પ્રકરણ ૧ · ભાગ ૧ · Chapter I (1 of 2)"), the rule
  agreed today.

### 2. Today: a dashboard of actions, not counts

The home page lists **what needs you**, each line with one button, ordered by importance:

- an audio play outdated because its text changed; a chapter with text but no audio;
- a Spotify episode that isn't on the site yet, or a site Part with no episode;
- ideas unread, Courtyard invites waiting, Creator's Space orders waiting on you;
- a book missing its cover, description or total;
- things in the Trash older than 30 days (to empty or keep).

Below it, the book cards (cover, progress, audio and podcast coverage). When nothing needs you, it says so.

### 3. A menu in groups

**Today · Library** (each book, with its count, and "+ New book") **· Site** (desk now, projects, reading, notebook,
books, site text, recordings, workshop) **· Community** (Courtyard, ideas, readers, listeners) **· Creator's Space ·
System** (trash, delete log). Groups fold; a badge shows only where something waits. The current page is marked.

### 4. A chapter editor made for long Gujarati text

- **Write and preview side by side**: the text on the left, the reader's view on the right (same fonts, pulled quotes,
  picture), scrolling together. On a phone, a toggle.
- **Paragraph ruler**: the paragraph count shown live; if the chapter has an audio play, a warning before saving
  when the count changes ("The audio has 141 paragraphs; this text has 142: the highlight will drift. Save anyway /
  cancel"). This protects the read-along sync.
- **Sticky save bar** at the bottom ("Unsaved changes · Save · Save and view"), and a warning before leaving with
  unsaved text.
- **Previous / Next chapter** links, and breadcrumbs (Library › રામાયણ › ૬૫).

### 5. Everywhere

- **⌘K / Ctrl+K search**: type "65" or "Montmorency" to jump to any book, chapter, invite or idea.
- **Plain language and the same words as the site** (Ready to read, On the translator's desk); Gujarati titles first.
- **Calm look**: the site's own colours and type; status as small coloured dots; plenty of space; works on the phone.

## Phases (each one useful on its own)

1. ✅ **Book pages for chapters** (the ask): `/admin/library` with the book cards, and `/admin/library/[slug]` with the
   Chapters tab, progress bar, status chips, filters and "+ Add chapter". The old Chapters link opens the library.
   No database change. *Done 6 Dec (5235784, ceb0cd4).* After Jaydeep's look: the menu says **Chapters** again
   (the name "Library" already belongs to the 1,000-book list); no audio warnings for books with no audio plays; no
   full progress bar when a book has no planned total.
2. ✅ **Links as data**: `works.spotify_url`, `works.youtube_url` (one migration, OK first), shown in Book details and
   used by the site; `OTHER_SHOWS` removed. *Done 6 Dec (ce4bb1a); migration `20261212000000_work_links.sql` is
   applied live.*
3. ✅ **The book's Listening and Podcast tabs**, scoped from today's pages. *Done 6 Dec (06383ca).* The tabs are
   Chapters · Listening · Podcast (the Ramayana only, the one book with a feed) · Book details. The site-wide Azure
   switch and the pronunciation fixes stay on `/admin/audio`.
4. ✅ **Today** dashboard and the grouped menu. *Done 6 Dec (b9c74fd).*
5. ✅ **The editor**: preview, paragraph guard, save bar, previous/next. *Done 6 Dec (b69e0f5).*
6. ✅ **Ctrl+K search**. *Done 7 Dec (fa7f0d8).* Ctrl+K (⌘K on a Mac), or the Search box at the top of the menu, finds
   the menu's pages, books, chapters (by number, "65" or "૬૫", or by title) and rows of every other table. Courtyard
   results open the Courtyard page, which has no page per entry. Search asks before leaving unsaved chapter text.
   Code: `src/lib/admin-search.ts`, `src/app/admin/(panel)/command-search.tsx`.

Rough size: phase 1 about a day's work; 2 and 3 half a day each; 4 a day; 5 a day; 6 half a day. Each one: type check,
lint, a look on the phone, and Jaydeep's OK before it goes live.

**Follow-ups (7 Dec), from the ideas above that the six phases left out:**

- ✅ Today asks for a published book's **description** when it is empty, and for its **planned total** when a readable
  book has chapters but no total (without it there is no progress bar).
- ✅ Today warns when Trash items are **deleted for good within 3 days**. The daily job already empties the Trash
  after 30 days, so nothing older than 30 days can pile up.
- Already there: the chapter editor's breadcrumbs (Chapters › book › chapter) came with phase 5.
- ✅ Spotify episodes against the site (Jaydeep chose option 1, 7 Dec): each chapter has a **Spotify episode link**
  field (`chapters.spotify_episode_url`, migration `20261213000000`, applied live), typed in by hand when a Part is
  uploaded. For books with a Spotify show and no podcast feed (Three Men; the Ramayana's episodes come from its
  feed), Today lists an episode link on a chapter readers can't see yet ("on Spotify but not on the site") and a
  chapter on the site with no link. The book's page has a **Spotify to do** filter and a Spotify chip on each row. To
  record a Part that is on Spotify before it is on the site, add its chapter (on the desk or hidden) with the link.

## Questions for Jaydeep (asked 6 Dec, before any building)

1. Start with phase 1 (book pages for chapters)? *Yes: built first, and all six followed.*
2. Which PC builds it: home or office? (The office PC is building the studio agent in the same code.)
3. Anything in the admin that annoys you today that isn't listed here?
