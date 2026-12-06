"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { inline } from "@/lib/inline";
import { paragraphs } from "@/lib/library";
import { textProblems } from "@/lib/text-checks";
import r from "@/app/library/library.module.css";
import a from "../../../admin.module.css";

export type ChapterAudio = { state: "current" | "outdated" | "paused"; minutes: number | null } | null;

// The chapter text with the reader's view beside it (docs/admin-ui-plan.md phase 5): a live paragraph count, the
// text checks, and a guard before saving a change that would put the audio play out of step with the text.
export default function ChapterBody({
  name,
  defaultValue,
  rows,
  audio,
}: {
  name: string;
  defaultValue: string;
  rows: number;
  audio: ChapterAudio;
}) {
  const [text, setText] = useState(defaultValue);
  const [view, setView] = useState<"write" | "preview">("write");
  const blocks = useMemo(() => paragraphs(text), [text]);
  const before = useMemo(() => paragraphs(defaultValue), [defaultValue]);
  const problems = useMemo(() => textProblems(text), [text]);
  // The audio play is tied to the paragraphs' text: any change to them puts it out of date.
  const changesAudio =
    audio?.state === "current" && JSON.stringify(blocks.map((b) => b.text)) !== JSON.stringify(before.map((b) => b.text));
  const box = useRef<HTMLTextAreaElement>(null);
  const guard = useRef(changesAudio);
  guard.current = changesAudio;

  // Asked once, before the form is sent; the capture listener runs before React's own submit handling.
  useEffect(() => {
    const form = box.current?.form;
    if (!form) return;
    const onSubmit = (e: Event) => {
      if (e.target !== form || !guard.current) return;
      const ok = window.confirm(
        "This chapter's audio play matches the text as it was. Saving these changes marks the audio play out of date: " +
          "readers hear the Azure voice (or no audio) until a new audio play is uploaded.\n\nSave anyway?",
      );
      if (!ok) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);

  const delta = blocks.length - before.length;
  return (
    <div className={a.bodyEditor}>
      <div className={a.bodyBar}>
        <span>
          {blocks.length} {blocks.length === 1 ? "paragraph" : "paragraphs"}
          {delta !== 0 && before.length > 0 && ` (${delta > 0 ? "+" : ""}${delta} since it was saved)`}
        </span>
        {audio && (
          <span className={changesAudio ? a.bodyWarn : undefined}>
            {audio.state === "current"
              ? changesAudio
                ? "· the audio play will go out of date if you save"
                : `· audio play matches this text${audio.minutes ? ` (${audio.minutes} min)` : ""}`
              : audio.state === "outdated"
                ? "· the audio play is already out of date"
                : "· audio play paused"}
          </span>
        )}
        <span className={a.bodyToggle}>
          <button type="button" className={view === "write" ? a.secondary : a.linkButton} onClick={() => setView("write")}>
            Write
          </button>
          <button type="button" className={view === "preview" ? a.secondary : a.linkButton} onClick={() => setView("preview")}>
            Preview
          </button>
        </span>
      </div>
      <div className={a.bodyPanes} data-view={view}>
        <textarea ref={box} name={name} value={text} rows={rows} onChange={(e) => setText(e.target.value)} className={`gu ${a.bodyText}`} />
        <div className={a.bodyPreview} aria-label="How readers will see it">
          <div className={`gu ${r.text}`}>
            {blocks.length ? (
              blocks.map((b, i) => (b.kind === "quote" ? <blockquote key={i}>{inline(b.text)}</blockquote> : <p key={i}>{inline(b.text)}</p>))
            ) : (
              <p className={a.mutedSmall}>The preview appears here as you write.</p>
            )}
          </div>
        </div>
      </div>
      {problems.length > 0 && (
        <div className={a.warn} role="status">
          <p>Check this text before saving:</p>
          <ul>
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
