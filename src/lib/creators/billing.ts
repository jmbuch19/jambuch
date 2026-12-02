// The writer's billing details for the GST invoice (owner, 1 Dec 2026), asked once before the first payment and
// changeable before each later one; each invoice keeps the details as they were when it was issued. Pure: the same
// check runs in the form and on the server.

import { ADDRESS_REQUIRED_ABOVE_INR } from "@/config/gst";
import { OUTSIDE_INDIA, checkGstin, isStateCode, stateName } from "@/lib/gst";

export type Billing = { name: string; state: string; address: string; gstin: string };
export type BillingCheck = { ok: true; billing: Billing } | { ok: false; errors: Partial<Record<keyof Billing, string>> };

const LATIN = /^[\x20-\x7E -ÿ\n\r]*$/;

// orderTotalInr: the whole order's price (the address is needed above ₹50,000).
export function checkBilling(raw: Partial<Record<keyof Billing, unknown>>, orderTotalInr: number): BillingCheck {
  const b: Billing = {
    name: String(raw.name ?? "").trim().replace(/\s+/g, " ").slice(0, 120),
    state: String(raw.state ?? "").trim(),
    address: String(raw.address ?? "").trim().replace(/[ \t]+/g, " ").slice(0, 400),
    gstin: String(raw.gstin ?? "").trim().toUpperCase().replace(/\s+/g, ""),
  };
  const errors: Partial<Record<keyof Billing, string>> = {};
  if (b.name.length < 2) errors.name = "Please give the name for the invoice.";
  // The invoice is in English (its PDF font has Latin letters only), as on official papers.
  else if (!LATIN.test(b.name)) errors.name = "Please write the name in English letters, as on your official papers.";
  if (b.address && !LATIN.test(b.address)) errors.address = "Please write the address in English letters.";
  if (!isStateCode(b.state)) errors.state = "Please choose the state (or “Outside India”).";
  if (b.gstin) {
    const g = checkGstin(b.gstin);
    if (!g.ok) errors.gstin = g.why;
    else {
      b.gstin = g.gstin;
      if (b.state === OUTSIDE_INDIA.code) errors.state = "A GSTIN is Indian: please choose its state.";
      else if (isStateCode(b.state) && g.state !== b.state) errors.state = `This GSTIN is registered in ${stateName(g.state)}; please choose that state.`;
    }
  }
  if ((b.gstin || orderTotalInr > ADDRESS_REQUIRED_ABOVE_INR) && b.address.length < 10) {
    errors.address = b.gstin ? "With a GSTIN, the billing address is needed (as registered)." : "For an order above ₹50,000 the billing address is needed.";
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, billing: b };
}
