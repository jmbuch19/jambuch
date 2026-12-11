// What the admin can edit, table by table. The editor pages and save action
// only ever touch the columns listed here.

import { SECTION_TYPES } from "./book-sections";

export type Field = {
  name: string;
  label: string;
  type: "text" | "textarea" | "url" | "int" | "bool" | "select" | "ref" | "image"; // image: upload to media.jambuch.in
  options?: { value: string; label: string }[];
  ref?: { table: string; label: string }; // for "ref": pick a row of another table
  rows?: number; // textarea height
  required?: boolean;
  readOnly?: boolean;
  hint?: string;
  checkText?: boolean; // textarea: warn about PDF-pasted Gujarati and missing blank lines
  lockAfterCreate?: boolean; // chosen when adding; read-only (and never saved) afterwards
};

export type TableConfig = {
  table: string;
  label: string;
  key: string; // primary key column
  fields: Field[];
  list: string[]; // columns shown in the list
  order: { column: string; ascending: boolean }[];
  canCreate: boolean;
  canDelete: boolean;
  intro?: string;
  // Managed on its own admin page (e.g. /admin/courtyard): left out of the
  // sidebar and dashboard, but still covered by the Trash and delete rules.
  ownPage?: string;
};

const published: Field = {
  name: "published",
  label: "Published",
  type: "bool",
  hint: "Unticked rows stay hidden from visitors.",
};
const sortOrder: Field = { name: "sort_order", label: "Sort order", type: "int", hint: "Lower numbers come first." };
const byOrder = [{ column: "sort_order", ascending: true }];
const emHint = "Wrap book titles in *asterisks* to show them in italics.";

