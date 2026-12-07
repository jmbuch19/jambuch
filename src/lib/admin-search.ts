import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TABLES, type TableConfig } from "@/lib/admin-tables";
import { entryLabel } from "@/lib/book-sections";
import { guNumber } from "@/lib/library";

// Ctrl+K search across the admin (docs/admin-ui-plan.md phase 6): type "65" or "Montmorency" to jump to a book, a
// chapter, an invite or an idea. Pages of the menu are matched in the browser; this finds the rows.

export type SearchHit = { group: string; label: string; sub?: string; href: string };

// The columns searched in each table. A table not listed here (one added later) is searched by its first text column.
const COLUMNS: Record<string, string[]> = {
  desk_now: ["text"],
  projects: ["name", "name_gu", "domain"],
  reading: ["title"],
  workshop: ["title"],
  recordings: ["title"],
  notebook: ["title"],
  books: ["title", "author"],
  site_text: ["key", "en"],
  ideas: ["message"],
  courtyard_invites: ["name", "craft", "email"],
  courtyard_series: ["title", "name"],
  courtyard_submissions: ["title", "name"],
};
// Books and chapters are searched on their own, with their book's name and the Library's own pages.
const OWN = new Set(["works", "chapters"]);
const PER_TABLE = 5;

const GU = "૦૧૨૩૪૫૬૭૮૯";
// "૬૫" and "65" both mean chapter 65.
const asciiDigits = (s: string) => s.replace(/[૦-૯]/g, (d) => String(GU.indexOf(d)));

// What PostgREST's or() and ilike would read as syntax is dropped.
const clean = (q: string) => q.replace(/[%_,()*"\\:]/g, " ").replace(/\s+/g, " ").trim();
const short = (s: unknown, n = 80) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

function columnsFor(cfg: TableConfig) {
  if (COLUMNS[cfg.table]) return COLUMNS[cfg.table];
  const first = cfg.list.find((c) => {
    const type = cfg.fields.find((f) => f.name === c)?.type ?? "text";
    return type === "text" || type === "textarea";
  });
  return first ? [first] : [];
}

export async function searchAdmin(db: SupabaseClient, raw: string): Promise<SearchHit[]> {
  const q = clean(raw).slice(0, 80);
  if (!q) return [];
  const digits = asciiDigits(q);
  const number = /^\d{1,4}$/.test(digits) ? Number(digits) : null;
  const like = `"%${q}%"`; // quoted, so spaces and dots in the words stay part of the value

  const { data: works } = await db.from("works").select("id, slug, title, title_gu").is("deleted_at", null);
  const books = (works ?? []) as { id: string; slug: string | null; title: string; title_gu: string | null }[];
  const bookName = new Map(books.map((b) => [b.id, b.title_gu || b.title]));
  const bookPath = (b: { id: string; slug: string | null }) => `/admin/library/${encodeURIComponent(b.slug || b.id)}`;

  const needle = q.toLowerCase();
  const bookHits: SearchHit[] = books
    .filter((b) => [b.title, b.title_gu, b.slug].some((v) => v?.toLowerCase().includes(needle)))
    .map((b) => ({ group: "Books", label: b.title_gu || b.title, sub: b.title_gu ? b.title : undefined, href: bookPath(b) }));

  let chapters = db
    .from("chapters")
    .select("id, work_id, number, section, title, title_original")
    .is("deleted_at", null)
    .order("number", { ascending: true, nullsFirst: true })
    .limit(12);
  chapters =
    number !== null
      ? chapters.or(`number.eq.${number},title.ilike.${like}`)
      : chapters.or(`title.ilike.${like},title_original.ilike.${like}`);

  const tables = TABLES.filter((t) => !OWN.has(t.table) && columnsFor(t).length);
  const [chapterRes, ...tableRes] = await Promise.all([
    chapters,
    ...tables.map((t) => {
      const cols = columnsFor(t);
      let query = db
        .from(t.table)
        .select([...new Set([t.key, ...cols])].join(", "))
        .or(cols.map((c) => `${c}.ilike.${like}`).join(","))
        .limit(PER_TABLE);
      if (t.canDelete) query = query.is("deleted_at", null);
      for (const o of t.order) query = query.order(o.column, { ascending: o.ascending });
      return query;
    }),
  ]);

  const chapterHits: SearchHit[] = ((chapterRes.data ?? []) as Record<string, unknown>[]).map((c) => {
    const label = c.section
      ? entryLabel(c as Parameters<typeof entryLabel>[0])
      : guNumber(Number(c.number ?? 0));
    return {
      group: "Chapters",
      label: `${label} · ${short(c.title, 60) || "—"}`,
      sub: bookName.get(String(c.work_id)) ?? undefined,
      href: `/admin/chapters/${encodeURIComponent(String(c.id))}`,
    };
  });

  const rowHits: SearchHit[] = tables.flatMap((t, i) => {
    const res = tableRes[i];
    if (res.error) return []; // one table failing (a column renamed) never hides the rest
    const cols = columnsFor(t);
    return ((res.data ?? []) as unknown as Record<string, unknown>[]).map((r) => {
      const match = cols.find((c) => String(r[c] ?? "").toLowerCase().includes(needle)) ?? cols[0];
      const label = short(r[cols[0]]) || short(r[match]) || "—";
      const sub = match !== cols[0] ? short(r[match], 60) : undefined;
      return {
        group: t.label,
        label,
        sub,
        href: t.ownPage ?? `/admin/${t.table}/${encodeURIComponent(String(r[t.key]))}`,
      };
    });
  });

  return [...bookHits, ...chapterHits, ...rowHits];
}
