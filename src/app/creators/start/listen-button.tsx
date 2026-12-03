"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { addSampleNote, listenToSample, noteVoiceLink, removeSampleNote, sampleNotes, type SampleNote } from "./actions";
import c from "../creators.module.css";

// The writer's sample: a fresh 15-minute link each time, played on the page, with a download link (the sample is
// watermarked; the full work comes later, paid). Under it, "Something sounds wrong?" (owner, 2 Dec 2026): the writer
// flags the moment they heard it, says what to change, and a mispronounced word goes straight into their
// pronunciation list, which the free remake follows.
export default function ListenButton({ id }: { id: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const audio = useRef<HTMLAudioElement>(null);
  const [notes, setNotes] = useState<SampleNote[]>([]);
  const [flag, setFlag] = useState<number | null | undefined>(undefined); // undefined: no form open

  useEffect(() => {
    if (url) sampleNotes(id).then(setNotes);
  }, [url, id]);

  if (url) {
    return (
      <span className={c.sample} style={{ flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
        <span style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <audio ref={audio} controls autoPlay src={url} />
          <a href={url} download="creators-space-sample.mp3">
            Download
          </a>
        </span>
        {flag === undefined ? (
          <button
            type="button"
            className={c.linkButton}
            onClick={() => {
              const a = audio.current;
              a?.pause();
              setFlag(a ? Math.max(0, a.currentTime - 1) : null);
            }}
          >
            Something sounds wrong?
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
      </span>
    );
  }
  return (
    <span>
      <button
        type="button"
        className={c.linkButton}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await listenToSample(id);
            if (r.url) setUrl(r.url);
            else setError(r.error ?? "Please try again.");
          })
        }
      >
        {pending ? "Opening…" : "▶ Listen to your sample"}
      </button>
      {error && <span role="alert"> {error}</span>}
    </span>
  );
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const KINDS = [
  { id: "word", label: "A word said wrong" },
  { id: "pause", label: "A pause in the wrong place, or too long" },
  { id: "feeling", label: "The wrong feeling for this line" },
  { id: "other", label: "Something else" },
];

export function NoteForm({ id, at, onDone }: { id: string; at: number | null; onDone: (saved: boolean) => void }) {
  const [kind, setKind] = useState("word");
  const [word, setWord] = useState("");
  const [sayAs, setSayAs] = useState("");
  const [note, setNote] = useState("");
  const [voiceKey, setVoiceKey] = useState<string | null>(null);
  const [rec, setRec] = useState<"idle" | "recording" | "sending" | "done">("idle");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  // A few seconds of the writer saying the word, from the phone's or computer's microphone.
  async function record() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRec("sending");
        const link = await noteVoiceLink(id);
        if (!link.url || !link.key) {
          setRec("idle");
          return setMsg(link.error ?? "The recording couldn’t be sent.");
        }
        const put = await fetch(link.url, { method: "PUT", body: new Blob(chunks, { type: mr.mimeType || "audio/webm" }) }).catch(() => null);
        if (put?.ok) {
          setVoiceKey(link.key);
          setRec("done");
        } else {
          setRec("idle");
          setMsg("The recording couldn’t be sent. You can still send the note without it.");
        }
      };
      mr.start();
      setRec("recording");
      setTimeout(() => mr.state === "recording" && mr.stop(), 5000);
    } catch {
      setMsg("We couldn’t use the microphone. You can still send the note without it.");
    }
  }

  return (
    <form
      style={{ display: "flex", flexDirection: "column", gap: 8, padding: 12, border: "1px solid var(--border)", borderRadius: 10, background: "var(--surface)", maxWidth: 520 }}
      onSubmit={(e) => {
        e.preventDefault();
        setMsg("");
        start(async () => {
          const r = await addSampleNote(id, { kind, at, word, say_as: sayAs, note, voice_key: voiceKey ?? undefined });
          if (!r.ok) return setMsg(r.error ?? "");
          onDone(true);
        });
      }}
    >
      <b>{at === null ? "What sounds wrong?" : `What sounds wrong at ${mmss(at)}?`}</b>
      {KINDS.map((k) => (
        <label key={k.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="radio" name="kind" checked={kind === k.id} onChange={() => setKind(k.id)} />
          {k.label}
        </label>
      ))}
      {kind === "word" ? (
        <>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            The word, as it is written in your story
            <input value={word} onChange={(e) => setWord(e.target.value)} maxLength={80} required />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            How it should sound (write it as it is said, in your own script)
            <input value={sayAs} onChange={(e) => setSayAs(e.target.value)} maxLength={120} placeholder="For example મ-રી-યમ" />
          </label>
          <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" className={c.linkButton} onClick={record} disabled={rec === "recording" || rec === "sending"}>
              {rec === "recording" ? "Recording… say the word (5 seconds)" : rec === "sending" ? "Sending…" : rec === "done" ? "✓ Recorded: record again" : "🎙 Say it yourself (5 seconds)"}
            </button>
          </span>
        </>
      ) : (
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          What should change?
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} required />
        </label>
      )}
      {msg && <span role="alert">{msg}</span>}
      <span style={{ display: "flex", gap: 8 }}>
        <button type="submit" className={c.linkButton} disabled={pending || (kind === "word" ? !word.trim() : !note.trim())}>
          {pending ? "Sending…" : "Send the note"}
        </button>
        <button type="button" className={c.linkButton} onClick={() => onDone(false)}>
          Cancel
        </button>
      </span>
    </form>
  );
}

export function NoteList({ id, notes, onChange }: { id: string; notes: SampleNote[]; onChange: () => void }) {
  const STATUS: Record<string, string> = {
    added: "Added to your pronunciation list: fixed in your remake",
    open: "With our team for your remake",
    fixed: "✓ Fixed in your remake",
    declined: "Our team kept it as it was, and will tell you why",
  };
  return (
    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>
      {notes.map((n) => (
        <li key={n.id}>
          {n.at !== null && <b>{mmss(n.at)} </b>}
          {n.kind === "word" ? `«${n.word}»${n.say_as ? ` → «${n.say_as}»` : ""}` : n.note}
          {n.voice ? " · with your voice" : ""} · <span style={{ color: "var(--ink-soft)" }}>{STATUS[n.status] ?? n.status}</span>
          {n.status !== "fixed" && (
            <>
              {" "}
              <button type="button" className={c.linkButton} onClick={() => removeSampleNote(id, n.id).then(onChange)}>
                remove
              </button>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
