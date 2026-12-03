"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deliverySaved, deliveryUploadLink } from "./delivery-actions";

const OPTIONS = [
  { v: "preview:audio", l: "Preview audio (watermarked MP3)" },
  { v: "preview:video", l: "Preview video (watermarked MP4)" },
  { v: "final:audio", l: "Clean audio (MP3/WAV)" },
  { v: "final:video", l: "Clean video (MP4)" },
  { v: "final:captions", l: "Captions (SRT)" },
  { v: "final:thumbnail", l: "Thumbnail (PNG/JPG)" },
  { v: "final:credits", l: "Credits (TXT/PDF)" },
];

// The preview and the clean files, straight to the private bucket (big videos never pass through Vercel).
export default function DeliveryUpload({ id }: { id: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [what, setWhat] = useState(OPTIONS[0].v);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload() {
    const f = input.current?.files?.[0];
    if (!f) return setMsg("Choose a file first.");
    const [stage, kind] = what.split(":");
    setBusy(true);
    setMsg(`Uploading ${f.name}…`);
    const link = await deliveryUploadLink(id, stage, kind, f.name);
    if (!link.ok) {
      setBusy(false);
      return setMsg(link.error);
    }
    const put = await fetch(link.url, { method: "PUT", body: f }).catch(() => null);
    if (!put?.ok) {
      setBusy(false);
      return setMsg("The upload didn’t go through. Please try again.");
    }
    await deliverySaved(id, stage, kind, link.key, f.name, f.size);
    setBusy(false);
    setMsg(`${f.name} saved.`);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 6 }}>
      <select value={what} onChange={(e) => setWhat(e.target.value)} aria-label="What this file is">
        {OPTIONS.map((o) => (
          <option key={o.v} value={o.v}>
            {o.l}
          </option>
        ))}
      </select>
      <input ref={input} type="file" aria-label="Choose the file" />
      <button type="button" onClick={upload} disabled={busy}>
        Upload
      </button>
      {msg && <span>{msg}</span>}
    </div>
  );
}
