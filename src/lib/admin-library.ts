import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { productionHash } from "@/lib/audio";
import { bookOrder, entryLabel, entryPath } from "@/lib/book-sections";
import { guNumber, paragraphs } from "@/lib/library";
import { WORK_SLUG } from "@/lib/podcast";

// The admin's Library (6 Dec 2026, docs/admin-ui-plan.md phase 1): each book with everything about its chapters in
// one place, instead of one long Chapters table for every book.

export type AudioState = "current" | "outdated" | "paused" | "none";
export type AdminChapter = {
  id: string;
  label: string; // "૬૫" or "Preface"
  number: number | null;
  section: string | null;
  title: string;
  titleOriginal: string | null;
  status: "ready" | "drafting" | "later";
  expected: string | null;
  published: boolean;
  paragraphs: number;
  audio: AudioState;
  audioMinutes: number | null;
  episode: boolean | null; // in the podcast feed; null when the book has no feed
  spotifyEpisode: string | null; // its Spotify episode link, typed in by hand (books without a feed)
  readerPath: string;
  updatedAt: string | null;
};
export type AdminBook = {
  id: string;
  slug: string | null; // a book may not have its own web address yet
  key: string; // the admin page's address: the slug, or the id when there is none
  title: string;
  titleGu: string | null;
  coverUrl: string | null;
  rights: string;
  readable: boolean;
  published: boolean;
  totalPlanned: number | null;
  hasFeed: boolean;
  spotifyUrl: string | null;
  youtubeUrl: string | null;
};
export type BookSummary = AdminBook & {
  producing: boolean; // at least one chapter has an audio play: the book is being made as audio
  total: number; // chapters planned or added, whichever is more
  ready: number;
  drafting: number;
  hidden: number;
  audioCurrent: number;
  audioNeedsWork: number; // outdated, or ready text without an audio play
  audioOutdated: number; // an audio play whose text has changed since
  readyNoText: number; // marked ready, but the text is empty
  // Books whose Spotify show is uploaded by hand (a show link, no feed): a ready chapter readers can see with no
  // episode link yet, and an episode link on a chapter readers can't see yet.
  spotifyMissing: number;
  spotifyNotOnSite: number;
  sections: number;
};

type WorkRow = {
  id: string;
  slug: string | null;
  title: string;
  title_gu: string | null;
  cover_url: string | null;
  rights_status: string;
  readable: boolean;
  published: boolean;
  total_chapters: number | null;
  spotify_url: string | null;
  youtube_url: string | null;
};

const toBook = (w: WorkRow): AdminBook => ({
  id: w.id,
  slug: w.slug,
  key: w.slug || w.id,
  title: w.title,
  titleGu: w.title_gu,
  coverUrl: w.cover_url,
  rights: w.rights_status,
  readable: w.readable,
  published: w.published,
  totalPlanned: w.total_chapters,
  hasFeed: w.slug === WORK_SLUG,
  spotifyUrl: w.spotify_url,
  youtubeUrl: w.youtube_url,
});

const WORK_COLS =
  "id, slug, title, title_gu, cover_url, rights_status, readable, published, total_chapters, sort_order, spotify_url, youtube_url";

