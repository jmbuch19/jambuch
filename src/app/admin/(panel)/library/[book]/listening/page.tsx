import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { loadAdminBook } from "@/lib/admin-library";
import { nextChapterNumber } from "@/lib/chapter-numbers";
import BookHead from "../book-head";
import AudioAdmin from "../../../audio/audio-admin";
import { loadAudio } from "../../../audio/load";

export const metadata = { title: "Listening · Admin · jambuch.in" };

// One book's Listening tab: its chapters' read-aloud voices and audio plays (admin plan phase 3).
export default async function BookListening({ params }: { params: Promise<{ book: string }> }) {
  const { book: key } = await params;
  const { db } = await requireAdmin();
  const found = await loadAdminBook(db, decodeURIComponent(key));
  if (!found) notFound();
  const { book, chapters } = found;
  const audio = await loadAudio(db);
  const mine = audio.books.filter((b) => b.id === book.id);
  const next = nextChapterNumber(chapters.filter((c) => c.number != null).map((c) => c.number as number));
  return (
    <>
      <BookHead book={book} next={next} active="listening" />
      {mine.length ? (
        <AudioAdmin {...audio} books={mine} scoped />
      ) : (
        <p>No chapter of this book is ready and on the site yet, so there is nothing to listen to.</p>
      )}
    </>
  );
}
