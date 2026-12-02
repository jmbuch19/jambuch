"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PARTS, creditLine, type Part } from "@/lib/creators/open-parts";
import { recordingLinks, recordingsSent, releaseProject, sendDirection, sendText, updateClaim } from "../actions";
import p from "../projects.module.css";

type ClaimView = {
  parts: Part[];
  state: string;
  started: boolean;
  daysLeft: number;
  until: string;
  firstName: string;
  showName: boolean;
  creditName: string;
  directionNotes: string;
  sent: { name: string; part: Part; at: string; chars: number | null }[];
};

// The writer's own project page: the 14-day clock, the steps and who does each, sending their part, their choices,
// and giving the project back.
export default function Tracker({ project, claim, head, prepared }: { project: { slug: string; title: string; lang: string }; claim: ClaimView; head: ReactNode; prepared: ReactNode }) {
  const router = useRouter();
  const making = claim.state === "making";
  const credit = creditLine(claim.parts, claim.creditName || claim.firstName);
  const step = making ? 3 : 2; // the step happening now
  const STEPS: { n: number; title: string; who: "you" | "saathi" | "studio"; whoText: string; text: string }[] = [
    { n: 1, title: "You picked it", who: "you", whoText: "You", text: claim.started ? "Started: the project is yours until it is finished." : `Make a start by ${claim.until}.` },
    { n: 2, title: "Your part", who: "you", whoText: "You · now", text: "Send what you chose below. We listen to or read each piece and tell you if anything needs another go." },
    { n: 3, title: "The plan: mood map and pictures", who: "saathi", whoText: "Saathi drafts · you approve · our director signs", text: "Music, sounds and the look of each scene, explained choice by choice." },
    { n: 4, title: "Made in our studio", who: "studio", whoText: "Studio", text: "Soundtrack mixed and checked line by line; every painting checked at full size; the video built with your credits." },
    { n: 5, title: "Your preview", who: "you", whoText: "You", text: "Watch it before anyone else. One round of changes, free." },
    { n: 6, title: "On YouTube", who: "studio", whoText: "Studio", text: "We tell you the day it goes live, with a thumbnail and a message to share." },
  ];

  return (
    <div className={p.split}>
      <div className={p.mainCol}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "20px 32px", alignItems: "center", justifyContent: "space-between" }}>
          <p className={p.eyebrow}>Your project</p>
          {claim.state === "active" && !claim.started && (
            <div className={p.count}>
              <div className={p.ring} style={{ background: `conic-gradient(var(--accent) 0 ${Math.round((claim.daysLeft / 14) * 100)}%, var(--accent-tint) 0 100%)` }}>
                <span>{claim.daysLeft}</span>
              </div>
              <div>
                <b>days to make a start</b>
                <div className={p.muted}>Send your first part by {claim.until}</div>
              </div>
            </div>
          )}
        </div>
        {head}

        <section className={p.section} aria-labelledby="steps">
          <h2 id="steps" className={p.h2}>
            The steps, and who does each
          </h2>
          <ol className={p.steps}>
            {STEPS.map((s) => (
              <li key={s.n} className={p.step}>
                <div className={p.rail}>
                  <span className={`${p.dot} ${s.n < step || (s.n === 1 && claim.started) ? p.dotDone : s.n === step ? p.dotNow : ""}`}>{s.n < step || (s.n === 1 && claim.started) ? "✓" : s.n}</span>
                </div>
                <div className={p.stepBody}>
                  <div>
                    <b>{s.title}</b>
                    <span className={`${p.who} ${s.who === "you" ? p.whoYou : s.who === "saathi" ? p.whoSaathi : p.whoStudio}`}>{s.n === 2 && making ? "You · done" : s.whoText}</span>
                  </div>
                  <span className={p.muted}>{s.text}</span>
                  {s.n === 2 && !making && <SendPart claim={claim} onDone={() => router.refresh()} />}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {prepared}
      </div>

      <aside className={p.side} aria-label="Your choices">
        <div className={p.credits} style={{ padding: 20 }}>
          <small>Your credit</small>
          <span lang={project.lang} className={p[`script_${project.lang}`]} style={{ fontSize: 22 }}>
            {project.title}
          </span>
          <span style={{ fontSize: 17 }}>{credit}</span>
        </div>
        {!making && <Choices claim={claim} onDone={() => router.refresh()} />}
        {!making && <GiveBack onDone={() => router.push("/creators/projects")} />}
      </aside>
    </div>
  );
}

function SendPart({ claim, onDone }: { claim: ClaimView; onDone: () => void }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 8 }}>
      {claim.parts.includes("voice") && <Recordings sent={claim.sent.filter((s) => s.part === "voice")} onDone={onDone} />}
      {claim.parts.includes("telling") && <TextPart part="telling" label="Your telling: the adapted text" sent={claim.sent.filter((s) => s.part === "telling")} onDone={onDone} />}
      {claim.parts.includes("language") && <TextPart part="language" label="Your translation" sent={claim.sent.filter((s) => s.part === "language")} onDone={onDone} />}
      {claim.parts.includes("direction") && <Direction notes={claim.directionNotes} onDone={onDone} />}
    </div>
  );
}

function Sent({ items }: { items: ClaimView["sent"] }) {
  if (!items.length) return null;
  return (
    <ul className={p.sentList}>
      {items.map((s, i) => (
        <li key={i}>
          {s.name}
          {s.chars ? ` · ${s.chars.toLocaleString("en-IN")} characters` : ""} · {s.at}
        </li>
      ))}
    </ul>
  );
}

