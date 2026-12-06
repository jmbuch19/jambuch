import Link from "next/link";
import type { BookSummary } from "@/lib/admin-library";
import ProgressBar from "./progress-bar";
import l from "./library.module.css";

const RIGHTS: Record<string, string> = {
  public_domain: "Public domain",
  granted: "Rights granted",
  permission_pending: "Permission pending",
};


// One book on "Chapters, book by book" and on Today: cover, title, progress and what needs doing.
export default function BookCard({ book: b }: { book: BookSummary }) {
  return (
    <Link href={`/admin/library/${encodeURIComponent(b.key)}`} className={l.card}>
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
  );
}
