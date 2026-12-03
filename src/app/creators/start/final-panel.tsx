"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { previewFiles, sendCorrections, acknowledgeDeletion, type PreviewFile } from "./final-actions";
import { sampleNotes, type SampleNote } from "./actions";
import { NoteForm, NoteList } from "./listen-button";
import c from "../creators.module.css";

// The preview of the full story (owner, 3 Dec 2026; brief §4 step 8, §6E): watch or listen, flag an error at the
// moment it happens, and send the flags as one batch; or approve and pay (the pay button sits beside this).
export function PreviewPanel({ id, deleteOn }: { id: string; deleteOn: string | null }) {
  const router = useRouter();
  const [files, setFiles] = useState<PreviewFile[] | null>(null);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<SampleNote[]>([]);
  const [flag, setFlag] = useState<number | null | undefined>(undefined);
  const [pending, start] = useTransition();
  const players = useRef<(HTMLMediaElement | null)[]>([]);

  useEffect(() => {
    if (files) sampleNotes(id).then(setNotes);
  }, [files, id]);

  if (!files)
    return (
      <span>
        <button
          type="button"
          className={c.linkButton}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await previewFiles(id);
              if (r.files) setFiles(r.files);
              else setError(r.error ?? "Please try again.");
            })
          }
        >
          {pending ? "Opening…" : "▶ Watch or listen to your preview"}
        </button>
        {error && <span role="alert"> {error}</span>}
        {deleteOn && <span className={c.formNote}> If the order isn’t completed by {deleteOn}, it closes and the files are deleted.</span>}
      </span>
    );

  const here = () => {
    const playing = players.current.find((p) => p && !p.paused) ?? players.current.find(Boolean);
    playing?.pause();
    return playing ? Math.max(0, playing.currentTime - 1) : null;
  };
  const open = notes.filter((n) => n.status === "open" || n.status === "added");

  return (
    <span className={c.sample} style={{ flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
      {files.map((f, i) =>
        f.kind === "video" ? (
          <video key={f.url} ref={(el) => void (players.current[i] = el)} controls src={f.url} style={{ maxWidth: "100%", width: 640 }} controlsList="nodownload" />
        ) : (
          <audio key={f.url} ref={(el) => void (players.current[i] = el)} controls src={f.url} controlsList="nodownload" />
        ),
      )}
      <span className={c.formNote}>This preview is watermarked. Your clean files unlock when you approve it and pay.</span>
      {flag === undefined ? (
        <button type="button" className={c.linkButton} onClick={() => setFlag(here())}>
          Flag an error here
        </button>
      ) : (
        <NoteForm
          id={id}
          at={flag}
          onDone={(saved) => {
            setFlag(undefined);
            if (saved) sampleNotes(id).then(setNotes);
          }}
        />
      )}
      {notes.length > 0 && <NoteList id={id} notes={notes} onChange={() => sampleNotes(id).then(setNotes)} />}
      {open.length > 0 && (
        <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <button
            type="button"
            className={c.linkButton}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await sendCorrections(id);
                if (!r.ok) return setError(r.error ?? "");
                router.refresh();
              })
            }
          >
            {pending ? "Sending…" : `Send my ${open.length} note${open.length > 1 ? "s" : ""} for correction`}
          </button>
          <span className={c.formNote}>We correct only what you flag, and send the preview again. Or, if you’d rather keep it as it is, approve and pay below.</span>
        </span>
      )}
      {error && <span role="alert">{error}</span>}
    </span>
  );
}

// The clean files (brief §4 step 9, §6B): the deletion box first (recorded once), then each file through the logged
// download link.
export function DeliveredPanel({
  id,
  files,
  deleteOn,
  acked,
  lang,
  ack,
}: {
  id: string;
  files: { key: string; name: string; kind: string }[];
  deleteOn: string;
  acked: boolean;
  lang: string;
  ack: string;
}) {
  const [ok, setOk] = useState(acked);
  const [tick, setTick] = useState(false);
  const [pending, start] = useTransition();
  return (
    <span className={c.sample} style={{ flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
      <b>Your files will be deleted on {deleteOn}. Download them before then and keep your own copy safe.</b>
      {!ok ? (
        <span style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 560 }}>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
            <input type="checkbox" checked={tick} onChange={(e) => setTick(e.target.checked)} />
            <span>{ack}</span>
          </label>
          <button
            type="button"
            className={c.linkButton}
            disabled={!tick || pending}
            onClick={() => start(async () => setOk((await acknowledgeDeletion(id, lang)).ok))}
          >
            {pending ? "One moment…" : "Show my download links"}
          </button>
        </span>
      ) : (
        <ul style={{ margin: 0 }}>
          {files.map((f) => (
            <li key={f.key}>
              <a href={`/api/creators/download?id=${encodeURIComponent(id)}&key=${encodeURIComponent(f.key)}`}>Download {f.name}</a> <span className={c.formNote}>({f.kind})</span>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
