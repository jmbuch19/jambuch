import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { loadLibrary } from "@/lib/admin-library";
import ProgressBar from "./progress-bar";
import a from "../../admin.module.css";
import l from "./library.module.css";

export const metadata = { title: "Chapters · Admin · jambuch.in" };

const RIGHTS: Record<string, string> = {
  public_domain: "Public domain",
  granted: "Rights granted",
  permission_pending: "Permission pending",
};

export default async function LibraryPage() {
  const { db } = await requireAdmin();
  let books: Awaited<ReturnType<typeof loadLibrary>> = [];
  let error: string | null = null;
  try {
    books = await loadLibrary(db);
  } catch (e) {
    error = (e as Error).message;
  }

  return (
    <>
      <div className={a.titleRow}>
        <h1 className={a.title}>Chapters, book by book</h1>
        <Link href="/admin/works/new" className={a.primary}>
          + New book
        </Link>
      </div>
      <p className={a.intro}>Each translation with its chapters, audio and episodes in one place. Open a book to work on it.</p>
      {error && <p className={a.error}>Could not load: {error}</p>}

      <div className={l.books}>
        {books.map(({ book: b }) => (
          <Link key={b.id} href={`/admin/library/${encodeURIComponent(b.key)}`} className={l.card}>
            {b.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.coverUrl} alt="" className={l.cover} />
            ) : (
              <span className={l.coverBlank}>no cover</span>
            )}
            <div>
              <h2 className={`gu ${l.cardTitle}`}>{b.titleGu ?? b.title}</h2>
              <p className={l.cardSub}>
                {b.titleGu ? `${b.title} · ` : ""}
                {RIGHTS[b.rights] ?? b.rights}
                {!b.published && " · hidden from the site"}
              </p>
              <ProgressBar book={b} />
              <div className={l.facts}>
                <span>
                  {b.totalPlanned ? `${b.ready} of ${b.total} ready` : `${b.ready} ready`}
                  {b.drafting ? ` · ${b.drafting} on the desk` : ""}
                </span>
                {b.audioCurrent > 0 && <span>{b.audioCurrent} with audio play</span>}
                {b.audioNeedsWork > 0 && <span className={l.attention}>{b.audioNeedsWork} audio to do</span>}
                {b.hidden > 0 && <span>{b.hidden} hidden</span>}
                {!b.coverUrl && <span className={l.attention}>needs a cover</span>}
              </div>
            </div>
          </Link>
        ))}
      </div>
      {!error && books.length === 0 && <p className={a.intro}>No books yet. Add the first one.</p>}
      <p className={a.intro} style={{ marginTop: 24 }}>
        <Link href="/admin/chapters?all=1">All chapters of every book, as one table →</Link>
      </p>
    </>
  );
}
