import type { BookSummary } from "@/lib/admin-library";
import l from "./library.module.css";

// The progress bar readers see on the book page: ready, on the desk, still ahead.
export default function ProgressBar({ book }: { book: BookSummary }) {
  const ahead = Math.max(0, book.total - book.ready - book.drafting);
  // Without a planned total the bar would look finished after one chapter, so it waits for the total.
  if (!book.total || !book.totalPlanned) return null;
  return (
    <div className={l.bar} role="img" aria-label={`${book.ready} of ${book.total} chapters ready`}>
      <span className={l.ready} style={{ flexGrow: book.ready }} />
      <span className={l.drafting} style={{ flexGrow: book.drafting }} />
      <span style={{ flexGrow: ahead }} />
    </div>
  );
}
