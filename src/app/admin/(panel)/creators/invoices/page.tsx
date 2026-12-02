import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { adminClient } from "@/lib/supabase-admin";
import { EXPORT_LUT_NUMBER, SAC_CODE, SUPPLIER } from "@/config/gst";
import { rupees, stateName } from "@/lib/gst";
import { isNil, returnsCsv, totals, type RetCreditNote, type RetInvoice } from "@/lib/creators/gst-returns";
import a from "../../../admin.module.css";

// GST invoices and credit notes, by month (owner, 1 Dec 2026), with the month's figures for GSTR-1 and GSTR-3B as a
// CSV. Test documents (Razorpay test keys) are shown only on request and never in the CSV.
export const dynamic = "force-dynamic";

const thisMonth = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 7);
const monthEnd = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
};
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ month?: string; test?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : thisMonth();
  const showTest = sp.test === "1";
  const from = `${month}-01`;
  const to = monthEnd(month);
  const db = adminClient();
  const [{ data: inv }, { data: cn }] = await Promise.all([
    db.from("creator_invoices").select("*").gte("invoice_date", from).lte("invoice_date", to).order("seq"),
    db.from("creator_credit_notes").select("*, creator_invoices!inner(number, invoice_date)").gte("note_date", from).lte("note_date", to).order("seq"),
  ]);
  const all = (inv ?? []) as (RetInvoice & { id: number; test: boolean; order_ref: string; request_id: string | null; emailed_at: string | null })[];
  const allCn = ((cn ?? []) as (Omit<RetCreditNote, "against" | "against_date"> & { id: number; test: boolean; reason: string; creator_invoices: { number: string; invoice_date: string } })[]).map((x) => ({
    ...x,
    against: x.creator_invoices.number,
    against_date: x.creator_invoices.invoice_date,
  }));
  const real = all.filter((x) => !x.test);
  const realCn = allCn.filter((x) => !x.test);
  const shown = showTest ? all : real;
  const shownCn = showTest ? allCn : realCn;
  const t = totals(real, realCn);
  const nil = isNil(real, realCn);
  const csv = returnsCsv(monthName(month), real, realCn);
  const csvHref = `data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + csv)}`;
  const testCount = all.length - real.length + allCn.length - realCn.length;

  const prev = (() => {
    const [y, m] = month.split("-").map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  })();
  const next = (() => {
    const [y, m] = month.split("-").map(Number);
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  })();
  const q = (m: string) => `/admin/creators/invoices?month=${m}${showTest ? "&test=1" : ""}`;

  return (
    <>
      <p className={a.crumb}>
        <Link href="/admin/creators">← Creator’s Space</Link>
      </p>
      <h1 className={a.title}>GST invoices and credit notes</h1>
      <p className={a.intro}>
        {SUPPLIER.trade_name} · GSTIN {SUPPLIER.gstin}. Every confirmed payment gets a tax invoice; every processed refund a
        credit note against it. Issued documents are never changed or deleted.
      </p>
      {!EXPORT_LUT_NUMBER && (
        <p className={a.mutedSmall} role="status" style={{ padding: "8px 12px", border: "1px solid #c98a2b", borderRadius: 6, background: "#fbf3dc" }}>
          <b>TODO: LUT not filed — exports carry IGST.</b> A customer outside India pays 18% IGST inside the same price until the
          LUT number is set in <code>src/config/gst.ts</code>.
        </p>
      )}
      {!SAC_CODE && (
        <p className={a.mutedSmall} role="status" style={{ padding: "8px 12px", border: "1px solid #c98a2b", borderRadius: 6, background: "#fbf3dc" }}>
          <b>TODO: SAC code to confirm with the CA.</b> Invoices print “To be confirmed” until it is set in <code>src/config/gst.ts</code>.
        </p>
      )}

      <p className={a.gapTop}>
        <Link href={q(prev)}>← {monthName(prev)}</Link> · <b>{monthName(month)}</b> · <Link href={q(next)}>{monthName(next)} →</Link> ·{" "}
        <Link href={`/admin/creators/invoices?month=${month}${showTest ? "" : "&test=1"}`}>{showTest ? "hide test documents" : `show test documents${testCount ? ` (${testCount})` : ""}`}</Link>
      </p>

      {nil ? (
        <p className={a.title} style={{ fontSize: 22 }}>
          Nil return: no invoices or credit notes in {monthName(month)}.
        </p>
      ) : (
        <p>
          {real.length} invoices, {realCn.length} credit notes. After credit notes: taxable ₹{rupees(t.net.taxable)} · CGST ₹{rupees(t.net.cgst)} ·
          SGST ₹{rupees(t.net.sgst)} · IGST ₹{rupees(t.net.igst)} · total ₹{rupees(t.net.total)}.
        </p>
      )}
      <p>
        <a href={csvHref} download={`gst-returns-${month}.csv`}>
          <b>Export for GST returns</b>
        </a>{" "}
        <span className={a.mutedSmall}>(GSTR-1 sections and GSTR-3B totals for the month; a nil month says so)</span>
      </p>

      <h2 className={a.gapTop}>Invoices</h2>
      {shown.length === 0 ? (
        <p className={a.mutedSmall}>None.</p>
      ) : (
        <div className={a.tableWrap}>
          <table className={a.table}>
            <thead>
              <tr>
                <th>Number</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Place of supply</th>
                <th>Taxable ₹</th>
                <th>CGST ₹</th>
                <th>SGST ₹</th>
                <th>IGST ₹</th>
                <th>Total ₹</th>
                <th>Emailed</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id}>
                  <td>
                    <a href={`/api/creators/invoice/invoice/${x.id}`}>{x.number}</a>
                    {x.test && " (test)"}
                    {x.request_id && (
                      <>
                        {" "}
                        · <Link href={`/admin/creators/${x.request_id}`}>#{x.order_ref}</Link>
                      </>
                    )}
                  </td>
                  <td>{x.invoice_date}</td>
                  <td>
                    {x.customer.name}
                    {x.customer.gstin ? ` · ${x.customer.gstin}` : ""}
                  </td>
                  <td>{stateName(x.place_of_supply)}</td>
                  <td>{rupees(x.taxable_paise)}</td>
                  <td>{rupees(x.cgst_paise)}</td>
                  <td>{rupees(x.sgst_paise)}</td>
                  <td>{rupees(x.igst_paise)}</td>
                  <td>{rupees(x.total_paise)}</td>
                  <td>{x.emailed_at ? "yes" : "not yet"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className={a.gapTop}>Credit notes</h2>
      {shownCn.length === 0 ? (
        <p className={a.mutedSmall}>None.</p>
      ) : (
        <div className={a.tableWrap}>
          <table className={a.table}>
            <thead>
              <tr>
                <th>Number</th>
                <th>Date</th>
                <th>Against</th>
                <th>Customer</th>
                <th>Reason</th>
                <th>Taxable ₹</th>
                <th>Tax ₹</th>
                <th>Total ₹</th>
              </tr>
            </thead>
            <tbody>
              {shownCn.map((x) => (
                <tr key={x.id}>
                  <td>
                    <a href={`/api/creators/invoice/credit_note/${x.id}`}>{x.number}</a>
                    {x.test && " (test)"}
                  </td>
                  <td>{x.note_date}</td>
                  <td>{x.against}</td>
                  <td>{x.customer.name}</td>
                  <td>{x.reason}</td>
                  <td>{rupees(x.taxable_paise)}</td>
                  <td>{rupees(x.cgst_paise + x.sgst_paise + x.igst_paise)}</td>
                  <td>{rupees(x.total_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
