import "server-only";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { readPrivate, uploadPrivate } from "@/lib/r2";
import { CREDIT_NOTE_PREFIX, EXPORT_LUT_NUMBER, INVOICE_PREFIX, SAC_CODE, SUPPLIER, TEST_PREFIX } from "@/config/gst";
import { financialYear, rupees, splitLike, splitTax, type TaxKind, type TaxSplit } from "@/lib/gst";
import { makeDocPdf, type DocCustomer, type PdfDoc } from "./invoice-pdf";
import type { Billing } from "./billing";
import { STUDIO_FROM, STUDIO_SIGNATURE, studioReplyTo } from "./team";

// GST invoices and credit notes for Studio Saathi (owner, 1 Dec 2026). The rules (src/config/gst.ts, the migration
// 20261202000000_creator_gst_invoices.sql):
//   * an invoice only for a payment confirmed paid (signature checked AND Razorpay's own order shows the full amount
//     paid: orders.ts paymentPaid), issued at that one moment whichever of the checkout or the webhook comes first;
//     never when checkout starts; a duplicate payment that is refunded gets none (nothing was supplied);
//   * one per payment and one credit note per refund, numbered in the database in one locked step (no gaps);
//   * an issued document never changes; a refund gets a credit note against its invoice;
//   * PDFs in the private bucket under invoices/ (outside the request's folder, so the 7-day clean-up never touches
//     them), kept 8 years; emailed to the writer and downloadable from their page.
// Razorpay test keys: the TEST- series, marked test, never in the returns.

const PAY_WORDS: Record<string, string> = {
  sample: "sample (30-60 seconds), counted toward the order price",
  advance: "advance payment",
  final: "final payment",
};
const IST_DATE = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);
const orderRef = (requestId: string) => requestId.slice(0, 8).toUpperCase();
const pdfKey = (type: "invoice" | "credit_note", number: string) =>
  `invoices/${type === "invoice" ? "tax-invoices" : "credit-notes"}/${number.replace(/\//g, "_")}.pdf`;

function description(make: unknown, kind: string, ref: string) {
  // What was ordered, as the writer chose it (owner's check of invoice SS/2026-27/0001: a "single image" order is
  // not an illustrated video).
  const what = make === "audio" ? "audio narration" : make === "single" ? "audio narration with one picture" : "audio narration and illustrated video";
  return `Studio Saathi - ${what}, order #${ref}: ${PAY_WORDS[kind] ?? kind}`;
}

export type InvoiceRow = {
  id: number;
  number: string;
  test: boolean;
  invoice_date: string;
  razorpay_payment_id: string;
  request_id: string | null;
  user_id: string | null;
  order_ref: string;
  customer: DocCustomer;
  place_of_supply: string;
  tax_kind: TaxKind;
  sac: string | null;
  description: string;
  rate: number;
  total_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  lut: string | null;
  pdf_key: string | null;
  emailed_at: string | null;
};

