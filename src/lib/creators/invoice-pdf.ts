// The GST invoice and credit note as a PDF (owner, 1 Dec 2026): English only, A4, the PDF's built-in Helvetica (no font
// files, so nothing to go missing). Every item the GST invoice rules need: supplier, number and date, customer, place of
// supply, SAC, taxable value, rate and tax, total in figures and words, reverse charge, "computer-generated".
// Pure: bytes in, bytes out; no I/O.

import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { SAC_PLACEHOLDER, SUPPLIER, SUPPLIER_LINE } from "@/config/gst";
import { amountInWords, rupees, stateName, type TaxKind } from "@/lib/gst";

export type DocCustomer = { name: string; email?: string; address?: string; state: string; gstin?: string };
export type PdfDoc = {
  type: "invoice" | "credit_note";
  number: string;
  date: string; // YYYY-MM-DD (India date)
  test: boolean;
  order_ref: string;
  payment_ref?: string; // Razorpay payment (invoice) or refund (credit note)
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
  lut?: string | null;
  against?: { number: string; date: string }; // credit note: the original invoice
  reason?: string; // credit note
};

// Helvetica covers Western European letters only (WinAnsi); anything else becomes "?" so the PDF is always made.
const WIN_ANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
export function pdfSafe(s: string) {
  return [...s.normalize("NFC")]
    .map((ch) => {
      const c = ch.codePointAt(0)!;
      if (ch === "₹") return "Rs.";
      if (ch === "\n" || ch === "\t") return " ";
      return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.includes(ch) ? ch : "?";
    })
    .join("");
}

const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
};
const pos = (code: string) => `${stateName(code) || code} (${code})`;

