"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { AdminChapter } from "@/lib/admin-library";
import { setChapterStatus, setPublished } from "../../../actions";
import a from "../../../admin.module.css";
import l from "../library.module.css";

const STATUS = [
  { value: "ready", label: "Ready to read" },
  { value: "drafting", label: "On the translator’s desk" },
  { value: "later", label: "Still ahead" },
];

const AUDIO: Record<AdminChapter["audio"], { dot: string; text: string }> = {
  current: { dot: l.ok, text: "audio play" },
  outdated: { dot: l.warn, text: "audio play outdated: the text changed" },
  paused: { dot: l.off, text: "audio play paused" },
  none: { dot: l.off, text: "no audio play" },
};

// One line per chapter: what it is, where it stands, and the quick changes.
export default function ChapterRows({
  rows,
  hasFeed,
  spotifyByHand,
  producing,
  readable,
}: {
  rows: AdminChapter[];
  hasFeed: boolean;
  spotifyByHand: boolean; // the book's Spotify episodes are uploaded by hand: each chapter keeps its episode link
  producing: boolean; // the book has audio plays, so a ready chapter without one is a gap
  readable: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const act = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  };

  return (
    <>
      {error && (
        <p className={a.error} role="alert">
          {error}
        </p>
      )}
      <ul className={l.rows}>
        {rows.map((c) => {
          const edit = `/admin/chapters/${c.id}`;
          const audio = AUDIO[c.audio];
          const textMissing = c.status === "ready" && c.paragraphs === 0;
          return (
            <li key={c.id} className={c.published ? l.row : l.rowHidden}>
              <span className={c.section ? l.numSection : `gu ${l.num}`}>{c.label}</span>
              <div>
                <Link href={edit} className={`gu ${l.rowTitle}`}>
                  {c.title || "(untitled)"}
                </Link>
                {(c.titleOriginal || (c.status === "drafting" && c.expected)) && (
                  <span className={l.rowNote}>
                    {c.titleOriginal}
                    {c.titleOriginal && c.status === "drafting" && c.expected ? " · " : ""}
                    {c.status === "drafting" && c.expected}
                  </span>
                )}
                <div className={l.signals}>
                  <span className={l.sig}>
                    <i className={`${l.dot} ${c.published ? l.ok : l.off}`} />
                    {c.published ? "on the site" : "hidden"}
                  </span>
                  <Link href={edit} className={l.sig} title="The text: paragraphs as readers see them">
                    <i className={`${l.dot} ${textMissing ? l.warn : c.paragraphs ? l.ok : l.off}`} />
                    {c.paragraphs ? `${c.paragraphs} paragraphs` : textMissing ? "ready but no text" : "no text yet"}
                  </Link>
                  {(producing || c.audio !== "none") && c.paragraphs > 0 && (
                    <Link href="/admin/audio" className={l.sig}>
                      <i className={`${l.dot} ${c.audio === "none" && c.status === "ready" && producing ? l.warn : audio.dot}`} />
                      {audio.text}
                      {c.audio === "current" && c.audioMinutes ? ` · ${c.audioMinutes} min` : ""}
                    </Link>
                  )}
                  {hasFeed && c.audio !== "none" && (
                    <Link href="/admin/podcast" className={l.sig}>
                      <i className={`${l.dot} ${c.episode ? l.ok : l.off}`} />
                      {c.episode ? "podcast episode" : "not in the podcast"}
                    </Link>
                  )}
                  {spotifyByHand && (c.spotifyEpisode || c.status === "ready") && (
                    <Link href={edit} className={l.sig} title="Its Spotify episode link, in the chapter’s details">
                      <i
                        className={`${l.dot} ${
                          c.spotifyEpisode
                            ? c.status === "ready" && c.published && c.paragraphs > 0
                              ? l.ok
                              : l.warn
                            : c.published && c.paragraphs > 0
                              ? l.warn
                              : l.off
                        }`}
                      />
                      {c.spotifyEpisode
                        ? c.status === "ready" && c.published && c.paragraphs > 0
                          ? "on Spotify"
                          : "on Spotify, not on the site"
                        : "no Spotify episode link"}
                    </Link>
                  )}
                </div>
              </div>
              <div className={l.rowActions}>
                <select
                  aria-label={`Status of ${c.title}`}
                  value={c.status}
                  disabled={pending}
                  onChange={(e) => act(() => setChapterStatus([c.id], e.target.value))}
                >
                  {STATUS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <button type="button" className={a.linkButton} disabled={pending} onClick={() => act(() => setPublished("chapters", [c.id], !c.published))}>
                  {c.published ? "Hide" : "Show"}
                </button>
                <Link href={edit}>Edit</Link>
                {readable && c.published && c.status === "ready" && c.readerPath && (
                  <a href={c.readerPath} target="_blank" rel="noopener noreferrer">
                    View ↗
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
