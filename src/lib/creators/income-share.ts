// The director's share of YouTube income (owner, 4 Dec 2026): 15% of what YouTube pays us for every version that uses
// their work, for 3 years from that version's publishing, paid each quarter once it reaches ₹500 (less is carried to
// the next quarter), after TDS. Quarters follow India's financial year: Q1 = April–June … Q4 = January–March.
// Pure arithmetic; the numbers are in src/config/open-projects.ts.

import { INCOME_SHARE } from "@/config/open-projects";

const r2 = (n: number) => Math.round(n * 100) / 100;

// "2026-12" → "2026-Q3" (the financial year 2026-27 starts in April 2026).
export function quarterOf(month: string) {
  const [y, m] = month.split("-").map(Number);
  const fy = m >= 4 ? y : y - 1;
  const q = m >= 4 ? Math.floor((m - 4) / 3) + 1 : 4;
  return `${fy}-Q${q}`;
}
export function monthsOf(quarter: string) {
  const [fy, q] = [Number(quarter.slice(0, 4)), Number(quarter.slice(-1))];
  const first = q === 4 ? 1 : 4 + (q - 1) * 3;
  const year = q === 4 ? fy + 1 : fy;
  return [0, 1, 2].map((i) => `${year}-${String(first + i).padStart(2, "0")}`);
}
export const quarterName = (quarter: string) => {
  const ms = monthsOf(quarter);
  const name = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
  const fy = Number(quarter.slice(0, 4));
  return `${name(ms[0])}–${name(ms[2])} ${ms[2].slice(0, 4)} (Q${quarter.slice(-1)} of ${fy}-${String((fy + 1) % 100).padStart(2, "0")})`;
};
export const previousQuarter = (quarter: string) => {
  const fy = Number(quarter.slice(0, 4));
  const q = Number(quarter.slice(-1));
  return q === 1 ? `${fy - 1}-Q4` : `${fy}-Q${q - 1}`;
};

// Inside a video's share window: from its publishing month to the month its 3 years end.
export const shareUntil = (publishedOn: string) => {
  const d = new Date(`${publishedOn}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + INCOME_SHARE.years);
  return d.toISOString().slice(0, 10);
};
const inWindow = (month: string, publishedOn: string, until: string) => month >= publishedOn.slice(0, 7) && `${month}-01` < until;

export type IncomeLine = { video_id: number; title: string; version: string; month: string; income_inr: number; published_on: string; share_until: string };
export type Statement = {
  lines: (IncomeLine & { share_inr: number; counted: boolean })[];
  earned: number;
  carriedIn: number;
  gross: number;
  status: "carried" | "due" | "held";
  heldWhy: string | null;
  tdsPercent: number | null;
  tds: number;
  tdsNote: string | null; // in plain words, when the TDS isn't simply the rate on this quarter's amount
  net: number;
};

// What was already paid (or is due) to this person in earlier quarters of the same financial year.
export type YearSoFar = { gross: number; tds: number };
export const fyOf = (quarter: string) => quarter.slice(0, 4);

export function statement(
  lines: IncomeLine[],
  carriedIn: number,
  payee: { pan: boolean; bank: boolean },
  yearSoFar: YearSoFar = { gross: 0, tds: 0 },
  rates = INCOME_SHARE,
): Statement {
  const out = lines.map((l) => {
    const counted = inWindow(l.month, l.published_on, l.share_until);
    return { ...l, counted, share_inr: counted ? r2((l.income_inr * rates.percent) / 100) : 0 };
  });
  const earned = r2(out.reduce((a, l) => a + l.share_inr, 0));
  const gross = r2(earned + carriedIn);
  const base = { lines: out, earned, carriedIn: r2(carriedIn), gross };
  if (gross < rates.minPayoutInr) return { ...base, status: "carried", heldWhy: null, tdsPercent: null, tds: 0, tdsNote: null, net: 0 };
  const tdsPercent = payee.pan ? rates.tdsPercentWithPan : rates.tdsPercentWithoutPan;
  if (tdsPercent === null) return { ...base, status: "held", heldWhy: "Waiting for the tax rate (TDS) to be confirmed by our CA.", tdsPercent: null, tds: 0, tdsNote: null, net: 0 };
  const rs = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  let tds: number;
  let tdsNote: string | null = null;
  if (!payee.pan) {
    tds = r2((gross * tdsPercent) / 100);
    tdsNote = `Without a PAN the law asks for ${tdsPercent}%.`;
  } else {
    const yearTotal = r2(yearSoFar.gross + gross);
    if (yearTotal <= rates.tdsThresholdPerYearInr) {
      tds = 0;
      tdsNote = `No TDS: your payments this financial year (${rs(yearTotal)}) are within ${rs(rates.tdsThresholdPerYearInr)}.`;
    } else {
      // The whole year's amount is taxed once it crosses; what was already deducted is taken off. Never more than
      // this quarter's amount: anything left is caught up next quarter.
      const owed = r2((yearTotal * tdsPercent) / 100 - yearSoFar.tds);
      tds = Math.min(Math.max(owed, 0), gross);
      if (yearSoFar.gross > 0 && yearSoFar.tds < r2((yearSoFar.gross * tdsPercent) / 100))
        tdsNote = `Your payments this financial year crossed ${rs(rates.tdsThresholdPerYearInr)}, so TDS of ${tdsPercent}% applies to the whole year's ${rs(yearTotal)}, less ${rs(yearSoFar.tds)} already deducted.${owed > gross ? " The rest is deducted next quarter." : ""}`;
    }
  }
  const net = r2(gross - tds);
  if (!payee.bank) return { ...base, status: "held", heldWhy: "Waiting for your bank account details.", tdsPercent, tds, tdsNote, net };
  return { ...base, status: "due", heldWhy: null, tdsPercent, tds, tdsNote, net };
}

// What is carried into a quarter: the last quarter's gross if it was carried, or held (not paid yet).
export const carriedFrom = (prev: { status: string; gross_inr: number } | null) => (prev && (prev.status === "carried" || prev.status === "held") ? Number(prev.gross_inr) : 0);

export const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const ACCOUNT = /^[0-9]{9,18}$/;
