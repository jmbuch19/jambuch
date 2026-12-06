import Link from "next/link";
import type { BookSummary } from "@/lib/admin-library";
import { guNumber } from "@/lib/library";
import a from "../../../admin.module.css";
import l from "../library.module.css";

// The top of every page of one book in the admin: cover, title, links, "+ Add chapter", and the tabs
// (docs/admin-ui-plan.md, phases 1 and 3).
export default function BookHead({
  book: b,
  next,
  active,
}: {
  book: BookSummary;
  next: number;
  active: "chapters" | "listening" | "podcast";
}) {
  const base = `/admin/library/${encodeURIComponent(b.key)}`;
  const tabs = [
    { key: "chapters", label: "Chapters", href: base },
    { key: "listening", label: "Listening", href: `${base}/listening` },
    ...(b.hasFeed ? [{ key: "podcast", label: "Podcast", href: `${base}/podcast` }] : []),
  ];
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

      <nav className={l.tabs} aria-label="This book">
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} className={t.key === active ? l.tabOn : l.tab} aria-current={t.key === active ? "page" : undefined}>
            {t.label}
          </Link>
        ))}
        <Link href={`/admin/works/${b.id}`} className={l.tab}>
          Book details
        </Link>
      </nav>
    </>
  );
}
