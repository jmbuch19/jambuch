// Open projects (owner, 2 Dec 2026): public-domain stories a writer picks and makes with Saathi, free, published on
// our YouTube channel with the writer's credit beside the author's. One project per login, first come first served;
// a claim lapses 14 days after it was picked if the writer has sent nothing (a reminder on day 10).
// Tables: supabase/migrations/20261203000000_open_projects.sql. Design: https://claude.ai/artifact/W86Kh9hkH8briafwhDNwkb

import "server-only";
import { adminClient } from "@/lib/supabase-admin";

// 2026-12-04.1: later versions (full pictures, AI clips, a film) may use the director's work; 15% of YouTube income
// for 3 years, quarterly from ₹500, subject to TDS and a PAN; the work is kept; 3 months, an episode a day.
export const OPEN_TERMS_VERSION = "2026-12-04.1";
export const CLAIM_DAYS = 14; // to make a start
export const REMIND_DAY = 10;
export const MAX_FILES = 40; // recordings per claim
export const MAX_TEXT = 60_000; // characters of an adapted or translated text

export { PARTS, creditLine, isPart, type Part } from "./open-parts";
import type { Part } from "./open-parts";

export type Project = {
  id: string;
  slug: string;
  lang: "gu" | "hi" | "en";
  title: string;
  author: string;
  author_years: string | null;
  first_published: string;
  genre: string;
  minutes: number | null;
  chars: number | null;
  pitch: string;
  about: string | null;
  rights: Record<string, unknown>;
  presets: Presets;
  status: "prep" | "listed" | "making" | "published" | "retired";
  youtube_url: string | null;
  sort: number;
  listed_at: string | null;
  premiere_at: string | null;
};
// What the home PC sends for a project (its presets.json); every part optional until it arrives.
// The home PC's reply of 2 Dec 2026 added: `status` (draft → approved → listed: the admin can list a project only once
// the home PC has approved it), and `rights`, copied from its source.md, so the page and the credits need no asking.
// (Its direction.mjs, the engine direction for our default telling, stays on the home PC.)
export type Presets = {
  status?: "draft" | "approved" | "listed";
  rights?: {
    author_died?: number;
    first_published?: string; // "તણખા, 1926"
    first_published_year?: number;
    wikisource_url?: string;
    edition?: string; // which printed edition the Wikisource scan is
    translator?: string; // for a translation: the translator's name
    translator_died?: number;
  };
  segments?: { title: string; mood?: string; music?: string; sounds?: string }[];
  // Episodes as lists of segment numbers (1-based), each one director session; none given: one episode.
  episodes?: { title?: string; scenes?: number[]; minutes?: number }[];
  credit_estimate?: number;
  characters?: { name: string; manner?: string }[];
  pronunciation?: boolean;
  pictures?: string;
  source?: string;
};
// The rights as the home PC recorded them, else as first entered.
export function rightsOf(pj: Pick<Project, "rights" | "presets" | "first_published">) {
  const r = pj.presets?.rights ?? {};
  const died = Number(r.author_died ?? pj.rights?.author_died) || null;
  const year = Number(r.first_published_year ?? pj.rights?.first_published_year) || null;
  const url = typeof r.wikisource_url === "string" && /^https:\/\/[a-z-]+\.wikisource\.org\//.test(r.wikisource_url) ? r.wikisource_url : null;
  return { died, year, firstPublished: r.first_published || pj.first_published, url, edition: r.edition || null, translator: r.translator || (typeof pj.rights?.translator === "string" ? pj.rights.translator : null) };
}
// A project may go on the board once the home PC has approved its groundwork.
export const groundworkApproved = (pj: Pick<Project, "presets">) => pj.presets?.status === "approved" || pj.presets?.status === "listed";
export type Claim = {
  id: number;
  project_id: string;
  user_id: string;
  email: string;
  first_name: string;
  show_name: boolean;
  parts: Part[];
  state: "active" | "released" | "expired" | "making" | "published";
  claimed_at: string;
  started_at: string | null;
  last_activity_at: string;
  reminded_at: string | null;
  sent: Sent[];
  direction_notes: string | null;
  credit_name: string | null;
  episodes_sent: Record<string, string>;
  welcomed_at: string | null;
  published_at: string | null;
  deliverables: Deliverable[];
  invited_at: string | null;
  pool_month: string | null;
  reserved_credits: number | null;
  used_credits: number | null;
};
// The director's own copy (owner, 4 Dec 2026): the finished audio, video and clips, kept for them.
export type Deliverable = { kind: "audio" | "video" | "clip"; key: string; name: string; bytes: number; at: string };
export type Sent = { kind: "audio" | "text"; key: string; name: string; part: Part; bytes?: number; chars?: number; at: string };