// For a payment row now marked paid. Safe to call any number of times.
export async function issueInvoice(paymentRowId: number): Promise<{ ok: boolean; number?: string; message?: string }> {
  const db = adminClient();
  const { data: p } = await db
    .from("creator_payments")
    .select("id, request_id, user_id, kind, amount_paise, status, razorpay_payment_id, paid_at, live, voucher_codes, voucher_inr")
    .eq("id", paymentRowId)
    .maybeSingle();
  if (!p || p.status !== "paid" || !p.razorpay_payment_id) return { ok: false, message: "Not a confirmed payment." };
  if (p.paid_at && IST_DATE(new Date(p.paid_at)) < SUPPLIER.registered_from) return { ok: false, message: "Paid before the GST registration." };
  const { data: r } = await db.from("creator_requests").select("id, name, email, billing, answers").eq("id", p.request_id).maybeSingle();
  if (!r) return { ok: false, message: "Request not found." };
  const b = (r.billing ?? null) as Billing | null;
  // Billing is asked before payment; an older request without it is billed to the account name, state unknown → the
  // supplier's state is not assumed: it waits for the admin (the daily check lists it).
  if (!b?.state) return { ok: false, message: "No billing details on this request." };

  const when = p.paid_at ? new Date(p.paid_at) : new Date();
  const split: TaxSplit = splitTax(p.amount_paise, b.state);
  const ref = orderRef(r.id);
  const test = p.live !== true; // the keys that took the payment, not this server's
  const d = {
    fy: financialYear(when),
    test,
    invoice_date: IST_DATE(when),
    razorpay_payment_id: p.razorpay_payment_id,
    payment_id: p.id,
    request_id: r.id,
    user_id: p.user_id,
    order_ref: ref,
    customer: { name: b.name, email: r.email, address: b.address || undefined, state: b.state, gstin: b.gstin || undefined },
    place_of_supply: b.state,
    tax_kind: split.kind,
    sac: SAC_CODE,
    // A voucher is a discount agreed before the payment: the taxable value is what was paid, and the invoice says so.
    description:
      description((r.answers as Record<string, unknown> | null)?.make, p.kind, ref) +
      (p.voucher_inr ? ` (after a discount of Rs ${p.voucher_inr} - Open-projects voucher ${(p.voucher_codes ?? []).join(", ")})` : ""),
    rate: split.rate,
    total_paise: split.total_paise,
    taxable_paise: split.taxable_paise,
    cgst_paise: split.cgst_paise,
    sgst_paise: split.sgst_paise,
    igst_paise: split.igst_paise,
    lut: split.kind === "export_lut" ? EXPORT_LUT_NUMBER : null,
  };
  const { data: inv, error } = await db.rpc("creator_create_invoice", { d, prefix: `${test ? TEST_PREFIX : ""}${INVOICE_PREFIX}` });
  if (error || !inv) {
    console.error("creators: invoice not issued for payment", p.id, error?.message);
    return { ok: false, message: error?.message ?? "Invoice not issued." };
  }
  await deliver("invoice", inv as InvoiceRow);
  return { ok: true, number: (inv as InvoiceRow).number };
}

// For a refund Razorpay has processed. The credit note copies the invoice's tax split, in proportion for a part refund.
export async function issueCreditNote(refundRowId: number): Promise<{ ok: boolean; number?: string; message?: string }> {
  const db = adminClient();
  const { data: rf } = await db
    .from("creator_refunds")
    .select("id, payment_id, request_id, razorpay_payment_id, razorpay_refund_id, amount_paise, reason, note, status, processed_at")
    .eq("id", refundRowId)
    .maybeSingle();
  if (!rf || rf.status !== "processed" || !rf.razorpay_refund_id) return { ok: false, message: "Not a processed refund." };
  // A duplicate payment never had an invoice: its refund needs no credit note.
  const { data: inv } = await db.from("creator_invoices").select("*").eq("razorpay_payment_id", rf.razorpay_payment_id).maybeSingle();
  if (!inv) return { ok: true, message: "No invoice for this payment (none was issued), so no credit note." };
  const i = inv as InvoiceRow;
  const part = splitLike(rf.amount_paise, {
    kind: i.tax_kind,
    total_paise: i.total_paise,
    taxable_paise: i.taxable_paise,
    rate: i.rate,
    cgst_paise: i.cgst_paise,
    sgst_paise: i.sgst_paise,
    igst_paise: i.igst_paise,
  });
  const when = rf.processed_at ? new Date(rf.processed_at) : new Date();
  const reasons: Record<string, string> = {
    sample_not_delivered: "Refund: the sample was not delivered in time",
    duplicate_payment: "Refund: duplicate payment",
    our_mistake: "Refund: our mistake",
    goodwill: "Refund: goodwill",
    dispute_settled: "Refund: dispute settled",
    other: "Refund",
  };
  const d = {
    fy: financialYear(when),
    test: i.test,
    note_date: IST_DATE(when),
    invoice_id: i.id,
    refund_id: rf.id,
    razorpay_refund_id: rf.razorpay_refund_id,
    request_id: i.request_id,
    user_id: i.user_id,
    reason: reasons[rf.reason] ?? "Refund",
    customer: i.customer,
    place_of_supply: i.place_of_supply,
    tax_kind: i.tax_kind,
    rate: i.rate,
    total_paise: part.total_paise,
    taxable_paise: part.taxable_paise,
    cgst_paise: part.cgst_paise,
    sgst_paise: part.sgst_paise,
    igst_paise: part.igst_paise,
  };
  const { data: cn, error } = await db.rpc("creator_create_credit_note", { d, prefix: `${i.test ? TEST_PREFIX : ""}${CREDIT_NOTE_PREFIX}` });
  if (error || !cn) {
    console.error("creators: credit note not issued for refund", rf.id, error?.message);
    return { ok: false, message: error?.message ?? "Credit note not issued." };
  }
  await deliver("credit_note", cn as CreditNoteRow, i);
  return { ok: true, number: (cn as CreditNoteRow).number };
}