export const TABLES: TableConfig[] = [
  {
    table: "desk_now",
    label: "On my desk now",
    key: "id",
    fields: [
      { name: "text", label: "Text", type: "textarea", required: true, hint: emHint },
      { name: "link", label: "Link", type: "url" },
      published,
      sortOrder,
    ],
    list: ["text", "published"],
    order: byOrder,
    canCreate: true,
    canDelete: true,
  },
  {
    table: "projects",
    label: "Web projects",
    key: "id",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      { name: "name_gu", label: "Name in Gujarati", type: "text" },
      { name: "domain", label: "Domain", type: "text", hint: "Shown on the link, e.g. fixmysite.in" },
      { name: "url", label: "URL", type: "url" },
      { name: "status", label: "Status", type: "text", hint: "Short badge, e.g. Live, Phase 1" },
      {
        name: "logo_url",
        label: "Logo",
        type: "text",
        hint: "A file in /logos (e.g. /logos/fixmysite.png) or a full image URL. Empty shows the first letter.",
      },
      { name: "color", label: "Brand colour", type: "text", hint: "Hex, e.g. #0F6E56. Shown as a band on the card." },
      { name: "description", label: "Description", type: "textarea", hint: emHint },
      {
        name: "project_group",
        label: "Group",
        type: "select",
        options: [
          { value: "mine", label: "My platforms" },
          { value: "built_for_others", label: "Built for others" },
        ],
      },
      published,
      sortOrder,
    ],
    list: ["name", "project_group", "status", "published"],
    order: [{ column: "project_group", ascending: true }, ...byOrder],
    canCreate: true,
    canDelete: true,
  },
  {
    table: "reading",
    label: "Reading",
    key: "id",
    intro: "Tick “Currently reading” on one item; the rest show as recommendations.",
    fields: [
      {
        name: "type",
        label: "Type",
        type: "select",
        options: [
          { value: "book", label: "Book" },
          { value: "article", label: "Article" },
        ],
      },
      { name: "title", label: "Title", type: "text", required: true },
      { name: "author", label: "Author or publication", type: "text" },
      { name: "why", label: "Why it matters to me", type: "textarea", hint: emHint },
      { name: "cover_url", label: "Cover image URL", type: "url" },
      { name: "link", label: "Link", type: "url" },
      { name: "is_current", label: "Currently reading", type: "bool" },
      published,
      sortOrder,
    ],
    list: ["title", "type", "is_current", "published"],
    order: byOrder,
    canCreate: true,
    canDelete: true,
  },
  {
    table: "works",
    label: "Translations",
    key: "id",
    intro: "The read link only appears once rights are granted or the work is in the public domain.",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "title_gu", label: "Title in Gujarati", type: "text", hint: "Shown instead of the English title when set." },
      { name: "slug", label: "Slug", type: "text", hint: "For its own page later, e.g. chasing-the-monsoon" },
      { name: "author", label: "Original author", type: "text" },
      {
        name: "translator_credit",
        label: "Translator credit",
        type: "text",
        hint: "The second line on the cover, e.g. અનુવાદ: નલિનકાંત છાયા",
      },
      {
        name: "cover_url",
        label: "Cover image",
        type: "image",
        hint: "Best at 1200 × 1800 pixels (the shape of a book). Without one, a designed cover is shown.",
      },
      {
        name: "total_chapters",
        label: "Total chapters planned",
        type: "int",
        hint: "For the progress bar, e.g. 75. Leave empty to count only chapters already added.",
      },
      { name: "description", label: "Description", type: "textarea", hint: emHint },
      { name: "status_label", label: "Status line", type: "text", hint: "Shown when there is no read link." },
      { name: "link", label: "Read link", type: "text" },
      { name: "link_label", label: "Read link text", type: "text" },
      {
        name: "rights_status",
        label: "Rights",
        type: "select",
        options: [
          { value: "permission_pending", label: "Permission pending" },
          { value: "granted", label: "Granted" },
          { value: "public_domain", label: "Public domain" },
        ],
      },
      {
        name: "spotify_url",
        label: "Spotify show link",
        type: "url",
        hint: "The book's show on Spotify, e.g. https://open.spotify.com/show/… The book page gets a “Listen on Spotify” button.",
      },
      {
        name: "youtube_url",
        label: "YouTube link",
        type: "url",
        hint: "The book's YouTube playlist or channel. The book page gets a “Watch on YouTube” button.",
      },
      { name: "upcoming", label: "Next on the shelf", type: "bool", hint: "Shows as a dashed card." },
      published,
      sortOrder,
    ],
    list: ["title", "rights_status", "upcoming", "published"],
    order: byOrder,
    canCreate: true,
    canDelete: true,
  },
  {
    table: "chapters",
    label: "Chapters",
    key: "id",
    intro:
      "Visitors can read a chapter only when it’s Ready and its translation’s rights are Granted or Public domain. Leave the text empty while a chapter is still being translated.",
    fields: [
      { name: "work_id", label: "Translation", type: "ref", ref: { table: "works", label: "title" }, required: true },
      {
        name: "section",
        label: "Part of the book",
        type: "select",
        options: [
          { value: "", label: "Numbered chapter" },
          ...SECTION_TYPES.map((t) => ({
            value: t.key,
            label: `${t.part === "before" ? "Before the chapters" : "After the chapters"}: ${t.en}${t.gu ? ` · ${t.gu}` : ""}`,
          })),
        ],
        lockAfterCreate: true,
        hint: "Fixed once saved. A preface, glossary and the like have no number and always appear in standard book order.",
      },
      { name: "number", label: "Chapter number", type: "int" },
      { name: "title", label: "Title (Gujarati)", type: "text", required: true },
      { name: "title_original", label: "Original title", type: "text" },
      {
        name: "status",
        label: "Status",
        type: "select",
        options: [
          { value: "ready", label: "Ready to read" },
          { value: "drafting", label: "On the translator’s desk" },
          { value: "later", label: "Still ahead" },
        ],
      },
      { name: "expected", label: "Expected", type: "text", hint: "Shown while drafting, e.g. Expected June" },
      {
        name: "body",
        label: "Chapter text",
        type: "textarea",
        rows: 20,
        hint: "Leave a blank line between paragraphs. Start a paragraph with “> ” to set it as a pulled quote. Pictures go in “Chapter picture” below.",
        checkText: true,
      },
      {
        name: "opening_image_url",
        label: "Chapter picture",
        type: "image",
        hint: "Always shown at the top of the chapter, under its title. A wide picture works best, at least 1600 pixels across.",
      },
      { name: "opening_caption", label: "Picture caption", type: "text", hint: "Optional, e.g. પુત્રકામેષ્ટિ યજ્ઞ" },
      { name: "translator_note", label: "Translator’s note", type: "textarea", checkText: true },
      { name: "audio_url", label: "Read-aloud audio URL", type: "url" },
      {
        name: "spotify_episode_url",
        label: "Spotify episode link",
        type: "url",
        hint: "For a book whose Spotify episodes are uploaded by hand (Three Men): paste this chapter’s or Part’s episode link once it is on Spotify. Leave empty for the Ramayana, whose episodes come from the podcast feed.",
      },
      published,
    ],
    list: ["number", "title", "section", "work_id", "status", "published"],
    order: [
      { column: "work_id", ascending: true },
      { column: "number", ascending: true },
    ],
    canCreate: true,
    canDelete: true,
  },
  {
    table: "workshop",
    label: "The workshop",
    key: "id",
    fields: [
      { name: "kind", label: "Kind", type: "text", required: true, hint: "Book, Film, Video, Platform…" },
      { name: "title", label: "Title", type: "text", required: true },
      { name: "stage", label: "Stage", type: "text" },
      published,
      sortOrder,
    ],
    list: ["title", "kind", "stage", "published"],
    order: byOrder,
    canCreate: true,
    canDelete: true,
  },
  {
    table: "recordings",
    label: "Music recordings",
    key: "id",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "details", label: "Details", type: "text", hint: "Raag / genre · where recorded" },
      { name: "duration", label: "Duration", type: "text", hint: "As you want it shown, e.g. 4:32" },
      { name: "link", label: "Link", type: "url", hint: "YouTube, SoundCloud…" },
      published,
      sortOrder,
    ],
    list: ["title", "duration", "published"],
    order: byOrder,
    canCreate: true,
    canDelete: true,
  },
  {
    table: "notebook",
    label: "Notebook",
    key: "id",
    fields: [
      {
        name: "type",
        label: "Type",
        type: "select",
        options: [
          { value: "note", label: "Note" },
          { value: "poem", label: "Poem" },
          { value: "photo", label: "Photo" },
        ],
      },
      { name: "title", label: "Title / caption", type: "text" },
      { name: "body", label: "Text", type: "textarea" },
      { name: "image_url", label: "Image URL", type: "url", hint: "For photos." },
      { name: "link", label: "Link", type: "url" },
      published,
      sortOrder,
    ],
    list: ["title", "type", "published"],
    order: byOrder,
    canCreate: true,
    canDelete: true,
  },
  {
    table: "books",
    label: "Library",
    key: "id",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "author", label: "Author", type: "text" },
      { name: "shelf", label: "Shelf", type: "text", hint: "Classics, Philosophy, Gujarati…" },
      { name: "language", label: "Language", type: "text" },
      { name: "year", label: "Year", type: "int" },
      { name: "isbn", label: "ISBN", type: "text" },
      { name: "starred", label: "Starred", type: "bool" },
      { name: "note", label: "Why it stays", type: "textarea", hint: "Shown under starred books." },
      published,
    ],
    list: ["title", "author", "shelf", "starred"],
    order: [{ column: "title", ascending: true }],
    canCreate: true,
    canDelete: true,
  },
  {
    table: "site_text",
    label: "Site text",
    key: "key",
    intro: "Headings, intros and links used across the homepage.",
    fields: [
      { name: "key", label: "Key", type: "text", readOnly: true },
      { name: "en", label: "English", type: "textarea" },
      { name: "gu", label: "Gujarati", type: "textarea" },
    ],
    list: ["key", "en"],
    order: [{ column: "key", ascending: true }],
    canCreate: false,
    canDelete: false,
  },
  {
    // The Director's Brief as a film order (owner, 9 Dec 2026): /creators/film. The brief is the engine's format
    // (jambuch.film-brief/1); the studio's film kit reads it as the film's rules.
    table: "film_briefs",
    label: "Film briefs",
    key: "id",
    fields: [
      { name: "created_at", label: "Received", type: "text", readOnly: true },
      { name: "film", label: "Film", type: "text", readOnly: true },
      { name: "name", label: "Name", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", readOnly: true },
      { name: "phone", label: "Phone", type: "text", readOnly: true },
      { name: "answered", label: "Decisions made", type: "text", readOnly: true },
      { name: "brief", label: "The brief (JSON)", type: "textarea", readOnly: true },
      { name: "state", label: "State (new, read, quoted, ordered, declined)", type: "text" },
      { name: "note", label: "Our note", type: "textarea" },
    ],
    list: ["film", "name", "answered", "state", "created_at"],
    order: [{ column: "created_at", ascending: false }],
    canCreate: false,
    canDelete: true,
  },
  {
    // Corrections to a delivered piece (Jaydeep, 11 Dec 2026): make a row here, then send the author
    // https://jambuch.in/fix/<token>. Two rounds by the form; the third by email with attachments.
    table: "correction_links",
    label: "Correction links",
    key: "id",
    intro: "One row per delivered piece. Send the author https://jambuch.in/fix/<token>. Tick Closed when the piece is final.",
    fields: [
      { name: "title", label: "Title the author sees", type: "text" },
      { name: "project", label: "Project slug (a-z, 0-9, -)", type: "text", hint: "e.g. joshipura-viratno-hindolo: the engine's project name." },
      { name: "watch_url", label: "Link to watch the version to correct", type: "url" },
      { name: "version", label: "Version (its date)", type: "text" },
      { name: "length_s", label: "Length in seconds", type: "int", hint: "Times past the end are refused." },
      { name: "token", label: "Token (made by the database)", type: "text", readOnly: true },
      { name: "closed", label: "Closed", type: "bool" },
      { name: "note", label: "Our note", type: "textarea" },
    ],
    list: ["title", "project", "token", "closed"],
    order: [{ column: "created_at", ascending: false }],
    canCreate: true,
    canDelete: true,
  },
  {
    table: "correction_lists",
    label: "Corrections received",
    key: "id",
    intro: "Each list is also emailed as JSON. Save it, then in the engine: node scripts/corrections.mjs <file> <project folder>.",
    fields: [
      { name: "created_at", label: "Received", type: "text", readOnly: true },
      { name: "round", label: "Round", type: "text", readOnly: true },
      { name: "name", label: "Name", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", readOnly: true },
      { name: "items", label: "Corrections", type: "text", readOnly: true },
      { name: "list", label: "The list (JSON)", type: "textarea", readOnly: true },
      { name: "state", label: "State (new, working, done)", type: "text" },
      { name: "note", label: "Our note", type: "textarea" },
    ],
    list: ["created_at", "round", "name", "items", "state"],
    order: [{ column: "created_at", ascending: false }],
    canCreate: false,
    canDelete: true,
  },
  {
    table: "ideas",
    label: "Ideas inbox",
    key: "id",
    fields: [
      { name: "created_at", label: "Received", type: "text", readOnly: true },
      { name: "name", label: "Name", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", readOnly: true },
      { name: "category", label: "Kind", type: "text", readOnly: true },
      { name: "message", label: "Idea", type: "textarea", readOnly: true },
      { name: "is_read", label: "Read", type: "bool" },
    ],
    list: ["message", "category", "created_at", "is_read"],
    order: [{ column: "created_at", ascending: false }],
    canCreate: false,
    canDelete: true,
  },
  {
    table: "courtyard_invites",
    label: "Courtyard invites",
    key: "id",
    ownPage: "/admin/courtyard",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      { name: "email", label: "Email", type: "text", required: true },
      { name: "whatsapp", label: "WhatsApp", type: "text" },
      { name: "relation", label: "Relation", type: "text" },
      { name: "craft", label: "Craft", type: "text" },
      { name: "room_slug", label: "Room address", type: "text" },
      { name: "note", label: "Personal note", type: "textarea" },
    ],
    list: ["name", "craft", "email"],
    order: [{ column: "created_at", ascending: false }],
    canCreate: false,
    canDelete: true,
  },
  {
    table: "courtyard_series",
    label: "Courtyard series",
    key: "id",
    ownPage: "/admin/courtyard?tab=series",
    fields: [
      { name: "title", label: "Name", type: "text", required: true },
      { name: "description", label: "Line about it", type: "textarea" },
      { name: "name", label: "Contributor", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", readOnly: true },
    ],
    list: ["title", "name"],
    order: [{ column: "created_at", ascending: false }],
    canCreate: false,
    canDelete: true,
  },
  {
    table: "courtyard_submissions",
    label: "Courtyard submissions",
    key: "id",
    ownPage: "/admin/courtyard?tab=requests",
    fields: [
      { name: "kind", label: "Type", type: "text", readOnly: true },
      { name: "name", label: "From", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", readOnly: true },
      { name: "city", label: "City", type: "text" },
      { name: "title", label: "Title", type: "text" },
      { name: "body", label: "Text", type: "textarea", rows: 12 },
      { name: "file_url", label: "File", type: "text", readOnly: true },
      { name: "about", label: "About", type: "textarea", readOnly: true },
      { name: "creator_name", label: "Suggested creator", type: "text", readOnly: true },
      { name: "why", label: "Why", type: "textarea", readOnly: true },
    ],
    list: ["title", "kind", "name"],
    order: [{ column: "created_at", ascending: false }],
    canCreate: false,
    canDelete: true,
  },
];

export function tableConfig(name: string) {
  return TABLES.find((t) => t.table === name);
}

// For deletes and the Trash: which column names an item, which holds its
// thumbnail, and which rows belong to it (they go to the Trash with it).
// Every table with canDelete has deleted_at / deleted_by columns.
export const ITEM_META: Record<
  string,
  { title: string; thumb?: string; children?: { table: string; fk: string }[] }
> = {
  desk_now: { title: "text" },
  projects: { title: "name", thumb: "logo_url" },
  reading: { title: "title", thumb: "cover_url" },
  works: { title: "title", thumb: "cover_url", children: [{ table: "chapters", fk: "work_id" }] },
  chapters: { title: "title" },
  workshop: { title: "title" },
  recordings: { title: "title" },
  notebook: { title: "title", thumb: "image_url" },
  books: { title: "title" },
  ideas: { title: "message" },
  film_briefs: { title: "film" },
  correction_links: { title: "title", children: [{ table: "correction_lists", fk: "link_id" }] },
  correction_lists: { title: "email" },
  courtyard_invites: { title: "name" },
  courtyard_submissions: { title: "title" },
  courtyard_series: { title: "title", children: [{ table: "courtyard_submissions", fk: "series_id" }] },
};

export function hasPublished(cfg: TableConfig) {
  return cfg.fields.some((f) => f.name === "published");
}

// How a value reads in a list cell or a read-only field.
export function formatCell(cfg: TableConfig, column: string, value: unknown, full = false) {
  const field = cfg.fields.find((f) => f.name === column);
  if (field?.type === "bool") return value ? "✓" : "";
  if (field?.type === "select") return field.options?.find((o) => o.value === (value ?? ""))?.label ?? String(value ?? "");
  if (column === "created_at" && typeof value === "string") {
    return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  }
  const text = String(value ?? "");
  return !full && text.length > 90 ? `${text.slice(0, 90)}…` : text;
}
