import type { SupabaseClient } from "@supabase/supabase-js";

// Small helpers shared by the admin's Readers and Listeners pages.

// Supabase returns at most 1,000 rows per request, so read in pages.
export async function allRows<T>(db: SupabaseClient, table: string, columns: string) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(columns).range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return rows;
  }
}

export function median(values: number[]) {
  if (values.length === 0) return null;
  const s = [...values].sort((x, y) => x - y);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function minutes(seconds: number | null) {
  if (seconds == null) return "—";
  if (seconds < 60) return "under 1 min";
  return `${Math.round(seconds / 60)} min`;
}

export const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");

// 754 → "12:34"
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Total time as "45 min" or "3.2 h".
export function hoursOrMinutes(seconds: number) {
  const hours = seconds / 3600;
  return hours < 1 ? `${Math.round(hours * 60)} min` : `${hours.toFixed(1)} h`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_MS = 5.5 * 60 * 60 * 1000;

// "9 Dec 2026", in IST.
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

// Monday 00:00 IST of the week an instant falls in, as an ISO string.
function weekStart(iso: string) {
  const t = new Date(Date.parse(iso) + IST_MS); // IST wall clock, read through the UTC getters
  const sinceMonday = (t.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() - sinceMonday) - IST_MS).toISOString();
}

export type WeekRow = {
  week: string;
  newPeople: number;
  opened: number;
  finished: number;
  peopleSoFar: number;
  finishedSoFar: number;
};

// Every week from the first row to this one (empty weeks included), newest first.
// Rows are one per browser per chapter. A person is "new" in the week of their first
// chapter; a chapter is "opened" in the week it was first opened and "finished" in the
// week it was finished. (Readers and Listeners, 9 Dec 2026.)
export function weekByWeek(rows: { reader_id: string; first_seen: string; finished_at: string | null }[]): WeekRow[] {
  if (rows.length === 0) return [];
  const firstOf = new Map<string, string>();
  for (const r of rows) {
    const prev = firstOf.get(r.reader_id);
    if (!prev || r.first_seen < prev) firstOf.set(r.reader_id, r.first_seen);
  }
  const bump = (m: Map<string, number>, iso: string) => {
    const w = weekStart(iso);
    m.set(w, (m.get(w) ?? 0) + 1);
  };
  const newPeople = new Map<string, number>();
  const opened = new Map<string, number>();
  const finished = new Map<string, number>();
  for (const iso of firstOf.values()) bump(newPeople, iso);
  for (const r of rows) {
    bump(opened, r.first_seen);
    if (r.finished_at) bump(finished, r.finished_at);
  }
  const first = Date.parse(weekStart([...firstOf.values()].reduce((m, x) => (x < m ? x : m))));
  const last = Date.parse(weekStart(new Date().toISOString()));
  const out: WeekRow[] = [];
  let peopleSoFar = 0;
  let finishedSoFar = 0;
  for (let w = first; w <= last; w += 7 * DAY_MS) {
    const week = new Date(w).toISOString();
    peopleSoFar += newPeople.get(week) ?? 0;
    finishedSoFar += finished.get(week) ?? 0;
    out.push({
      week,
      newPeople: newPeople.get(week) ?? 0,
      opened: opened.get(week) ?? 0,
      finished: finished.get(week) ?? 0,
      peopleSoFar,
      finishedSoFar,
    });
  }
  return out.reverse();
}
