import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { loadAdminBook } from "@/lib/admin-library";
import { nextChapterNumber } from "@/lib/chapter-numbers";
import BookHead from "../book-head";
import PodcastBody from "../../../podcast/body";

export const metadata = { title: "Podcast · Admin · jambuch.in" };
export const dynamic = "force-dynamic";

// The Ramayana's Podcast tab (the only book with a feed so far): the same tools as /admin/podcast.
export default async function BookPodcast({ params }: { params: Promise<{ book: string }> }) {
  const { book: key } = await params;
  const { db } = await requireAdmin();
  const found = await loadAdminBook(db, decodeURIComponent(key));
  if (!found || !found.book.hasFeed) notFound();
  const { book, chapters } = found;
  const next = nextChapterNumber(chapters.filter((c) => c.number != null).map((c) => c.number as number));
  return (
    <>
      <BookHead book={book} next={next} active="podcast" />
      <PodcastBody />
    </>
  );
}
