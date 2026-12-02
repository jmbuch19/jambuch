import "server-only";
import { adminClient } from "@/lib/supabase-admin";
import { OPEN_PERSON, OPEN_POOL } from "@/config/open-projects";

// The monthly credits pool for Open projects, and fair shares between people (owner, 4 Dec 2026).

const LIVE = ["active", "making", "published"];
export const indiaMonth = (d = new Date()) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 7);
const nextMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
};
export const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

// Credits set aside and used, by pool month.
export async function poolMonths(from: string, count = 4) {
  const months: string[] = [from];
  while (months.length < count) months.push(nextMonth(months.at(-1)!));
  const { data } = await adminClient().from("open_project_claims").select("pool_month, reserved_credits, used_credits, state").in("pool_month", months).in("state", LIVE);
  return months.map((m) => {
    const rows = (data ?? []).filter((r) => r.pool_month === m);
    const reserved = rows.reduce((a, r) => a + (Number(r.reserved_credits) || 0), 0);
    const used = rows.reduce((a, r) => a + (Number(r.used_credits) || 0), 0);
    return { month: m, pool: OPEN_POOL.monthlyCredits, reserved, used, left: OPEN_POOL.monthlyCredits - reserved, projects: rows.length };
  });
}

// The first month (from this one) with room for the project's estimate.
export async function slotFor(estimate: number) {
  const months = await poolMonths(indiaMonth(), 7);
  return (months.find((m) => m.reserved + estimate <= m.pool) ?? months.at(-1)!).month;
}

// Why this person can't pick a new free project now (null: they can).
export async function personBlock(userId: string): Promise<string | null> {
  const db = adminClient();
  const month = indiaMonth();
  const start = new Date(`${month}-01T00:00:00+05:30`).toISOString();
  const { count } = await db.from("open_project_claims").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("claimed_at", start).in("state", ["active", "making", "published", "expired"]);
  if ((count ?? 0) >= OPEN_PERSON.newProjectsPerMonth) {
    return `You have picked your free project for ${monthName(month)}. You can pick another from 1 ${monthName(nextMonth(month))}.`;
  }
  const since = new Date(Date.now() - OPEN_PERSON.lapseWindowDays * 86400_000).toISOString();
  const { data: lapses } = await db.from("open_project_claims").select("ended_at").eq("user_id", userId).eq("state", "expired").gte("ended_at", since).order("ended_at", { ascending: false });
  if ((lapses ?? []).length >= OPEN_PERSON.lapsesBeforePause) {
    const until = new Date(Date.parse(lapses![0].ended_at as string) + OPEN_PERSON.pauseDays * 86400_000);
    if (until.getTime() > Date.now()) {
      return `Two of your projects went back to the board unstarted, so picking is paused until ${until.toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}. That keeps projects free for everyone.`;
    }
  }
  return null;
}

// Saathi's checks for one person today (India time), across their projects.
export async function checksToday(userId: string) {
  const db = adminClient();
  const { data: claims } = await db.from("open_project_claims").select("id").eq("user_id", userId);
  const ids = (claims ?? []).map((c) => c.id);
  if (!ids.length) return 0;
  const start = new Date(`${new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)}T00:00:00+05:30`).toISOString();
  const { count } = await db.from("open_project_takes").select("id", { count: "exact", head: true }).in("claim_id", ids).gte("created_at", start);
  return count ?? 0;
}
