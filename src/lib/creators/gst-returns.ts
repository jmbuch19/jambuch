// A month's figures for GSTR-1 and GSTR-3B (owner, 1 Dec 2026), from the issued invoices and credit notes. Pure.
// Sections: B2B invoice-wise, B2C large (inter-state, over ₹1 lakh) invoice-wise, B2C small per state and rate,
// exports, credit notes (registered / unregistered), the SAC summary, documents issued, and the 3B totals.
// Test documents are never passed in. A month with nothing issued is a nil return.

import { SAC_CODE, SAC_PLACEHOLDER } from "@/config/gst";
import { stateName } from "@/lib/gst";

type Customer = { name: string; state: string; gstin?: string };
export type RetInvoice = {
  number: string;
  invoice_date: string;
  customer: Customer;
  place_of_supply: string;
  tax_kind: string;
  rate: number;
  total_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  lut: string | null;
  sac: string | null;
};
export type RetCreditNote = Omit<RetInvoice, "invoice_date" | "lut" | "sac"> & { note_date: string; against: string; against_date: string };

const B2CL_ABOVE_PAISE = 100_000 * 100; // inter-state B2C invoices above ₹1 lakh are reported invoice-wise
const r = (paise: number) => (paise / 100).toFixed(2);
const cell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const pos = (code: string) => `${code}-${stateName(code)}`;
const isExport = (k: string) => k === "export_igst" || k === "export_lut";

export function isNil(inv: RetInvoice[], cn: RetCreditNote[]) {
  return inv.length === 0 && cn.length === 0;
}

