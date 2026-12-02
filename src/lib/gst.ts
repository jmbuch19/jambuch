// GST arithmetic and checks for invoices (rates and supplier details: src/config/gst.ts). Pure functions, no I/O.

import { EXPORT_LUT_NUMBER, GST_RATE, SUPPLIER } from "@/config/gst";

// States and union territories by GST state code (25 Daman and Diu is merged into 26). "96" is a place of supply
// outside India (GSTR-1 "Other countries").
export const STATES: { code: string; name: string }[] = [
  { code: "35", name: "Andaman and Nicobar Islands" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "18", name: "Assam" },
  { code: "10", name: "Bihar" },
  { code: "04", name: "Chandigarh" },
  { code: "22", name: "Chhattisgarh" },
  { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
  { code: "07", name: "Delhi" },
  { code: "30", name: "Goa" },
  { code: "24", name: "Gujarat" },
  { code: "06", name: "Haryana" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "01", name: "Jammu and Kashmir" },
  { code: "20", name: "Jharkhand" },
  { code: "29", name: "Karnataka" },
  { code: "32", name: "Kerala" },
  { code: "38", name: "Ladakh" },
  { code: "31", name: "Lakshadweep" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "27", name: "Maharashtra" },
  { code: "14", name: "Manipur" },
  { code: "17", name: "Meghalaya" },
  { code: "15", name: "Mizoram" },
  { code: "13", name: "Nagaland" },
  { code: "21", name: "Odisha" },
  { code: "34", name: "Puducherry" },
  { code: "03", name: "Punjab" },
  { code: "08", name: "Rajasthan" },
  { code: "11", name: "Sikkim" },
  { code: "33", name: "Tamil Nadu" },
  { code: "36", name: "Telangana" },
  { code: "16", name: "Tripura" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "05", name: "Uttarakhand" },
  { code: "19", name: "West Bengal" },
];
export const OUTSIDE_INDIA = { code: "96", name: "Outside India" };
export const stateName = (code: string) => (code === OUTSIDE_INDIA.code ? OUTSIDE_INDIA.name : STATES.find((s) => s.code === code)?.name ?? "");
export const isStateCode = (code: string) => code === OUTSIDE_INDIA.code || STATES.some((s) => s.code === code);

// ---------------------------------------------------------------- GSTIN

const GSTIN_SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const B36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// The 15th character is a check digit over the first 14 (base 36, weights 1 and 2 in turn).
export function gstinCheckChar(first14: string) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = B36.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return B36[(36 - (sum % 36)) % 36];
}

export function checkGstin(raw: string): { ok: true; gstin: string; state: string } | { ok: false; why: string } {
  const g = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (g.length !== 15) return { ok: false, why: "A GSTIN has 15 characters." };
  if (!GSTIN_SHAPE.test(g)) return { ok: false, why: "This doesn't look like a GSTIN (for example 24ABCDE1234F1Z5)." };
  if (!STATES.some((s) => s.code === g.slice(0, 2))) return { ok: false, why: "The first two digits are not an Indian state code." };
  if (gstinCheckChar(g.slice(0, 14)) !== g[14]) return { ok: false, why: "This GSTIN's check digit doesn't match. Please check it for a typing mistake." };
  return { ok: true, gstin: g, state: g.slice(0, 2) };
}

// ---------------------------------------------------------------- the tax inside a price

export type TaxKind = "intra" | "inter" | "export_igst" | "export_lut";
export type TaxSplit = {
  kind: TaxKind;
  total_paise: number; // exactly what Razorpay charged
  taxable_paise: number;
  rate: number; // per cent (0 for an export under LUT)
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
};

// Place of supply = the billing state. Gujarat: CGST + SGST; another state: IGST; outside India: IGST while no LUT is
// filed, zero-rated once it is. Rounded to the paisa so that taxable + tax = total exactly.
export function splitTax(totalPaise: number, placeOfSupply: string, lut: string | null = EXPORT_LUT_NUMBER): TaxSplit {
  const total = Math.round(totalPaise);
  const outside = placeOfSupply === OUTSIDE_INDIA.code;
  if (outside && lut) return { kind: "export_lut", total_paise: total, taxable_paise: total, rate: 0, cgst_paise: 0, sgst_paise: 0, igst_paise: 0 };
  const taxable = Math.round((total * 100) / (100 + GST_RATE));
  const tax = total - taxable;
  if (placeOfSupply === SUPPLIER.state_code) {
    const cgst = Math.round(tax / 2);
    return { kind: "intra", total_paise: total, taxable_paise: taxable, rate: GST_RATE, cgst_paise: cgst, sgst_paise: tax - cgst, igst_paise: 0 };
  }
  return { kind: outside ? "export_igst" : "inter", total_paise: total, taxable_paise: taxable, rate: GST_RATE, cgst_paise: 0, sgst_paise: 0, igst_paise: tax };
}

// The same proportions for part of an invoice (a partial refund's credit note), totals exact again.
export function splitLike(partPaise: number, of: TaxSplit): TaxSplit {
  if (of.kind === "export_lut") return { ...of, total_paise: partPaise, taxable_paise: partPaise };
  const t = splitTax(partPaise, of.kind === "intra" ? SUPPLIER.state_code : of.kind === "export_igst" ? OUTSIDE_INDIA.code : "00", null);
  return { ...t, kind: of.kind };
}

// ---------------------------------------------------------------- numbers and words

// Financial year (India, 1 April – 31 March), by the India date: "2026-27".
export function financialYear(d = new Date()) {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}
// At most 16 characters (the GST rule for invoices and credit notes): "SS/2026-27/0001" (15); a credit note uses the
// short year, "SSCN/26-27/0001" (15), as "SSCN/2026-27/0001" would be 17. The database builds the same numbers.
export const documentNumber = (prefix: string, fy: string, n: number, shortYear = false) =>
  `${prefix}/${shortYear ? fy.slice(2) : fy}/${String(n).padStart(4, "0")}`;

export const rupees = (paise: number) => (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function under100(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ""}`;
}
function under1000(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? under100(r) : ""].filter(Boolean).join(" ");
}
// Indian grouping: crore, lakh, thousand.
function indianWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const thousand = Math.floor((n % 1e5) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${indianWords(crore)} Crore`);
  if (lakh) parts.push(`${under100(lakh)} Lakh`);
  if (thousand) parts.push(`${under100(thousand)} Thousand`);
  if (rest) parts.push(under1000(rest));
  return parts.join(" ");
}
// "Rupees One Thousand Ninety-Nine and Fifty Paise Only".
export function amountInWords(paise: number) {
  const r = Math.floor(paise / 100);
  const p = paise % 100;
  return `Rupees ${indianWords(r)}${p ? ` and ${under100(p)} Paise` : ""} Only`;
}
