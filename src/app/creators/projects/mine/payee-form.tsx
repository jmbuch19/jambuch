"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { savePayee } from "../actions";
import p from "../projects.module.css";

// The director's PAN and bank account, for paying their share. Encrypted on our server; only the last digits are shown.
export default function PayeeForm({ saved }: { saved: { legal_name: string; pan_last4: string | null; bank_last4: string | null; ifsc: string | null } | null }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className={p.panel}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        start(async () => {
          const r = await savePayee(form);
          setMsg(r.ok ? { ok: true, text: "Saved, safely." } : { ok: false, text: r.error ?? "" });
          if (r.ok) {
            (e.target as HTMLFormElement).reset();
            router.refresh();
          }
        });
      }}
    >
      <b>Where we pay your share</b>
      <span className={p.muted}>
        Needed to pay you, and for the tax deducted at source (TDS). We encrypt these details; our team sees only the last digits.
        {saved ? ` On file: PAN ${saved.pan_last4 ? `…${saved.pan_last4}` : "not given"}, account ${saved.bank_last4 ? `…${saved.bank_last4} (${saved.ifsc})` : "not given"}.` : ""}
      </span>
      <label className={p.field}>
        Your name, as on your PAN card and bank account
        <input name="legal_name" required maxLength={120} defaultValue={saved?.legal_name ?? ""} autoComplete="name" />
      </label>
      <label className={p.field}>
        PAN{saved?.pan_last4 ? " (leave empty to keep the one on file)" : ""}
        <input name="pan" maxLength={10} placeholder="ABCDE1234F" autoComplete="off" style={{ textTransform: "uppercase" }} />
      </label>
      <label className={p.field}>
        Bank account number{saved?.bank_last4 ? " (leave empty to keep the one on file)" : ""}
        <input name="account" inputMode="numeric" maxLength={18} autoComplete="off" />
      </label>
      <label className={p.field}>
        IFSC code
        <input name="ifsc" maxLength={11} placeholder="SBIN0001234" autoComplete="off" style={{ textTransform: "uppercase" }} defaultValue={saved?.ifsc ?? ""} />
      </label>
      <div>
        <button type="submit" className={p.button} disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      {msg && <p className={msg.ok ? p.ok : p.error}>{msg.text}</p>}
    </form>
  );
}