async function chaptersFor(db: SupabaseClient, books: AdminBook[]) {
  const ids = books.map((b) => b.id);
  if (!ids.length) return new Map<string, AdminChapter[]>();
  const { data: rows, error } = await db
    .from("chapters")
    .select("id, work_id, number, section, title, title_original, status, expected, published, body, updated_at, spotify_episode_url")
    .in("work_id", ids)
    .is("deleted_at", null);
  if (error) throw new Error(error.message);
  const chapterIds = (rows ?? []).map((r) => r.id as string);
  const [audioRes, episodesRes] = await Promise.all([
    chapterIds.length
      ? db.from("chapter_audio").select("chapter_id, text_hash, duration_ms, paused").eq("voice", "play").in("chapter_id", chapterIds)
      : Promise.resolve({ data: [], error: null }),
    db.from("podcast_episodes").select("chapter_id, included"),
  ]);
  const plays = new Map((audioRes.data ?? []).map((a) => [a.chapter_id as string, a]));
  const episodes = new Map((episodesRes.data ?? []).map((e) => [e.chapter_id as string, !!e.included]));
  const bySlug = new Map(books.map((b) => [b.id, b]));

  const out = new Map<string, AdminChapter[]>();
  for (const b of books) {
    const mine = bookOrder((rows ?? []).filter((r) => r.work_id === b.id) as (Record<string, unknown> & {
      id: string;
      number: number | null;
      section: string | null;
    })[]);
    out.set(
      b.id,
      mine.map((c) => {
        const body = (c.body as string | null) ?? null;
        const play = plays.get(c.id);
        const audio: AudioState = !play ? "none" : play.paused ? "paused" : play.text_hash === productionHash(body) ? "current" : "outdated";
        const book = bySlug.get(b.id)!;
        return {
          id: c.id,
          label: c.section ? entryLabel(c) : guNumber(c.number ?? 0),
          number: c.number,
          section: c.section,
          title: String(c.title ?? ""),
          titleOriginal: (c.title_original as string | null) ?? null,
          status: c.status as AdminChapter["status"],
          expected: (c.expected as string | null) ?? null,
          published: c.published === true,
          paragraphs: paragraphs(body).length,
          audio,
          audioMinutes: play?.duration_ms ? Math.max(1, Math.round(Number(play.duration_ms) / 60000)) : null,
          // The feed builds an episode for every chapter with an audio play unless it was taken out.
          episode: book.hasFeed ? (episodes.get(c.id) ?? !!play) && !!play : null,
          spotifyEpisode: ((c.spotify_episode_url as string | null) ?? "").trim() || null,
          readerPath: b.slug ? entryPath(b.slug, c) : "",
          updatedAt: (c.updated_at as string | null) ?? null,
        };
      }),
    );
  }
  return out;
}

export function summarise(book: AdminBook, chapters: AdminChapter[]): BookSummary {
  const numbered = chapters.filter((c) => !c.section);
  const producing = chapters.some((c) => c.audio !== "none");
  return {
    ...book,
    producing,
    total: Math.max(book.totalPlanned ?? 0, numbered.length, ...numbered.map((c) => c.number ?? 0)),
    ready: numbered.filter((c) => c.status === "ready").length,
    drafting: numbered.filter((c) => c.status === "drafting").length,
    hidden: chapters.filter((c) => !c.published).length,
    audioCurrent: chapters.filter((c) => c.audio === "current").length,
    audioNeedsWork: chapters.filter((c) => audioNeedsWork(c, producing)).length,
    audioOutdated: chapters.filter((c) => c.audio === "outdated").length,
    readyNoText: chapters.filter((c) => c.status === "ready" && c.paragraphs === 0).length,
    spotifyMissing: byHandSpotify(book) ? numbered.filter((c) => onSite(c) && !c.spotifyEpisode).length : 0,
    spotifyNotOnSite: byHandSpotify(book) ? chapters.filter((c) => c.spotifyEpisode && !onSite(c)).length : 0,
    sections: chapters.length - numbered.length,
  };
}

// A book with its own Spotify show and no podcast feed: its episodes are uploaded by hand, one per chapter or Part.
export const byHandSpotify = (b: AdminBook) => !!b.spotifyUrl && !b.hasFeed;
// What readers can see: ready, published, with text.
export const onSite = (c: AdminChapter) => c.status === "ready" && c.published && c.paragraphs > 0;

// A chapter whose audio play no longer matches its text, or (in a book being made as audio) a ready chapter with
// text and no play yet. A book with no audio plays at all is not nagged about audio.
export const audioNeedsWork = (c: AdminChapter, producing: boolean) =>
  c.audio === "outdated" || (producing && c.audio === "none" && c.status === "ready" && c.paragraphs > 0);

export async function loadLibrary(db: SupabaseClient): Promise<{ book: BookSummary; chapters: AdminChapter[] }[]> {
  const { data, error } = await db.from("works").select(WORK_COLS).is("deleted_at", null).order("sort_order").order("title");
  if (error) throw new Error(error.message);
  const books = ((data ?? []) as unknown as WorkRow[]).map(toBook);
  const chapters = await chaptersFor(db, books);
  return books.map((b) => ({ book: summarise(b, chapters.get(b.id) ?? []), chapters: chapters.get(b.id) ?? [] }));
}

export async function loadAdminBook(db: SupabaseClient, key: string) {
  const byId = /^[0-9a-f-]{36}$/i.test(key);
  const { data, error } = await db.from("works").select(WORK_COLS).eq(byId ? "id" : "slug", key).is("deleted_at", null).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const book = toBook(data as unknown as WorkRow);
  const chapters = (await chaptersFor(db, [book])).get(book.id) ?? [];
  return { book: summarise(book, chapters), chapters };
}
