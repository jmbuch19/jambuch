import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLibrary, type BookSummary } from "@/lib/admin-library";
import { TABLES } from "@/lib/admin-tables";
import { TRASH_MS } from "@/lib/trash";
import { WAITING_ON_ME } from "@/lib/invites";

// The admin's Today page (docs/admin-ui-plan.md phase 4, 6 Dec 2026): what needs Jaydeep, each with one button,
// most pressing first. Counts that need nothing done are not listed.

export type TodayItem = { tone: "urgent" | "todo"; text: string; href: string; action: string };

const DAY = 24 * 60 * 60 * 1000;
const WARN_DAYS = 3; // how long before the Trash's 30 days run out Today mentions it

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
  // Items the daily job will delete for good within WARN_DAYS: their 30 days in the Trash are nearly over.
  const now = Date.now();
  const soon = new Date(now - TRASH_MS + WARN_DAYS * DAY).toISOString();
  const [library, badges, details, lateLetters, leaving] = await Promise.all([
    loadLibrary(db),
    loadBadges(db),
    db.from("works").select("id, description").is("deleted_at", null),
    // Permission letters more than 30 days late (Creator's Space, 8 Dec 2026).
    count(
      db
        .from("creator_requests")
        .select("*", { count: "exact", head: true })
        .not("permission_due_at", "is", null)
        .is("permission_received_at", null)
        .not("state", "in", "(refused,withdrawn)")
        .lt("permission_due_at", new Date(now).toISOString()),
    ),
    Promise.all(
      TABLES.filter((t) => t.canDelete).map((t) =>
        count(db.from(t.table).select("*", { count: "exact", head: true }).not("deleted_at", "is", null).lt("deleted_at", soon)),
      ),
    ),
  ]);
  const described = new Set(
    ((details.data ?? []) as { id: string; description: string | null }[]).filter((w) => w.description?.trim()).map((w) => w.id),
  );
  const leavingTrash = leaving.reduce((sum, k) => sum + k, 0);
  const books = library.map((x) => x.book);
  const items: TodayItem[] = [];
  const name = (b: BookSummary) => b.titleGu ?? b.title;
  const page = (b: BookSummary, show?: string) => `/admin/library/${encodeURIComponent(b.key)}${show ? `?show=${show}` : ""}`;
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

  if (badges.creators)
    items.push({ tone: "urgent", text: `Creator’s Space: ${n(badges.creators, "request needs", "requests need")} your eye`, href: "/admin/creators", action: "Open" });
  if (lateLetters)
    items.push({ tone: "urgent", text: `Creator’s Space: ${n(lateLetters, "permission letter is", "permission letters are")} more than 30 days late`, href: "/admin/creators", action: "Open" });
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
    if (b.spotifyNotOnSite)
      items.push({ tone: "todo", text: `${name(b)}: ${n(b.spotifyNotOnSite, "episode is", "episodes are")} on Spotify but not on the site`, href: page(b, "spotify"), action: "See" });
    if (b.spotifyMissing)
      items.push({ tone: "todo", text: `${name(b)}: ${n(b.spotifyMissing, "chapter on the site has", "chapters on the site have")} no Spotify episode link`, href: page(b, "spotify"), action: "See" });
    if (b.published && !b.coverUrl)
      items.push({ tone: "todo", text: `${name(b)}: needs a cover`, href: `/admin/works/${b.id}`, action: "Add" });
    // Checked only when the details query worked, so a failed query never claims every description is missing.
    if (b.published && !details.error && !described.has(b.id))
      items.push({ tone: "todo", text: `${name(b)}: needs a description`, href: `/admin/works/${b.id}`, action: "Add" });
    // A book with chapters but no planned total shows no progress bar (readers can't see how far along it is).
    if (b.published && b.readable && b.totalPlanned == null && b.total > 0)
      items.push({ tone: "todo", text: `${name(b)}: how many chapters or parts in all? (no progress bar until it is set)`, href: `/admin/works/${b.id}`, action: "Set" });
  }
  if (leavingTrash)
    items.push({
      tone: "todo",
      text: `Trash: ${n(leavingTrash, "item is", "items are")} deleted for good within ${WARN_DAYS} days`,
      href: "/admin/trash",
      action: "Look",
    });
  if (badges.ideas) items.push({ tone: "todo", text: `${n(badges.ideas, "new idea", "new ideas")} in the inbox`, href: "/admin/ideas", action: "Read" });
  return { items, books, badges };
}
