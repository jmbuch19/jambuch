"use client";

import { useState } from "react";
import { saveBilling } from "./pay-actions";
import { checkBilling, type Billing } from "@/lib/creators/billing";
import { OUTSIDE_INDIA, STATES } from "@/lib/gst";
import h from "../../home.module.css";
import c from "../creators.module.css";

// The billing details for the GST invoice (owner, 1 Dec 2026). English letters (the invoice is in English). The GSTIN
// is optional; with it, its state and the address are needed. The same check runs on the server.
export default function BillingForm({ id, initial, total, onSaved, onCancel }: { id: string; initial: Billing; total: number; onSaved: (b: Billing) => void; onCancel?: () => void }) {
  const [b, setB] = useState<Billing>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof Billing, string>>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Billing) => (e: { target: { value: string } }) => setB({ ...b, [k]: e.target.value });

  async function save() {
    const local = checkBilling(b, total);
    if (!local.ok) return setErrors(local.errors);
    setBusy(true);
    const res = await saveBilling(id, local.billing);
    setBusy(false);
    if (!res.ok) return setErrors(res.errors);
    setErrors({});
    onSaved(local.billing);
  }
  const err = (k: keyof Billing) =>
    errors[k] && (
      <span className={h.ideaError} role="alert">
        {errors[k]}
      </span>
    );

  return (
    <div className={c.billing}>
      <b>Billing details for your GST invoice</b>
      <p className={c.formNote}>We email a tax invoice for every payment. Please write in English letters, as on official papers.</p>
      <label className={h.field}>
        Name on the invoice (you, or your business)
        <input value={b.name} maxLength={120} autoComplete="name" onChange={set("name")} />
        {err("name")}
      </label>
      <label className={h.field}>
        State
        <select value={b.state} onChange={set("state")}>
          <option value="">Choose…</option>
          {STATES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
          <option value={OUTSIDE_INDIA.code}>{OUTSIDE_INDIA.name}</option>
        </select>
        {err("state")}
      </label>
      <label className={h.field}>
        GSTIN (optional, for a registered business)
        <input value={b.gstin} maxLength={15} placeholder="e.g. 24ABCDE1234F1Z5" style={{ textTransform: "uppercase" }} onChange={set("gstin")} />
        {err("gstin")}
      </label>
      <label className={h.field}>
        Billing address{b.gstin || total > 50_000 ? "" : " (optional)"}
        <textarea rows={2} value={b.address} maxLength={400} autoComplete="street-address" onChange={set("address")} />
        {err("address")}
      </label>
      <span className={c.inlineForm}>
        <button type="button" className={h.ideaSend} onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save and continue"}
        </button>
        {onCancel && (
          <button type="button" className={c.linkButton} onClick={onCancel}>
            Cancel
          </button>
        )}
      </span>
    </div>
  );
}