type CreditNoteRow = Omit<InvoiceRow, "invoice_date" | "razorpay_payment_id" | "order_ref" | "sac" | "description" | "lut"> & {
  note_date: string;
  razorpay_refund_id: string;
  reason: string;
  invoice_id: number;
};

export function pdfDocOf(type: "invoice", row: InvoiceRow): PdfDoc;
export function pdfDocOf(type: "credit_note", row: CreditNoteRow, against: InvoiceRow): PdfDoc;
export function pdfDocOf(type: "invoice" | "credit_note", row: InvoiceRow | CreditNoteRow, against?: InvoiceRow): PdfDoc {
  if (type === "invoice") {
    const i = row as InvoiceRow;
    return { type, number: i.number, date: i.invoice_date, test: i.test, order_ref: i.order_ref, payment_ref: i.razorpay_payment_id, customer: i.customer, place_of_supply: i.place_of_supply, tax_kind: i.tax_kind, sac: i.sac, description: i.description, rate: Number(i.rate), total_paise: i.total_paise, taxable_paise: i.taxable_paise, cgst_paise: i.cgst_paise, sgst_paise: i.sgst_paise, igst_paise: i.igst_paise, lut: i.lut };
  }
  const c = row as CreditNoteRow;
  const a = against!;
  return { type, number: c.number, date: c.note_date, test: c.test, order_ref: a.order_ref, payment_ref: c.razorpay_refund_id, customer: c.customer, place_of_supply: c.place_of_supply, tax_kind: c.tax_kind, sac: a.sac, description: `Credit against ${a.description}`, rate: Number(c.rate), total_paise: c.total_paise, taxable_paise: c.taxable_paise, cgst_paise: c.cgst_paise, sgst_paise: c.sgst_paise, igst_paise: c.igst_paise, against: { number: a.number, date: a.invoice_date }, reason: c.reason };
}

// Make the PDF (once), store it privately, email it (once). A failure is retried by the daily check.
async function deliver(type: "invoice", row: InvoiceRow): Promise<void>;
async function deliver(type: "credit_note", row: CreditNoteRow, against: InvoiceRow): Promise<void>;
async function deliver(type: "invoice" | "credit_note", row: InvoiceRow | CreditNoteRow, against?: InvoiceRow) {
  const db = adminClient();
  const table = type === "invoice" ? "creator_invoices" : "creator_credit_notes";
  try {
    let bytes: Uint8Array;
    let key = row.pdf_key;
    if (key) bytes = await readPrivate(key.replace(/^r2-private:/, ""));
    else {
      bytes = await makeDocPdf(type === "invoice" ? pdfDocOf("invoice", row as InvoiceRow) : pdfDocOf("credit_note", row as CreditNoteRow, against!));
      const k = pdfKey(type, row.number);
      key = await uploadPrivate(k, bytes.slice().buffer as ArrayBuffer, "application/pdf");
      await db.from(table).update({ pdf_key: key }).eq("id", row.id);
    }
    if (row.emailed_at || !row.customer.email) return;
    const name = type === "invoice" ? "tax invoice" : "credit note";
    const sent = await sendEmail({
      to: row.customer.email,
      subject: `${row.test ? "[TEST] " : ""}Studio Saathi: your ${name} ${row.number}`,
      text: [
        `Dear ${row.customer.name},`,
        "",
        type === "invoice"
          ? `Thank you for your payment of Rs. ${rupees(row.total_paise)}. Your GST tax invoice ${row.number} is attached.`
          : `We have refunded Rs. ${rupees(row.total_paise)}. Credit note ${row.number}, against invoice ${against?.number}, is attached.`,
        "You can also download it any time from your page: https://jambuch.in/creators/start",
        "",
        ...STUDIO_SIGNATURE,
      ].join("\n"),
      replyTo: studioReplyTo(),
      from: STUDIO_FROM,
      attachments: [{ filename: `${row.number.replace(/\//g, "-")}.pdf`, content: bytes }],
    });
    if (sent) await db.from(table).update({ emailed_at: new Date().toISOString() }).eq("id", row.id);
  } catch (e) {
    console.error(`creators: ${type} ${row.number} PDF or email failed`, e instanceof Error ? e.message : e);
  }
}