export function totals(inv: RetInvoice[], cn: RetCreditNote[]) {
  const sum = (xs: { taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number; total_paise: number }[]) =>
    xs.reduce((t, x) => ({ taxable: t.taxable + x.taxable_paise, cgst: t.cgst + x.cgst_paise, sgst: t.sgst + x.sgst_paise, igst: t.igst + x.igst_paise, total: t.total + x.total_paise }), { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
  const out = sum(inv);
  const back = sum(cn);
  return {
    invoices: out,
    credit_notes: back,
    net: { taxable: out.taxable - back.taxable, cgst: out.cgst - back.cgst, sgst: out.sgst - back.sgst, igst: out.igst - back.igst, total: out.total - back.total },
    zero_rated_taxable: inv.filter((x) => x.tax_kind === "export_lut").reduce((t, x) => t + x.taxable_paise, 0),
  };
}

// The CSV, one block per section with its own header row; a block with no rows says "none".
export function returnsCsv(month: string, inv: RetInvoice[], cn: RetCreditNote[]): string {
  const out: string[][] = [];
  const block = (title: string, head: string[], rows: (string | number)[][]) => {
    out.push([`# ${title}`], head, ...(rows.length ? rows.map((x) => x.map(String)) : [["none"]]), []);
  };
  out.push([`GST returns figures for ${month}`], [isNil(inv, cn) ? "NIL RETURN: no invoices or credit notes issued this month" : `${inv.length} invoices, ${cn.length} credit notes`], []);

  const b2b = inv.filter((x) => x.customer.gstin && !isExport(x.tax_kind));
  block("B2B invoices (GSTR-1 table 4A)", ["GSTIN of recipient", "Receiver name", "Invoice number", "Invoice date", "Invoice value", "Place of supply", "Reverse charge", "Rate", "Taxable value", "IGST", "CGST", "SGST"],
    b2b.map((x) => [x.customer.gstin!, x.customer.name, x.number, x.invoice_date, r(x.total_paise), pos(x.place_of_supply), "N", x.rate, r(x.taxable_paise), r(x.igst_paise), r(x.cgst_paise), r(x.sgst_paise)]));

  const b2c = inv.filter((x) => !x.customer.gstin && !isExport(x.tax_kind));
  const b2cl = b2c.filter((x) => x.tax_kind === "inter" && x.total_paise > B2CL_ABOVE_PAISE);
  block("B2C large invoices (GSTR-1 table 5)", ["Invoice number", "Invoice date", "Invoice value", "Place of supply", "Rate", "Taxable value", "IGST"],
    b2cl.map((x) => [x.number, x.invoice_date, r(x.total_paise), pos(x.place_of_supply), x.rate, r(x.taxable_paise), r(x.igst_paise)]));

  const small = new Map<string, { pos: string; rate: number; type: string; taxable: number; igst: number; cgst: number; sgst: number }>();
  for (const x of b2c.filter((y) => !b2cl.includes(y))) {
    const k = `${x.place_of_supply}|${x.rate}`;
    const t = small.get(k) ?? { pos: x.place_of_supply, rate: x.rate, type: x.tax_kind === "intra" ? "Intra-state" : "Inter-state", taxable: 0, igst: 0, cgst: 0, sgst: 0 };
    t.taxable += x.taxable_paise;
    t.igst += x.igst_paise;
    t.cgst += x.cgst_paise;
    t.sgst += x.sgst_paise;
    small.set(k, t);
  }
  block("B2C small, per state and rate (GSTR-1 table 7)", ["Type", "Place of supply", "Rate", "Taxable value", "IGST", "CGST", "SGST"],
    [...small.values()].sort((a, b) => a.pos.localeCompare(b.pos)).map((t) => [t.type, pos(t.pos), t.rate, r(t.taxable), r(t.igst), r(t.cgst), r(t.sgst)]));

  block("Exports (GSTR-1 table 6A)", ["Export type", "Invoice number", "Invoice date", "Invoice value", "Rate", "Taxable value", "IGST"],
    inv.filter((x) => isExport(x.tax_kind)).map((x) => [x.tax_kind === "export_lut" ? "WOPAY (under LUT)" : "WPAY (with IGST)", x.number, x.invoice_date, r(x.total_paise), x.rate, r(x.taxable_paise), r(x.igst_paise)]));

  const cnRow = (x: RetCreditNote) => [x.number, x.note_date, x.against, x.against_date, r(x.total_paise), pos(x.place_of_supply), x.rate, r(x.taxable_paise), r(x.igst_paise), r(x.cgst_paise), r(x.sgst_paise)];
  const cnHead = ["Note number", "Note date", "Original invoice", "Original invoice date", "Note value", "Place of supply", "Rate", "Taxable value", "IGST", "CGST", "SGST"];
  block("Credit notes to registered customers (GSTR-1 table 9B, CDNR)", ["GSTIN of recipient", "Receiver name", ...cnHead],
    cn.filter((x) => x.customer.gstin).map((x) => [x.customer.gstin!, x.customer.name, ...cnRow(x)]));
  block("Credit notes to unregistered customers (GSTR-1 table 9B, CDNUR)", ["Type", ...cnHead],
    cn.filter((x) => !x.customer.gstin).map((x) => [isExport(x.tax_kind) ? (x.tax_kind === "export_lut" ? "EXPWOP" : "EXPWP") : "B2CL/B2CS", ...cnRow(x)]));

  const bySac = new Map<string, { taxable: number; igst: number; cgst: number; sgst: number; total: number; n: number }>();
  for (const x of inv) {
    const k = x.sac ?? SAC_CODE ?? SAC_PLACEHOLDER;
    const t = bySac.get(k) ?? { taxable: 0, igst: 0, cgst: 0, sgst: 0, total: 0, n: 0 };
    t.taxable += x.taxable_paise;
    t.igst += x.igst_paise;
    t.cgst += x.cgst_paise;
    t.sgst += x.sgst_paise;
    t.total += x.total_paise;
    t.n++;
    bySac.set(k, t);
  }
  block("SAC summary (GSTR-1 table 12; invoices only)", ["SAC", "Description", "UQC", "Total quantity", "Total value", "Taxable value", "IGST", "CGST", "SGST"],
    [...bySac.entries()].map(([k, t]) => [k, "Studio Saathi services", "NA", t.n, r(t.total), r(t.taxable), r(t.igst), r(t.cgst), r(t.sgst)]));

  const range = (xs: { number: string }[]) => (xs.length ? [xs.map((x) => x.number).sort()[0], xs.map((x) => x.number).sort().at(-1)!, xs.length] : null);
  const ri = range(inv);
  const rc = range(cn);
  block("Documents issued (GSTR-1 table 13)", ["Nature of document", "From", "To", "Total issued", "Cancelled"],
    [...(ri ? [["Invoices for outward supply", ri[0], ri[1], ri[2], 0]] : []), ...(rc ? [["Credit notes", rc[0], rc[1], rc[2], 0]] : [])]);

  const t = totals(inv, cn);
  block("GSTR-3B table 3.1 (outward supplies, after credit notes)", ["Line", "Taxable value", "IGST", "CGST", "SGST"], [
    ["(a) Taxable supplies (other than zero-rated)", r(t.net.taxable - t.zero_rated_taxable), r(t.net.igst), r(t.net.cgst), r(t.net.sgst)],
    ["(b) Zero-rated supplies (exports under LUT)", r(t.zero_rated_taxable), "0.00", "0.00", "0.00"],
  ]);
  const interB2c = new Map<string, { taxable: number; igst: number }>();
  for (const x of inv.filter((y) => !y.customer.gstin && (y.tax_kind === "inter" || y.tax_kind === "export_igst"))) {
    const v = interB2c.get(x.place_of_supply) ?? { taxable: 0, igst: 0 };
    v.taxable += x.taxable_paise;
    v.igst += x.igst_paise;
    interB2c.set(x.place_of_supply, v);
  }
  block("GSTR-3B table 3.2 (inter-state supplies to unregistered persons)", ["Place of supply", "Taxable value", "IGST"],
    [...interB2c.entries()].map(([k, v]) => [pos(k), r(v.taxable), r(v.igst)]));

  return out.map((row) => row.map(cell).join(",")).join("\n");
}
