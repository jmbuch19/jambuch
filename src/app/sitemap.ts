import type { MetadataRoute } from "next";
import { entryPath } from "@/lib/book-sections";
import { publicClient } from "@/lib/supabase";
import { adminClient } from "@/lib/supabase-admin";

// /sitemap.xml: every public page, so search engines and AI agents can find the library's
// chapters, Courtyard series and open projects without crawling link by link.
// Only what a visitor can open is listed: chapters are read with the public client (row-level
// security hides books whose rights are pending), series and projects with the same filters
// as their pages. Private links (invites, confirmations, reports) are never listed.

export const revalidate = 3600;

const BASE = "https://jambuch.in";

const STATIC: { path: string; priority: number }[] = [
  { path: "/", priority: 1 },
  { path: "/creators", priority: 0.9 },
  { path: "/creators/film", priority: 0.8 },
  { path: "/creators/projects", priority: 0.8 },
  { path: "/courtyard", priority: 0.8 },
  { path: "/creators/faq", priority: 0.6 },
  { path: "/creators/terms", priority: 0.3 },
  { path: "/creators/privacy", priority: 0.3 },
  { path: "/creators/projects/terms", priority: 0.3 },
  { path: "/install", priority: 0.2 },
];

type Row = { id: string; number: number | null; section: string | null; work_id: string };

async function library(): Promise<MetadataRoute.Sitemap> {
  const db = publicClient();
  const { data: works } = await db.from("works").select("id, slug").returns<{ id: string; slug: string }[]>();
  if (!works?.length) return [];
  const { data: chapters } = await db
    .from("chapters")
    .select("id, number, section, work_id")
    .eq("status", "ready")
    .in("work_id", works.map((w) => w.id))
    .returns<Row[]>();
  const slugOf = new Map(works.map((w) => [w.id, w.slug]));
  return [
    ...works.map((w) => ({ url: `${BASE}/library/${w.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...(chapters ?? []).map((c) => ({ url: `${BASE}${entryPath(slugOf.get(c.work_id)!, c)}`, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}

async function courtyardSeries(): Promise<MetadataRoute.Sitemap> {
  const { data } = await adminClient()
    .from("courtyard_series")
    .select("slug")
    .in("status", ["active", "paused", "ended"])
    .is("deleted_at", null);
  return (data ?? []).map((s) => ({ url: `${BASE}/courtyard/series/${s.slug}`, changeFrequency: "weekly" as const, priority: 0.5 }));
}

async function openProjects(): Promise<MetadataRoute.Sitemap> {
  const { data } = await adminClient().from("open_projects").select("slug").in("status", ["listed", "making", "published"]);
  return (data ?? []).map((p) => ({ url: `${BASE}/creators/projects/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.5 }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // One part failing (say the database is briefly unreachable) still leaves the rest listed.
  const parts = await Promise.allSettled([library(), courtyardSeries(), openProjects()]);
  return [
    ...STATIC.map((s) => ({ url: `${BASE}${s.path}`, priority: s.priority })),
    ...parts.flatMap((p) => (p.status === "fulfilled" ? p.value : [])),
  ];
}
