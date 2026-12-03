import "server-only";
import { adminClient } from "@/lib/supabase-admin";

// The Open-projects voucher at checkout (owner, 3 Dec 2026): off the advance only; only for the login that earned it;
// vouchers add up; not given back on a refund; no advance (a small order) → kept for the final payment.
// Whole vouchers only, and the advance never goes below MIN_LEFT_INR (Razorpay can't take ₹0).

export const MIN_LEFT_INR = 100;

export type VoucherUse = { codes: string[]; amount: number };

export async function vouchersFor(userId: string, advance: number): Promise<VoucherUse> {
  const { data } = await adminClient()
    .from("creator_vouchers")
    .select("code, amount_inr")
    .eq("user_id", userId)
    .is("used_at", null)
    .order("created_at");
  const out: VoucherUse = { codes: [], amount: 0 };
  for (const v of (data ?? []) as { code: string; amount_inr: number }[]) {
    if (advance - (out.amount + v.amount_inr) < MIN_LEFT_INR) continue;
    out.codes.push(v.code);
    out.amount += v.amount_inr;
  }
  return out;
}

// Once the advance is confirmed paid. A voucher used meanwhile on another order (two orders paid at once) is
// logged for the admin; the writer keeps the price they paid.
export async function markVouchersUsed(codes: string[], userId: string, requestId: string) {
  if (!codes.length) return;
  const { data } = await adminClient()
    .from("creator_vouchers")
    .update({ used_at: new Date().toISOString(), used_request: requestId })
    .in("code", codes)
    .eq("user_id", userId)
    .is("used_at", null)
    .select("code");
  const marked = new Set((data ?? []).map((x) => x.code as string));
  const missed = codes.filter((c) => !marked.has(c));
  if (missed.length) console.error("creators: voucher already used elsewhere", missed.join(", "), "on request", requestId);
}

export const voucherWords = (v: { codes: string[]; amount: number }) =>
  v.amount ? `₹${v.amount.toLocaleString("en-IN")} Open-projects voucher${v.codes.length > 1 ? "s" : ""} (${v.codes.join(", ")})` : "";