const PROJECT_FIELDS = "id, slug, lang, title, author, author_years, first_published, genre, minutes, chars, pitch, about, rights, presets, status, youtube_url, sort, listed_at, premiere_at";
const CLAIM_FIELDS = "id, project_id, user_id, email, first_name, show_name, parts, state, claimed_at, started_at, last_activity_at, reminded_at, sent, direction_notes, credit_name, episodes_sent, welcomed_at, published_at, deliverables, invited_at, pool_month, reserved_credits, used_credits";
const LIVE = ["active", "making"];

// The date the claim lapses if nothing has been sent (claimed + 14 days).
export const lapsesAt = (c: Pick<Claim, "claimed_at">) => new Date(Date.parse(c.claimed_at) + CLAIM_DAYS * 86400_000);
export const daysLeft = (c: Pick<Claim, "claimed_at">, now = Date.now()) => Math.max(0, Math.ceil((lapsesAt(c).getTime() - now) / 86400_000));
export const indiaDate = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

// What a visitor may see of a claim: the first name only if the writer allowed it.
export const shownName = (c: Pick<Claim, "first_name" | "show_name">) => (c.show_name ? c.first_name : "a writer");

export type BoardItem = Project & { board: "open" | "picked" | "making" | "published"; by: string | null; since: string | null; until: string | null };

// The board: listed, in-the-studio and published projects, each with its live (or published) claim.
export async function boardProjects(): Promise<BoardItem[]> {
  const db = adminClient();
  const { data: projects } = await db.from("open_projects").select(PROJECT_FIELDS).in("status", ["listed", "making", "published"]).order("sort");
  const ids = (projects ?? []).map((p) => p.id);
  const { data: claims } = ids.length
    ? await db.from("open_project_claims").select(CLAIM_FIELDS).in("project_id", ids).in("state", [...LIVE, "published"])
    : { data: [] };
  return ((projects ?? []) as Project[]).map((p) => {
    const c = ((claims ?? []) as Claim[]).find((x) => x.project_id === p.id && (p.status === "published" ? x.state === "published" : LIVE.includes(x.state)));
    const board: BoardItem["board"] = p.status === "published" ? "published" : p.status === "making" || c?.state === "making" ? "making" : c ? "picked" : "open";
    return {
      ...p,
      board,
      by: c ? shownName(c) : null,
      since: c ? indiaDate(c.claimed_at) : null,
      until: c && c.state === "active" && !c.started_at ? indiaDate(lapsesAt(c)) : null,
    };
  });
}

export async function projectBySlug(slug: string): Promise<Project | null> {
  const { data } = await adminClient().from("open_projects").select(PROJECT_FIELDS).eq("slug", slug).neq("status", "prep").maybeSingle();
  return (data as Project | null) ?? null;
}

// The writer's live claim, if any.
export async function myClaim(userId: string): Promise<Claim | null> {
  const { data } = await adminClient().from("open_project_claims").select(CLAIM_FIELDS).eq("user_id", userId).in("state", LIVE).maybeSingle();
  return (data as Claim | null) ?? null;
}

// The live claim on a project, if any.
export async function claimOn(projectId: string): Promise<Claim | null> {
  const { data } = await adminClient().from("open_project_claims").select(CLAIM_FIELDS).eq("project_id", projectId).in("state", LIVE).maybeSingle();
  return (data as Claim | null) ?? null;
}

export const claimFields = CLAIM_FIELDS;
export const projectFields = PROJECT_FIELDS;
