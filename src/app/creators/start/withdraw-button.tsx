"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { withdrawRequest } from "./actions";
import c from "../creators.module.css";

// Withdrawing asks first (owner, 3 Dec 2026): the first paid tester withdrew 3 minutes after hearing the sample, with
// one click, no warning that the paid sample would be deleted and no way to say why. Now the writer sees what is lost,
// may say why (emailed to the studio), and is pointed to notes on the sample if they only want something changed.
export default function WithdrawButton({
  id,
  state,
  sampleSent,
  sampleFee,
}: {
  id: string;
  state: string;
  sampleSent: boolean;
  sampleFee: number | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  if (!open)
    return (
      <button type="button" className={c.linkButton} onClick={() => setOpen(true)}>
        withdraw
      </button>
    );

  const fee = sampleFee ? `₹${sampleFee.toLocaleString("en-IN")}` : "the sample fee";
  const lost =
    state === "submitted" && sampleSent
      ? `Your story and your sample will be deleted within a day. ${fee} isn't refunded: it paid for the sample you've heard (terms, section 3).`
      : state === "submitted"
        ? "Your sample is still being made. If you withdraw, we stop, and your story is deleted within a day. Reply to our email if you'd like to talk about the sample fee."
        : "Your story and everything made for it will be deleted within a day.";

  return (
    <span className={c.sample} style={{ flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
      <b>Withdraw this request?</b>
      <span>{lost} This can&apos;t be undone.</span>
      {state === "submitted" && sampleSent && (
        <span className={c.formNote}>
          Only want something changed (the voice, a word, the music)? Leave a note on your sample instead, and we&apos;ll
          look at it.
        </span>
      )}
      <label style={{ display: "flex", flexDirection: "column", gap: 4, width: "100%" }}>
        <span className={c.formNote}>Would you tell us why? (optional; it helps us do better)</span>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} style={{ width: "100%", maxWidth: 520 }} />
      </label>
      <span style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setOpen(false);
            setReason("");
          }}
        >
          Keep my request
        </button>
        <button
          type="button"
          className={c.linkButton}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await withdrawRequest(id, reason);
              if (res.ok) router.refresh();
              else setMsg("Couldn't withdraw it just now. Please try again, or reply to our email.");
            })
          }
        >
          {pending ? "Withdrawing…" : "Yes, withdraw and delete"}
        </button>
      </span>
      {msg && <span className={c.small}>{msg}</span>}
    </span>
  );
}
