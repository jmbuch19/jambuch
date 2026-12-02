"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deliverableLink, deliverableSaved } from "./actions";

// Uploads the director's own copy: the finished audio, the video and the short clips, straight to the private bucket.
export default function DeliverablesUpload({ claimId }: { claimId: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState("video");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload() {
    const f = input.current?.files?.[0];
    if (!f) return setMsg("Choose a file first.");
    setBusy(true);
    setMsg(`Uploading ${f.name}…`);
    const link = await deliverableLink(claimId, f.name, kind);
    if (!link.ok) {
      setBusy(false);
      return setMsg(link.error);
    }
    const put = await fetch(link.url, { method: "PUT", body: f }).catch(() => null);
    if (!put?.ok) {
      setBusy(false);
      return setMsg("The upload didn’t go through. Please try again.");
    }
    await deliverableSaved(claimId, link.key, f.name, kind, f.size);
    setBusy(false);
    setMsg(`${f.name} saved.`);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 6 }}>
      <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="What this file is">
        <option value="video">The video (MP4)</option>
        <option value="audio">The audio (MP3)</option>
        <option value="clip">A 30-second clip</option>
      </select>
      <input ref={input} type="file" accept="audio/*,video/*" aria-label="Choose the file" />
      <button type="button" onClick={upload} disabled={busy}>
        Upload for the director
      </button>
      {msg && <span>{msg}</span>}
    </div>
  );
}
