"use server";

import { revalidatePath } from "next/cache";
import { sessionClient } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase-admin";
import { flowSettings } from "@/lib/creators/flow";
import { createOrder, isLiveKey, paymentSignatureValid, razorpayKeyId, razorpayReady } from "@/lib/creators/razorpay";
import { paymentPaid } from "@/lib/creators/orders";
import type { Quote } from "@/lib/creators/pricing";
import { checkBilling, type Billing } from "@/lib/creators/billing";
import { vouchersFor, voucherWords } from "@/lib/creators/vouchers";

// Payments a writer makes (brief §1, §4; owner's decision, 25 Nov 2026):
//   sample   ₹499 after the plan is approved → the sample is made automatically
//   advance  after the writer has heard the sample (the ₹499 is already counted in it)
// The amount always comes from the quote saved with the approved plan; nothing from the browser.

async function signedInUser() {
  const {
    data: { user },
  } = await (await sessionClient()).auth.getUser();
  return user?.email ? { id: user.id, email: user.email.toLowerCase() } : null;
}

export type PayKind = "sample" | "advance" | "final";
export type Checkout = { key: string; orderId: string; amount: number; name: string; email: string; contact: string; description: string } | { error: string; needBilling?: boolean };

const NEEDS: Record<PayKind, { state: string; sample?: string; error: string }> = {
  sample: { state: "sample_due", error: "The sample is paid for after you approve your plan." },
  advance: { state: "submitted", sample: "sent", error: "The advance is paid after your sample is ready." },
  final: { state: "preview", error: "The final payment is made once your preview is ready." },
};

export async function startPayment(requestId: string, kind: PayKind): Promise<Checkout> {
  const user = await signedInUser();
  if (!user) return { error: "Please sign in again." };
  if (!(kind in NEEDS)) return { error: "Unknown payment." };
  const settings = await flowSettings();
  if (!settings.payments_enabled || !razorpayReady()) return { error: "Online payment is not open yet. We’ll email you as soon as you can pay." };

  const db = adminClient();
  const { data: r } = await db
    .from("creator_requests")
    .select("id, user_id, state, sample_state, quote, name, email, whatsapp, billing")
    .eq("id", requestId)
    .maybeSingle();
  if (!r || r.user_id !== user.id) return { error: "This request isn’t yours." };
  const need = NEEDS[kind];
  if (r.state !== need.state || (need.sample && r.sample_state !== need.sample)) return { error: need.error };
  const quote = r.quote as Quote | null;
  // The GST invoice needs the billing details first (owner, 1 Dec 2026); checked again here, never trusted from the form.
  if (!checkBilling((r.billing ?? {}) as Partial<Billing>, quote?.total ?? 0).ok) return { error: "Please give the billing details for your invoice first.", needBilling: true };
  const rupees = kind === "sample" ? quote?.sample : kind === "advance" ? quote?.advance : quote?.final;
  if (!rupees) return { error: "Your quote is missing. Please reply to the studio’s email." };
  // The writer's Open-projects vouchers come off the advance (owner, 3 Dec 2026), or off the final payment of a short
  // story that had no advance; worked out here, never in the browser.
  const v = kind === "advance" || (kind === "final" && quote?.advance === 0) ? await vouchersFor(user.id, rupees) : { codes: [], amount: 0 };
  const amountPaise = Math.round((rupees - v.amount) * 100);

  // An unpaid order for the same amount is reused (the writer closed the window and came back).
  const { data: open } = await db
    .from("creator_payments")
    .select("razorpay_order_id, amount_paise, status, voucher_codes")
    .eq("request_id", requestId)
    .eq("kind", kind)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (open?.status === "paid") return { error: "This is already paid. Thank you." };
  let orderId =
    open && open.status === "created" && open.amount_paise === amountPaise && [...(open.voucher_codes ?? [])].sort().join() === [...v.codes].sort().join()
      ? open.razorpay_order_id
      : "";

  if (!orderId) {
    try {
      const order = await createOrder({
        amountPaise,
        receipt: `${kind === "sample" ? "smp" : kind === "advance" ? "adv" : "fin"}-${requestId.slice(0, 8)}-${Date.now().toString(36)}`,
        notes: { request_id: requestId, kind, ...(v.amount ? { vouchers: v.codes.join(" "), voucher_inr: String(v.amount) } : {}) },
      });
      orderId = order.id;
    } catch (e) {
      console.error("creators: Razorpay order failed for", requestId, e instanceof Error ? e.message : e);
      return { error: "The payment couldn’t be started just now. Please try again in a minute." };
    }
    const { error } = await db
      .from("creator_payments")
      .insert({
        request_id: requestId,
        user_id: user.id,
        kind,
        amount_paise: amountPaise,
        razorpay_order_id: orderId,
        live: isLiveKey(),
        voucher_codes: v.codes,
        voucher_inr: v.amount,
      });
    if (error) return { error: "Something went wrong on our side. Please try again." };
  }

  return {
    key: razorpayKeyId(),
    orderId,
    amount: amountPaise,
    name: r.name || "",
    email: r.email,
    contact: r.whatsapp || "",
    description:
      kind === "sample"
        ? "Creator's Space · your 30–60 second sample"
        : `Creator's Space · ${kind === "advance" ? "advance" : "final payment"}${v.amount ? ` (after your ${voucherWords(v)})` : ""}`,
  };
}

