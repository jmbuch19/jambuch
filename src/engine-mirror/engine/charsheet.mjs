// The master character sheet of a story (Jaydeep, 3 Dec 2026: "sure. go ahead. The sheet will first read the
// upload/the core of the each story and than decide"). Rules: docs/character-sheet.md; contract:
// engine/order/character-sheet.schema.json; the reader's instructions: engine/order/prompts/character-sheet.md.
//
// A reader (the website's Saathi, or Claude on the home PC) reads the whole story first, writes its core, and only then
// decides who must look the same in every picture, how each one looks at each stage of the story, and the style.
// The engine treats that as DATA and proves it here, as it proves the genre reading (engine/saathi.mjs):
//
//   checkSheet(sheet, texts, { painting })   → { ok, problems[], warnings[], toPaint[] }
//        texts: the script's paragraphs (unit "paragraph") or the chapters' texts (unit "chapter"), index = number − 1
//        painting: true before any scene is painted: the sheet must be approved and every needed anchor approved
//   lookAt(sheet, id, at)                     → the character's look at that ¶ / chapter (or null)
//   forPainting(sheet, who, at)               → { version, style, period, rules[], groups[], entries[], refs[] }
//        what one painting's prompt and references take from the sheet: one source, no copies in chapter plans
//
// Pure: no node: imports, no process (the website mirrors it; engine/mirror.test.mjs).

import { quoteFound } from "./genres.mjs";

const norm = (s) => String(s ?? "").normalize("NFC").replace(/[‌‍]/g, "").replace(/\s+/g, " ").trim();
const NEEDS_ANCHOR = new Set(["hero", "heroine", "main"]);
const lower = (s) => norm(s).toLowerCase();

// A character needs a solo anchor when the story keeps them: a lead role, or seen in two places or more.
export const needsAnchor = (c) => NEEDS_ANCHOR.has(c.role) || (c.appears?.length ?? 0) >= 2;

