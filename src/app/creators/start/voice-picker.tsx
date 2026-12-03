"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { chooseNarrator } from "./voice-actions";
import c from "../creators.module.css";

type Choice = { voice_id: string; name: string; about: string; preview: string };

// The narrator, heard before anything is paid for (owner, 3 Dec 2026). "before": before the sample fee; "after": the
// writer has heard their sample and may switch once (the free remake is made in the new voice).
export default function VoicePicker({ id, choices, chosen, mode }: { id: string; choices: Choice[]; chosen: string | null; mode: "before" | "after" }) {
  const router = useRouter();
  const [open, setOpen] = useState(mode === "before");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const current = chosen ?? (choices.length === 1 ? choices[0].voice_id : null);

  if (!open)
    return (
      <button type="button" className={c.linkButton} onClick={() => setOpen(true)}>
        Not happy with the voice? Choose another, and we remake your sample in it once, free
      </button>
    );

  return (
    <span className={c.sample} style={{ flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
      <b>{mode === "before" ? (choices.length > 1 ? "Choose the voice that reads your story" : "The voice that reads your story") : "Choose another voice"}</b>
      <span className={c.formNote}>Each one reads the same few lines, so you can compare. Your sample will be your own story in the voice you choose.</span>
      {choices.map((v) => (
        <span key={v.voice_id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <audio controls preload="none" src={v.preview} style={{ height: 32 }} />
          <span>
            <b>{v.name}</b>
            {v.about ? ` · ${v.about}` : ""}
          </span>
          {v.voice_id === current && mode === "before" ? (
            <b>✓ chosen</b>
          ) : choices.length > 1 || mode === "after" ? (
            v.voice_id !== chosen && (
              <button
                type="button"
                className={c.linkButton}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await chooseNarrator(id, v.voice_id);
                    if (!r.ok) return setMsg(r.error ?? "");
                    setMsg(mode === "after" ? "Thank you: we’ll remake your sample in this voice and email you." : "");
                    router.refresh();
                  })
                }
              >
                Choose this voice
              </button>
            )
          ) : null}
        </span>
      ))}
      {msg && <span role="status">{msg}</span>}
    </span>
  );
}
