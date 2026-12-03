"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { confirmPayment, getBilling, startPayment, type PayKind } from "./pay-actions";
import BillingForm from "./billing-form";
import type { Billing } from "@/lib/creators/billing";
import { stateName } from "@/lib/gst";
import { GST_RATE } from "@/config/gst";
import h from "../../home.module.css";
import c from "../creators.module.css";

type RazorpayResponse = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (ev: string, fn: (r: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

// Razorpay's own checkout window (card, UPI, net banking). Loaded only when the writer
// presses the button, so no Razorpay script runs on the page otherwise.
function loadCheckout(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

// kind "sample": the ₹499 after the plan is approved. kind "advance": after the sample.
export default function PayButton({
  id,
  kind,
  amount,
  label,
  voucher,
}: {
  id: string;
  kind: PayKind;
  amount: number;
  label?: string;
  voucher?: { codes: string[]; amount: number };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [paid, setPaid] = useState(false);
  // The billing details for the GST invoice: asked before the first payment, shown (and changeable) before the next.
  const [billing, setBilling] = useState<{ billing: Billing; total: number } | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    getBilling(id).then((b) => {
      setBilling(b);
      if (b && !b.billing.state) setEditing(true);
    });
  }, [id]);

  async function pay() {
    setBusy(true);
    setMessage("");
    const co = await startPayment(id, kind);
    if ("error" in co) {
      setBusy(false);
      if (co.needBilling) setEditing(true);
      return setMessage(co.error);
    }
    if (!(await loadCheckout()) || !window.Razorpay) {
      setBusy(false);
      return setMessage("The payment window couldn’t load. Please check your connection and try again.");
    }
    const rzp = new window.Razorpay({
      key: co.key,
      order_id: co.orderId,
      amount: co.amount,
      currency: "INR",
      name: "Creator’s Space · jambuch.in",
      description: co.description,
      prefill: { name: co.name, email: co.email, contact: co.contact },
      theme: { color: "#0B5A36" },
      modal: { ondismiss: () => setBusy(false) },
      handler: async (r: RazorpayResponse) => {
        const res = await confirmPayment(r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature);
        setBusy(false);
        if (res.ok) {
          setPaid(true);
          router.refresh();
        } else setMessage(res.error ?? "");
      },
    });
    rzp.on("payment.failed", (r) => setMessage(r.error?.description ? `Payment failed: ${r.error.description}. You can try again.` : "Payment failed. You can try again."));
    rzp.open();
  }

  if (paid)
    return (
      <b>
        {kind === "sample"
          ? "Paid. Thank you: your sample is being made, and we’ll email you when it is ready."
          : kind === "advance"
            ? "Advance paid. Thank you: work on your story begins."
            : "Paid. Thank you: your clean files are unlocked below."}
      </b>
    );
  if (editing && billing)
    return (
      <BillingForm
        id={id}
        initial={billing.billing}
        total={billing.total}
        onCancel={billing.billing.state ? () => setEditing(false) : undefined}
        onSaved={(b) => {
          setBilling({ ...billing, billing: b });
          setEditing(false);
          setMessage("");
        }}
      />
    );
  return (
    <span className={c.inlineForm}>
      {billing?.billing.state && (
        <span className={c.formNote}>
          Invoice to {billing.billing.name}, {stateName(billing.billing.state)}
          {billing.billing.gstin ? ` (GSTIN ${billing.billing.gstin})` : ""} ·{" "}
          <button type="button" className={c.linkButton} onClick={() => setEditing(true)}>
            change
          </button>
        </span>
      )}
      <button type="button" className={h.ideaSend} onClick={pay} disabled={busy}>
        {busy
          ? "Opening payment…"
          : (label ??
            (kind === "sample"
              ? `Pay ₹${amount.toLocaleString("en-IN")} for my sample`
              : kind === "advance"
                ? `Approve the sample and pay the advance (₹${amount.toLocaleString("en-IN")})`
                : `Approve the preview and pay the final (₹${amount.toLocaleString("en-IN")})`))}
      </button>
      {!!voucher?.amount && (
        <span className={c.formNote}>
          Your Open-projects voucher{voucher.codes.length > 1 ? "s" : ""} {voucher.codes.join(", ")}: ₹{voucher.amount.toLocaleString("en-IN")} off this {kind === "final" ? "payment" : "advance"}.
        </span>
      )}
      {kind === "advance" && <span className={c.formNote}>Paying the advance approves the voice you heard in your sample: it reads your whole story.</span>}
      <span className={c.formNote}>Price includes {GST_RATE}% GST. A tax invoice is emailed after payment.</span>
      {message && (
        <span className={h.ideaError} role="alert">
          {message}
        </span>
      )}
    </span>
  );
}