export function checkSheet(sheet, texts = [], { painting = false } = {}) {
  const problems = [], warnings = [], toPaint = [];
  const P = (m) => problems.push(m), W = (m) => warnings.push(m);
  if (!sheet || sheet.schema_version !== 1) return { ok: false, problems: ["not a character sheet (schema_version 1)"], warnings, toPaint };
  const legacy = sheet.legacy === true;
  const haveText = Array.isArray(texts) && texts.length > 0;
  if (!legacy && !haveText) P("no story text given: the sheet is proved against the story (read first, then decide)");
  if (!sheet.reading?.core || norm(sheet.reading.core).length < 20) P("reading.core missing: write the story's core before deciding anything");
  if (!sheet.style?.suffix || norm(sheet.style.suffix).length < 40) P("style.suffix missing: the master style suffix every prompt carries");
  if (!sheet.style?.reference?.file && !sheet.style?.reference?.uri) W("no style reference picture: the palette may wander between paintings");

  const proveQuotes = (list, who) => {
    for (const q of list ?? []) {
      if (!haveText) continue;
      const r = quoteFound(q.quote, texts, Number.isInteger(q.at) ? q.at - 1 : undefined);
      if (!r.ok) P(`${who}: quote «${String(q.quote).slice(0, 40)}» ${r.why}`);
    }
  };

  const ids = new Set();
  const all = sheet.characters ?? [];
  if (!all.length) P("no characters: read the story and list who must look the same");
  for (const c of all) {
    const who = c.id ?? "(no id)";
    if (ids.has(c.id)) P(`${who}: the same id twice`);
    ids.add(c.id);
    // read first: the story must name them, and say who they are
    if (haveText) for (const n of c.names_in_story ?? []) {
      if (!texts.some((t) => norm(t).includes(norm(n)))) P(`${who}: the name «${n}» is not in the story`);
    }
    if (!legacy && !(c.evidence?.length)) (NEEDS_ANCHOR.has(c.role) ? P : W)(`${who}: no quote from the story says who this is`);
    proveQuotes(c.evidence, who);
    if (haveText && c.appears) for (const a of c.appears) if (a > texts.length) P(`${who}: appears in ${sheet.unit} ${a}, the story has ${texts.length}`);

    // looks: in story order, not overlapping; each with its own words and, when kept, its own solo anchor
    const looks = c.looks ?? [];
    if (!looks.length) P(`${who}: no look`);
    const lid = new Set();
    looks.forEach((l, i) => {
      const at = `${who}/${l.id}`;
      if (lid.has(l.id)) P(`${at}: the same look id twice`);
      lid.add(l.id);
      if (l.to != null && l.to < l.from) P(`${at}: ends (${l.to}) before it starts (${l.from})`);
      // read first (3 Dec 2026): a look may not be decided for chapters nobody has read yet
      if (haveText && (l.to ?? l.from) > texts.length) W(`${at}: runs to ${sheet.unit} ${l.to ?? l.from}, but only ${texts.length} read so far: decide that look when it is read`);
      const next = looks[i + 1];
      if (next && next.from <= l.from) P(`${at}: looks out of story order (${next.id} starts at ${next.from})`);
      if (next && l.to != null && l.to >= next.from) P(`${at}: overlaps ${next.id}`);
      if (!l.entry || norm(l.entry).length < 30) (legacy ? W : P)(`${at}: no shared written description (entry)${legacy ? ": it lives only in the chapter plans" : ""}`);
      proveQuotes(l.evidence, at);
      if (c.real_person) {
        if (l.anchor?.file || l.anchor?.uri) W(`${at}: a real person: only their own photos (cropped, panned), a painting only with their consent`);
        return;
      }
      if (needsAnchor(c)) {
        if (!l.anchor) { (legacy ? W : P)(`${at}: kept by the story but no anchor${legacy ? " (made before this rule)" : " planned"}`); return; }
        if (l.anchor.solo === false) P(`${at}: the anchor shows more than this character (solo anchors only: ch58 Sugriva came out as Hanuman)`);
        if (l.anchor.state !== "approved") toPaint.push({ character: c.id, look: l.id, state: l.anchor.state ?? "planned", file: l.anchor.file ?? null });
      }
    });
  }

  // a mark only one character may carry (e.g. "blue-skinned": only the hero, 3 Dec 2026)
  for (const r of sheet.rules ?? []) {
    if (!r.unique) continue;
    const mark = lower(r.unique.mark);
    // one person may be several entries (rama, rama-young, rama-prince): `characters` lists them all
    const owners = r.unique.characters ?? [r.unique.character];
    const missing = owners.filter((o) => !ids.has(o));
    if (missing.length) { P(`rule "${r.text.slice(0, 40)}": no character ${missing.map((m) => `"${m}"`).join(", ")}`); continue; }
    // a mark its owner's own words do not carry protects nothing (3 Dec 2026: a 15-word mark matched no description)
    const ownWords = all.filter((c) => owners.includes(c.id)).flatMap((c) => (c.looks ?? []).map((l) => lower(l.entry)));
    if (!ownWords.some((e) => e.includes(mark))) W(`rule "${r.text.slice(0, 40)}": the mark "${r.unique.mark}" is not in ${owners.join(" / ")}'s own description: keep it short and use the same words there`);
    for (const c of all) {
      if (owners.includes(c.id)) continue;
      for (const l of c.looks ?? []) if (lower(l.entry).includes(mark) && !/\b(no|not|never|without)\b[^.;]{0,20}$/.test(lower(l.entry).split(mark)[0])) {
        P(`${c.id}/${l.id}: carries "${r.unique.mark}", which only ${owners.join(" / ")} may have`);
      }
    }
  }
  for (const g of sheet.groups ?? []) if (ids.has(g.id)) P(`group "${g.id}" has the same id as a character`);

  if (painting) {
    if (sheet.status?.state !== "approved") P(`the sheet is ${sheet.status?.state ?? "not approved"}: approve it before any scene is painted`);
    for (const t of toPaint) P(`${t.character}/${t.look}: anchor ${t.state}, not approved: paint and approve it first`);
  }
  return { ok: problems.length === 0, problems, warnings, toPaint };
}

export function lookAt(sheet, id, at) {
  const c = (sheet.characters ?? []).find((x) => x.id === id);
  if (!c) return null;
  const looks = c.looks ?? [];
  const within = looks.find((l) => l.from <= at && (l.to == null || at <= l.to));
  if (within) return within;
  const before = looks.filter((l) => l.from <= at);
  return before.length ? before[before.length - 1] : looks[0] ?? null; // before its first stage: its first look
}

// What one painting takes from the sheet. `who`: character or group ids in the picture; `at`: its ¶ or chapter.
export function forPainting(sheet, who = [], at = 1) {
  const entries = [], refs = [], groups = [];
  for (const w of who) {
    const g = (sheet.groups ?? []).find((x) => x.id === w);
    if (g) { groups.push(g.text); continue; }
    const l = lookAt(sheet, w, at);
    if (!l) continue;
    entries.push({ id: w, look: l.id, entry: l.entry });
    if (l.anchor && (l.anchor.file || l.anchor.uri)) refs.push({ id: w, look: l.id, file: l.anchor.file ?? null, uri: l.anchor.uri ?? null, state: l.anchor.state ?? "planned" });
  }
  return {
    version: sheet.version ?? 1,
    style: sheet.style?.suffix ?? "",
    period: sheet.style?.period ?? "",
    styleRef: sheet.style?.reference ?? null,
    rules: (sheet.rules ?? []).map((r) => r.text),
    groups, entries, refs,
  };
}
