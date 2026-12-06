import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLibrary, type BookSummary } from "@/lib/admin-library";
import { WAITING_ON_ME } from "@/lib/invites";

// The admin's Today page (docs/admin-ui-plan.md phase 4, 6 Dec 2026): what needs Jaydeep, each with one button,
// most pressing first. Counts that need nothing done are not listed.

export type TodayItem = { tone: "urgent" | "todo"; text: string; href: string; action: string };

const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

// The small numbers the menu shows beside Ideas, Courtyard and Creator's Space.
export async function loadBadges(db: SupabaseClient) {
  const [ideas, courtyard, creators] = await Promise.all([
    count(db.from("ideas").select("*", { count: "exact", head: true }).eq("is_read", false).is("deleted_at", null)),
    count(db.from("courtyard_invites").select("*", { count: "exact", head: true }).in("stage", WAITING_ON_ME).is("deleted_at", null)),
    count(db.from("creator_requests").select("*", { count: "exact", head: true }).eq("state", "needs_human")),
  ]);
  return { ideas, courtyard, creators };
}
export type Badges = Awaited<ReturnType<typeof loadBadges>>;

export async function loadToday(db: SupabaseClient): Promise<{ items: TodayItem[]; books: BookSummary[]; badges: Badges }> {
  const [library, badges] = await Promise.all([loadLibrary(db), loadBadges(db)]);
  const books = library.map((x) => x.book);
  const items: TodayItem[] = [];
  const name = (b: BookSummary) => b.titleGu ?? b.title;
  const page = (b: BookSummary, show?: string) => `/admin/library/${encodeURIComponent(b.key)}${show ? `?show=${show}` : ""}`;
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

  if (badges.creators)
    items.push({ tone: "urgent", text: `Creator’s Space: ${n(badges.creators, "request needs", "requests need")} your eye`, href: "/admin/creators", action: "Open" });
  if (badges.courtyard)
    items.push({ tone: "urgent", text: `Courtyard: ${n(badges.courtyard, "invite is", "invites are")} waiting on you`, href: "/admin/courtyard", action: "Open" });
  for (const b of books) {
    if (b.readyNoText)
      items.push({ tone: "urgent", text: `${name(b)}: ${n(b.readyNoText, "chapter is", "chapters are")} marked ready but has no text`, href: page(b, "ready"), action: "Fix" });
    if (b.audioOutdated)
      items.push({ tone: "todo", text: `${name(b)}: ${n(b.audioOutdated, "audio play is", "audio plays are")} out of date (the text changed)`, href: page(b, "audio"), action: "See" });
    const missing = b.audioNeedsWork - b.audioOutdated;
    if (missing > 0)
      items.push({ tone: "todo", text: `${name(b)}: ${n(missing, "ready chapter has", "ready chapters have")} no audio play yet`, href: page(b, "audio"), action: "See" });
    if (b.published && !b.coverUrl)
      items.push({ tone: "todo", text: `${name(b)}: needs a cover`, href: `/admin/works/${b.id}`, action: "Add" });
  }
  if (badges.ideas) items.push({ tone: "todo", text: `${n(badges.ideas, "new idea", "new ideas")} in the inbox`, href: "/admin/ideas", action: "Read" });
  return { items, books, badges };
}