export async function makeDocPdf(d: PdfDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const title = d.type === "invoice" ? "Tax Invoice" : "Credit Note";
  pdf.setTitle(`${title} ${d.number}`);
  pdf.setAuthor(SUPPLIER.trade_name);
  pdf.setCreator("jambuch.in");
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.11, 0.12, 0.12);
  const muted = rgb(0.33, 0.38, 0.36);
  const accent = rgb(0.04, 0.35, 0.21);
  const line = rgb(0.85, 0.84, 0.8);
  const L = 48;
  const R = 595.28 - 48;
  let y = 800;

  const text = (s: string, x: number, yy: number, o: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; right?: boolean } = {}) => {
    const f = o.f ?? font;
    const size = o.size ?? 9.5;
    const t = pdfSafe(s);
    page.drawText(t, { x: o.right ? x - f.widthOfTextAtSize(t, size) : x, y: yy, size, font: f, color: o.color ?? ink });
  };
  // Wraps to a width; returns the y after the last line.
  const wrap = (s: string, x: number, yy: number, width: number, o: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; gap?: number } = {}) => {
    const f = o.f ?? font;
    const size = o.size ?? 9.5;
    const words = pdfSafe(s).split(/\s+/).filter(Boolean);
    let cur = "";
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(next, size) > width && cur) {
        text(cur, x, yy, { f, size, color: o.color });
        yy -= o.gap ?? size + 3.5;
        cur = w;
      } else cur = next;
    }
    if (cur) {
      text(cur, x, yy, { f, size, color: o.color });
      yy -= o.gap ?? size + 3.5;
    }
    return yy;
  };
  const rule = (yy: number, p: PDFPage = page) => p.drawLine({ start: { x: L, y: yy }, end: { x: R, y: yy }, thickness: 0.7, color: line });

  if (d.test) {
    page.drawText("TEST - NOT A TAX INVOICE", { x: 95, y: 380, size: 46, font: bold, color: rgb(0.86, 0.2, 0.2), opacity: 0.14, rotate: degrees(35) });
  }

  // Heading
  text(title.toUpperCase(), L, y, { f: bold, size: 18, color: accent });
  text("Original for recipient", R, y + 4, { size: 8, color: muted, right: true });
  y -= 24;
  y = wrap(SUPPLIER_LINE, L, y, R - L, { f: bold, size: 9.5 });
  for (const a of SUPPLIER.address) y = wrap(a, L, y, R - L, { size: 9, color: muted });
  text(`State: ${SUPPLIER.state} (${SUPPLIER.state_code}) · ${SUPPLIER.constitution}`, L, y, { size: 9, color: muted });
  y -= 16;
  rule(y);
  y -= 18;

  // Document facts (left) and the customer (right)
  const top = y;
  const facts: [string, string][] = [
    [d.type === "invoice" ? "Invoice no." : "Credit note no.", d.number],
    [d.type === "invoice" ? "Invoice date" : "Date", fmtDate(d.date)],
    ["Order", `#${d.order_ref}`],
    ...(d.payment_ref ? [[d.type === "invoice" ? "Razorpay payment" : "Razorpay refund", d.payment_ref] as [string, string]] : []),
    ...(d.against ? [["Against invoice", `${d.against.number} dated ${fmtDate(d.against.date)}`] as [string, string]] : []),
    ["Place of supply", pos(d.place_of_supply)],
    ["Reverse charge", "No"],
  ];
  for (const [k, v] of facts) {
    text(k, L, y, { size: 8.5, color: muted });
    y = wrap(v, L + 92, y, 170, { f: bold, size: 9 });
    y -= 2;
  }
  const leftEnd = y;
  y = top;
  const cx = 330;
  text(d.type === "invoice" ? "Billed to" : "Issued to", cx, y, { size: 8.5, color: muted });
  y -= 13;
  y = wrap(d.customer.name, cx, y, R - cx, { f: bold, size: 10 });
  if (d.customer.address) y = wrap(d.customer.address, cx, y, R - cx, { size: 9 });
  y = wrap(`State: ${pos(d.customer.state)}`, cx, y, R - cx, { size: 9 });
  y = wrap(d.customer.gstin ? `GSTIN: ${d.customer.gstin}` : "Unregistered (no GSTIN)", cx, y, R - cx, { size: 9 });
  if (d.customer.email) y = wrap(d.customer.email, cx, y, R - cx, { size: 8.5, color: muted });
  y = Math.min(y, leftEnd) - 10;
  rule(y);
  y -= 20;

  // The line and the tax
  const col = { sac: 330, taxable: R };
  text("Description of service", L, y, { f: bold, size: 9 });
  text("SAC", col.sac, y, { f: bold, size: 9 });
  text("Taxable value (Rs.)", col.taxable, y, { f: bold, size: 9, right: true });
  y -= 8;
  rule(y);
  y -= 15;
  const descEnd = wrap(d.description, L, y, col.sac - L - 14, { size: 9.5 });
  text(d.sac || SAC_PLACEHOLDER, col.sac, y, { size: 9.5 });
  text(rupees(d.taxable_paise), col.taxable, y, { size: 9.5, right: true });
  y = descEnd - 6;
  rule(y);
  y -= 16;
  const rows: [string, number][] = [["Taxable value", d.taxable_paise]];
  if (d.tax_kind === "intra") {
    rows.push([`CGST @ ${d.rate / 2}%`, d.cgst_paise], [`SGST @ ${d.rate / 2}%`, d.sgst_paise]);
  } else if (d.tax_kind === "export_lut") {
    rows.push(["IGST @ 0% (export under LUT)", 0]);
  } else {
    rows.push([`IGST @ ${d.rate}%`, d.igst_paise]);
  }
  for (const [k, v] of rows) {
    text(k, 360, y, { size: 9.5 });
    text(rupees(v), R, y, { size: 9.5, right: true });
    y -= 15;
  }
  y += 4;
  page.drawLine({ start: { x: 360, y }, end: { x: R, y }, thickness: 0.7, color: line });
  y -= 15;
  text(d.type === "invoice" ? "Total (Rs.)" : "Total credited (Rs.)", 360, y, { f: bold, size: 11 });
  text(rupees(d.total_paise), R, y, { f: bold, size: 11, right: true });
  y -= 22;
  y = wrap(`Amount in words: ${amountInWords(d.total_paise)}`, L, y, R - L, { size: 9.5 });
  if (d.tax_kind !== "export_lut") y = wrap(`Tax amount in words: ${amountInWords(d.total_paise - d.taxable_paise)}`, L, y, R - L, { size: 9, color: muted });
  y -= 6;
  if (d.tax_kind === "export_lut" && d.lut) y = wrap(`Supply meant for export under LUT No. ${d.lut} without payment of IGST. Currency: INR.`, L, y, R - L, { f: bold, size: 9.5 });
  if (d.type === "invoice") y = wrap("The price shown to the customer included GST at 18%; the taxable value above is that price less the GST in it.", L, y, R - L, { size: 8.5, color: muted });
  if (d.reason) y = wrap(`Reason: ${d.reason}`, L, y, R - L, { size: 9.5 });

  // Foot
  rule(70);
  text("This is a computer-generated " + (d.type === "invoice" ? "invoice" : "credit note") + "; no signature is required.", L, 56, { size: 8.5, color: muted });
  text(`${SUPPLIER.trade_name} · GSTIN ${SUPPLIER.gstin} · jambuch.in/creators`, L, 44, { size: 8.5, color: muted });
  return pdf.save();
}
