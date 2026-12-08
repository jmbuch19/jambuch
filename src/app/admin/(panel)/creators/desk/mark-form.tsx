"use client";

import { useActionState, useRef } from "react";
import { markSuggestion, type MarkResult } from "./actions";
import a from "../../../admin.module.css";

// ✓ / ✗ on one suggestion. The mark goes in a hidden field set by the button pressed (not the button's own name), and
// the answer shows beside the buttons: "Saved." or why it wasn't (8 Dec 2026).
export default function MarkForm({ id, requestId, mark, note }: { id: number; requestId: string; mark: string | null; note: string | null }) {
  const [res, act, pending] = useActionState<MarkResult, FormData>(markSuggestion, null);
  const field = useRef<HTMLInputElement>(null);
  const set = (v: string) => () => {
    if (field.current) field.current.value = v;
  };
  return (
    <form action={act} className={a.actions}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="request_id" value={requestId} />
      <input ref={field} type="hidden" name="mark" defaultValue="" />
      <input name="note" placeholder="Note (optional): what you did instead" defaultValue={note ?? ""} maxLength={500} style={{ minWidth: 280 }} />
      <button type="submit" onClick={set("right")} disabled={pending} className={mark === "right" ? a.primary : a.secondary}>
        ✓ right
      </button>
      <button type="submit" onClick={set("wrong")} disabled={pending} className={mark === "wrong" ? a.dangerButton : a.secondary}>
        ✗ wrong
      </button>
      {mark && (
        <button type="submit" onClick={set("clear")} disabled={pending} className={a.linkButton}>
          clear
        </button>
      )}
      <span role="status" className={res && !res.ok ? a.error : a.mutedSmall}>
        {pending ? "Saving…" : (res?.message ?? "")}
      </span>
    </form>
  );
}