function Recordings({ sent, onDone }: { sent: ClaimView["sent"]; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function upload() {
    const files = Array.from(input.current?.files ?? []);
    if (!files.length) return setMsg({ ok: false, text: "Please choose your recordings first." });
    setBusy(true);
    setMsg(null);
    const res = await recordingLinks(files.map((f) => f.name));
    if (!res.ok || !res.links) {
      setBusy(false);
      return setMsg({ ok: false, text: res.error ?? "" });
    }
    const done: { key: string; name: string; bytes: number }[] = [];
    for (const l of res.links) {
      const f = files.find((x) => x.name === l.name);
      if (!f) continue;
      const put = await fetch(l.url, { method: "PUT", body: f }).catch(() => null);
      if (put?.ok) done.push({ key: l.key, name: f.name, bytes: f.size });
    }
    const rec = done.length ? await recordingsSent(done) : { ok: false, error: "The upload didn’t go through. Please try again." };
    setBusy(false);
    if (!rec.ok) return setMsg({ ok: false, text: rec.error ?? "" });
    setMsg({ ok: true, text: `${done.length} recording${done.length === 1 ? "" : "s"} sent. Thank you.` });
    if (input.current) input.current.value = "";
    onDone();
  }

  return (
    <div className={p.panel}>
      <b>Your voice: the recordings</b>
      <span className={p.muted}>
        One file per scene is easiest (mp3, m4a, wav or ogg). Record in a quiet room, with the phone about a hand’s width away. We listen to each one for pace,
        clarity and noise.
      </span>
      <input ref={input} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.opus,.webm,.flac" multiple aria-label="Choose recordings" />
      <div>
        <button type="button" className={p.button} onClick={upload} disabled={busy}>
          {busy ? "Sending…" : "Send recordings"}
        </button>
      </div>
      {msg && <p className={msg.ok ? p.ok : p.error}>{msg.text}</p>}
      <Sent items={sent} />
    </div>
  );
}

function TextPart({ part, label, sent, onDone }: { part: "telling" | "language"; label: string; sent: ClaimView["sent"]; onDone: () => void }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className={p.panel}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData();
        form.set("text", text);
        start(async () => {
          const res = await sendText(part, form);
          if (!res.ok) return setMsg({ ok: false, text: res.error ?? "" });
          setMsg({ ok: true, text: "Sent. We read it and tell you if anything needs a second look." });
          setText("");
          onDone();
        });
      }}
    >
      <label className={p.field}>
        {label} ({text.length.toLocaleString("en-IN")} characters)
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div>
        <button type="submit" className={p.button} disabled={pending || text.trim().length < 200}>
          {pending ? "Sending…" : "Send"}
        </button>
      </div>
      {msg && <p className={msg.ok ? p.ok : p.error}>{msg.text}</p>}
      <Sent items={sent} />
    </form>
  );
}

function Direction({ notes, onDone }: { notes: string; onDone: () => void }) {
  const [text, setText] = useState(notes);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className={p.panel}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData();
        form.set("notes", text);
        start(async () => {
          const res = await sendDirection(form);
          if (!res.ok) return setMsg({ ok: false, text: res.error ?? "" });
          setMsg({ ok: true, text: "Saved. We start the plan from these." });
          onDone();
        });
      }}
    >
      <label className={p.field}>
        Your direction: voices, music, sounds, the look of the pictures
        <textarea rows={5} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} placeholder="For example: a slow, warm narrator; almost no music until the last scene; pictures like old watercolours." />
      </label>
      <div>
        <button type="submit" className={p.button} disabled={pending || text.trim().length < 20}>
          {pending ? "Saving…" : "Save my direction"}
        </button>
      </div>
      {msg && <p className={msg.ok ? p.ok : p.error}>{msg.text}</p>}
    </form>
  );
}

function Choices({ claim, onDone }: { claim: ClaimView; onDone: () => void }) {
  const [parts, setParts] = useState<Part[]>(claim.parts);
  const [showName, setShowName] = useState(claim.showName);
  const [creditName, setCreditName] = useState(claim.creditName);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData();
        parts.forEach((x) => form.append("parts", x));
        if (showName) form.set("show_name", "1");
        form.set("credit_name", creditName);
        start(async () => {
          const res = await updateClaim(form);
          setMsg(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error ?? "" });
          if (res.ok) onDone();
        });
      }}
    >
      <b>Your choices</b>
      {PARTS.map((w) => (
        <label key={w.id} className={p.check}>
          <input type="checkbox" checked={parts.includes(w.id)} onChange={() => setParts((x) => (x.includes(w.id) ? x.filter((y) => y !== w.id) : [...x, w.id]))} />
          <span>{w.title}</span>
        </label>
      ))}
      <label className={p.field}>
        Name in the credits (if not just your first name)
        <input value={creditName} maxLength={80} onChange={(e) => setCreditName(e.target.value)} placeholder={claim.firstName} />
      </label>
      <label className={p.check}>
        <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} />
        <span>Show my first name on the board</span>
      </label>
      <div>
        <button type="submit" className={p.ghost} disabled={pending || !parts.length}>
          {pending ? "Saving…" : "Save choices"}
        </button>
      </div>
      {msg && <p className={msg.ok ? p.ok : p.error}>{msg.text}</p>}
    </form>
  );
}

function GiveBack({ onDone }: { onDone: () => void }) {
  const [sure, setSure] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className={p.muted}>
      {!sure ? (
        <button type="button" className={p.ghost} onClick={() => setSure(true)}>
          Give it back to the board
        </button>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span>Someone else can then pick it. Anything you sent stays with us only for this project, and is deleted.</span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className={p.button} disabled={pending} onClick={() => start(async () => { await releaseProject(); onDone(); })}>
              Yes, give it back
            </button>
            <button type="button" className={p.ghost} onClick={() => setSure(false)}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