// The checkout's success callback. The signature proves the payment belongs to our order;
// paymentPaid() then asks Razorpay that the full amount was paid.
export async function confirmPayment(orderId: string, paymentId: string, signature: string): Promise<{ ok: boolean; error?: string }> {
  const user = await signedInUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  if (!paymentSignatureValid(orderId, paymentId, signature)) return { ok: false, error: "We couldn’t confirm this payment. If money was taken, it will be confirmed by Razorpay within minutes." };
  const { data: p } = await adminClient().from("creator_payments").select("user_id").eq("razorpay_order_id", orderId).maybeSingle();
  if (!p || p.user_id !== user.id) return { ok: false, error: "This payment isn’t yours." };
  try {
    const res = await paymentPaid(orderId, paymentId, "checkout");
    revalidatePath("/creators/start");
    return res.ok ? { ok: true } : { ok: false, error: "Razorpay hasn’t confirmed the full amount yet. It usually does within minutes; we’ll email you." };
  } catch (e) {
    console.error("creators: payment confirm failed", orderId, e instanceof Error ? e.message : e);
    return { ok: false, error: "We couldn’t confirm the payment just now. If money was taken, Razorpay confirms it to us within minutes and we’ll email you." };
  }
}

// The billing details for the GST invoice: shown before each payment, saved on the request. Each invoice keeps the
// details as they were when it was issued.
async function ownRequest(requestId: string) {
  const user = await signedInUser();
  if (!user) return null;
  const { data: r } = await adminClient().from("creator_requests").select("id, user_id, name, billing, quote").eq("id", requestId).maybeSingle();
  return r && r.user_id === user.id ? r : null;
}

export async function getBilling(requestId: string): Promise<{ billing: Billing; total: number } | null> {
  const r = await ownRequest(requestId);
  if (!r) return null;
  const b = (r.billing ?? {}) as Partial<Billing>;
  return { billing: { name: b.name ?? r.name ?? "", state: b.state ?? "", address: b.address ?? "", gstin: b.gstin ?? "" }, total: (r.quote as Quote | null)?.total ?? 0 };
}

export async function saveBilling(requestId: string, form: Partial<Billing>): Promise<{ ok: true } | { ok: false; errors: Partial<Record<keyof Billing, string>> }> {
  const r = await ownRequest(requestId);
  if (!r) return { ok: false, errors: { name: "Please sign in again." } };
  const c = checkBilling(form, (r.quote as Quote | null)?.total ?? 0);
  if (!c.ok) return c;
  const { error } = await adminClient().from("creator_requests").update({ billing: c.billing, updated_at: new Date().toISOString() }).eq("id", requestId);
  return error ? { ok: false, errors: { name: "Couldn’t save just now. Please try again." } } : { ok: true };
}