// The PDF for download (the writer's own, or the admin's). Made again from the row if the stored copy is missing.
export async function documentPdf(type: "invoice" | "credit_note", id: number): Promise<{ bytes: Uint8Array; number: string; user_id: string | null } | null> {
  const db = adminClient();
  if (type === "invoice") {
    const { data } = await db.from("creator_invoices").select("*").eq("id", id).maybeSingle();
    if (!data) return null;
    const i = data as InvoiceRow;
    const bytes = i.pdf_key ? await readPrivate(i.pdf_key.replace(/^r2-private:/, "")).catch(() => null) : null;
    return { bytes: bytes ?? (await makeDocPdf(pdfDocOf("invoice", i))), number: i.number, user_id: i.user_id };
  }
  const { data } = await db.from("creator_credit_notes").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  const c = data as CreditNoteRow;
  const { data: a } = await db.from("creator_invoices").select("*").eq("id", c.invoice_id).single();
  const bytes = c.pdf_key ? await readPrivate(c.pdf_key.replace(/^r2-private:/, "")).catch(() => null) : null;
  return { bytes: bytes ?? (await makeDocPdf(pdfDocOf("credit_note", c, a as InvoiceRow))), number: c.number, user_id: c.user_id };
}

// Daily: a confirmed payment without an invoice, a processed refund without a credit note, or a document whose PDF or
// email failed is completed now. Returns counts, and the payments that wait for billing details.
export async function completeDocuments() {
  const db = adminClient();
  const out = { invoices: 0, credit_notes: 0, redelivered: 0, waiting_billing: [] as string[] };
  const { data: pays } = await db
    .from("creator_payments")
    .select("id, request_id")
    .eq("status", "paid")
    .gte("paid_at", `${SUPPLIER.registered_from}T00:00:00+05:30`)
    .limit(500);
  const { data: have } = await db.from("creator_invoices").select("payment_id").not("payment_id", "is", null).limit(5000);
  const invoiced = new Set((have ?? []).map((x) => x.payment_id));
  for (const p of pays ?? []) {
    if (invoiced.has(p.id)) continue;
    // A duplicate payment refunded in full is not a supply.
    const { data: dup } = await db.from("creator_refunds").select("id").eq("payment_id", p.id).eq("reason", "duplicate_payment").limit(1);
    if (dup?.length) continue;
    const r = await issueInvoice(p.id);
    if (r.ok) out.invoices++;
    else if (r.message?.startsWith("No billing")) out.waiting_billing.push(p.request_id);
  }
  const { data: refunds } = await db.from("creator_refunds").select("id").eq("status", "processed").limit(500);
  const { data: noted } = await db.from("creator_credit_notes").select("refund_id").not("refund_id", "is", null).limit(5000);
  const done = new Set((noted ?? []).map((x) => x.refund_id));
  for (const rf of refunds ?? []) if (!done.has(rf.id) && (await issueCreditNote(rf.id)).number) out.credit_notes++;
  const { data: pending } = await db.from("creator_invoices").select("*").or("pdf_key.is.null,emailed_at.is.null").limit(100);
  for (const i of (pending ?? []) as InvoiceRow[]) {
    await deliver("invoice", i);
    out.redelivered++;
  }
  const { data: pendingCn } = await db.from("creator_credit_notes").select("*").or("pdf_key.is.null,emailed_at.is.null").limit(100);
  for (const c of (pendingCn ?? []) as CreditNoteRow[]) {
    const { data: a } = await db.from("creator_invoices").select("*").eq("id", c.invoice_id).single();
    if (a) await deliver("credit_note", c, a as InvoiceRow);
    out.redelivered++;
  }
  return out;
}
