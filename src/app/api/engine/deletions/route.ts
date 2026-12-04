import { createHash, timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase-admin";

// The deletion feed for the engine (owner, 4 Dec 2026: "No manual delete is required from anywhere").
// The daily job deletes a creator's files on R2 and marks the request files_purged_at. The engine (home PC now, the
// cloud worker later) reads this list once a day and deletes its own copies of those orders: the working folder and
// the client prefix in the engine's backup bucket. Order ids and dates only: no names, emails or story text.
// The engine holds ENGINE_FEED_TOKEN, a token for this list only, never the database key.

export const dynamic = "force-dynamic";

const same = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
};

export async function GET(request: Request) {
  const token = process.env.ENGINE_FEED_TOKEN;
  const sent = (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!token || token.length < 32 || !sent || !same(sent, token)) return new Response("Unauthorized", { status: 401 });

  // The last 60 days by default, so a PC that was off for weeks still catches up.
  const days = Math.min(Math.max(Number(new URL(request.url).searchParams.get("days")) || 60, 1), 365);
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const { data, error } = await adminClient()
    .from("creator_requests")
    .select("id, files_purged_at")
    .gte("files_purged_at", since)
    .order("files_purged_at", { ascending: true })
    .limit(5000);
  if (error) return Response.json({ error: "not available" }, { status: 500 });
  return Response.json({ since, deleted: (data ?? []).map((r) => ({ id: r.id, deleted_at: r.files_purged_at })) });
}
