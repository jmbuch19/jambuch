import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { loadLibrary } from "@/lib/admin-library";
import BookCard from "./book-card";
import a from "../../admin.module.css";
import l from "./library.module.css";

export const metadata = { title: "Chapters · Admin · jambuch.in" };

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
          <BookCard key={b.id} book={b} />
        ))}
      </div>
      {!error && books.length === 0 && <p className={a.intro}>No books yet. Add the first one.</p>}
      <p className={a.intro} style={{ marginTop: 24 }}>
        <Link href="/admin/chapters?all=1">All chapters of every book, as one table →</Link>
      </p>
    </>
  );
}
