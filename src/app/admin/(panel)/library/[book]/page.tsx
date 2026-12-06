import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { audioNeedsWork, loadAdminBook, type AdminChapter } from "@/lib/admin-library";
import { sectionType } from "@/lib/book-sections";
import { nextChapterNumber } from "@/lib/chapter-numbers";
import { guNumber } from "@/lib/library";
import ProgressBar from "../progress-bar";
import ChapterRows from "./chapter-rows";
import a from "../../../admin.module.css";
import l from "../library.module.css";

export const metadata = { title: "Book · Admin · jambuch.in" };

// The filters across the top of a book's chapters.
const FILTERS: { key: string; label: string; test: (c: AdminChapter) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "ready", label: "Ready", test: (c) => c.status === "ready" },
  { key: "desk", label: "On the desk", test: (c) => c.status === "drafting" },
  { key: "ahead", label: "Still ahead", test: (c) => c.status === "later" },
  { key: "hidden", label: "Hidden", test: (c) => !c.published },
];

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ book: string }>;
  searchParams: Promise<{ show?: string; saved?: string; q?: string }>;
}) {
  const { book: key } = await params;
  const { show = "all", saved, q } = await searchParams;
  const { db } = await requireAdmin();
  const found = await loadAdminBook(db, decodeURIComponent(key));
  if (!found) notFound();
  const { book: b, chapters } = found;

  const filters = [...FILTERS, { key: "audio", label: "Audio to do", test: (c: AdminChapter) => audioNeedsWork(c, b.producing) }];
  const filter = filters.find((f) => f.key === show) ?? filters[0];
  const needle = q?.trim().toLowerCase();
  const shown = chapters.filter(
    (c) => filter.test(c) && (!needle || c.title.toLowerCase().includes(needle) || String(c.number ?? "") === needle),
  );
  const part = (c: AdminChapter) => (c.section ? (sectionType(c.section)?.part ?? "before") : "chapters");
  const groups = [
    { key: "before", title: "Before the chapters", rows: shown.filter((c) => part(c) === "before") },
    { key: "chapters", title: "Chapters", rows: shown.filter((c) => part(c) === "chapters") },
    { key: "after", title: "After the chapters", rows: shown.filter((c) => part(c) === "after") },
  ].filter((g) => g.rows.length);
  const next = nextChapterNumber(chapters.filter((c) => c.number != null).map((c) => c.number as number));
  const ahead = Math.max(0, b.total - b.ready - b.drafting);
  const here = `/admin/library/${encodeURIComponent(b.key)}`;

  return (
    <>
      <p className={a.crumb}>
        <Link href="/admin/library">← Chapters, book by book</Link>
      </p>
      <div className={l.head}>
        {b.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.coverUrl} alt="" className={l.cover} />
        ) : (
          <span className={l.coverBlank}>no cover</span>
        )}
        <div>
          <h1 className={`gu ${l.headTitle}`}>{b.titleGu ?? b.title}</h1>
          <p className={l.headSub}>
            {b.titleGu ? `${b.title} · ` : ""}
            {b.readable ? "Readers can open it" : "Not open to readers yet (rights)"}
            {!b.published && " · the book is hidden from the site"}
          </p>
          <div className={l.headLinks}>
            <Link href={`/admin/works/${b.id}`}>Book details</Link>
            <Link href="/admin/audio">Listening</Link>
            {b.hasFeed && <Link href="/admin/podcast">Podcast</Link>}
            {b.spotifyUrl && (
              <a href={b.spotifyUrl} target="_blank" rel="noopener noreferrer">
                Spotify ↗
              </a>
            )}
            {b.youtubeUrl && (
              <a href={b.youtubeUrl} target="_blank" rel="noopener noreferrer">
                YouTube ↗
              </a>
            )}
            {!b.spotifyUrl && !b.youtubeUrl && <Link href={`/admin/works/${b.id}`}>Add Spotify / YouTube links</Link>}
            {b.slug && b.published && (
              <a href={`/library/${b.slug}`} target="_blank" rel="noopener noreferrer">
                See it on the site ↗
              </a>
            )}
          </div>
        </div>
        <Link href={`/admin/chapters/new?work=${b.id}`} className={`${a.primary} ${l.headAction}`}>
          + Add chapter {guNumber(next)}
        </Link>
      </div>

      <ProgressBar book={b} />
      <div className={l.barNote}>
        <span>{b.totalPlanned ? `${b.ready} of ${b.total} chapters ready` : `${b.ready} ready`}</span>
        {!b.totalPlanned && (
          <Link href={`/admin/works/${b.id}`}>Set the planned number of chapters for the progress bar</Link>
        )}
        {b.drafting > 0 && <span>{b.drafting} on the translator’s desk</span>}
        {ahead > 0 && <span>{ahead} still ahead</span>}
        {b.sections > 0 && <span>{b.sections} before/after the chapters</span>}
      </div>

      {saved && <p className={a.notice} style={{ marginTop: 16 }}>Saved. The site updates within a minute.</p>}

      <div className={l.filters} style={{ marginTop: 18 }} role="navigation" aria-label="Show">
        {filters.map((f) => {
          const n = chapters.filter(f.test).length;
          if (f.key !== "all" && !n) return null;
          return (
            <Link
              key={f.key}
              href={f.key === "all" ? here : `${here}?show=${f.key}`}
              className={f.key === filter.key ? l.chipOn : l.chip}
              aria-current={f.key === filter.key ? "page" : undefined}
            >
              {f.label} <span className={l.chipCount}>{n}</span>
            </Link>
          );
        })}
      </div>
      <form className={a.search}>
        {show !== "all" && <input type="hidden" name="show" value={show} />}
        <input type="search" name="q" defaultValue={q} placeholder="Find a chapter: a number or words of its title" aria-label="Find a chapter" />
        <button type="submit" className={a.secondary}>
          Find
        </button>
      </form>

      {groups.map((g) => (
        <section key={g.key}>
          {(groups.length > 1 || g.key !== "chapters") && <h2 className={l.group}>{g.title}</h2>}
          <ChapterRows rows={g.rows} hasFeed={b.hasFeed} producing={b.producing} readable={b.readable && b.published} />
        </section>
      ))}
      {groups.length === 0 && (
        <ul className={l.rows}>
          <li className={l.emptyRow}>
            {chapters.length ? "No chapter matches." : "No chapters yet."}{" "}
            {chapters.length ? <Link href={here}>Show all</Link> : <Link href={`/admin/chapters/new?work=${b.id}`}>Add the first</Link>}
          </li>
        </ul>
      )}
    </>
  );
}
