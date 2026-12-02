"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PARTS, creditLine, type Part } from "@/lib/creators/open-parts";
import Link from "next/link";
import { keepTake, recordingLinks, recordingsSent, releaseProject, sendDirection, sendEpisode, sendText, updateClaim, welcomed } from "../actions";
import { INCOME_SHARE, OPEN_REWARDS, OPEN_RULES } from "@/config/open-projects";
import type { Plan } from "@/lib/creators/open-plan";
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
  studioMonth: string | null; // when our studio makes it, if not this month (the credits pool)
  sent: { name: string; part: Part; at: string; chars: number | null }[];
};

// The writer's own project page: the 14-day clock, the steps and who does each, sending their part, their choices,
// and giving the project back.
export type TakeView = { id: number; scene: number; take: number; status: string; name: string; seconds: number | null; problems: string[]; notes: string[] };

export default function Tracker({ project, claim, takes, scenes, plan, welcomed: seen, head, prepared }: { project: { slug: string; title: string; lang: string }; claim: ClaimView; takes: TakeView[]; scenes: string[]; plan: Plan; welcomed: boolean; head: ReactNode; prepared: ReactNode }) {
  const [showWelcome, setShowWelcome] = useState(!seen);
  // The scenes that can be recorded now: those of the open episode.
  const openEp = plan.episodes.find((e) => e.state === "open") ?? null;
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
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
        {showWelcome && <Welcome title={project.title} plan={plan} firstName={claim.firstName} onClose={() => setShowWelcome(false)} />}
        {head}

        {claim.studioMonth && (
          <p className={p.muted} style={{ margin: 0 }}>
            You can record right away. Our studio makes the episodes from <b>{claim.studioMonth}</b>: we share our studio time fairly between all our directors.
          </p>
        )}
        {!making && <PlanPanel plan={plan} onDone={refresh} />}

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
                  {s.n === 2 && !making && <SendPart claim={claim} takes={takes} scenes={scenes} openEp={openEp} onDone={refresh} />}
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
        <Allowances />
        {!making && <Choices claim={claim} onDone={() => router.refresh()} />}
        {!making && <GiveBack onDone={() => router.push("/creators/projects")} />}
      </aside>
    </div>
  );
}

function SendPart({ claim, takes, scenes, openEp, onDone }: { claim: ClaimView; takes: TakeView[]; scenes: string[]; openEp: Plan["episodes"][number] | null; onDone: () => void }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 8 }}>
      {claim.parts.includes("voice") && <Recordings takes={takes} scenes={scenes} openEp={openEp} onDone={onDone} />}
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

// The recordings, scene by scene: up to 3 takes each, and Saathi's verdict on every take with its reasons.
function Recordings({ takes, scenes, openEp, onDone }: { takes: TakeView[]; scenes: string[]; openEp: Plan["episodes"][number] | null; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const count = Math.max(scenes.length, ...takes.map((t) => t.scene), 1);
  const allowed = openEp?.scenes ?? Array.from({ length: count + (scenes.length ? 0 : 1) }, (_, i) => i + 1);
  const firstOpen = allowed.find((n) => !takes.some((t) => t.scene === n && t.status === "good")) ?? allowed[0] ?? 1;
  const [scene, setScene] = useState(firstOpen);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const checking = takes.some((t) => t.status === "checking");

  // While Saathi listens, look again every 10 seconds (for up to 6 minutes).
  useEffect(() => {
    if (!checking) return;
    let n = 0;
    const id = setInterval(() => {
      n++;
      if (n > 36) clearInterval(id);
      onDone();
    }, 10_000);
    return () => clearInterval(id);
  }, [checking, onDone]);

  async function upload() {
    const files = Array.from(input.current?.files ?? []);
    if (!files.length) return setMsg({ ok: false, text: "Please choose your recording first." });
    setBusy(true);
    setMsg(null);
    const res = await recordingLinks(
      files.map((f) => f.name),
      scene,
    );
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
    const rec = done.length ? await recordingsSent(done, scene) : { ok: false, error: "The upload didn’t go through. Please try again." };
    setBusy(false);
    if (!rec.ok) return setMsg({ ok: false, text: rec.error ?? "" });
    setMsg({ ok: true, text: "Sent. Saathi is listening now: the verdict appears here in a minute or two, and by email." });
    if (input.current) input.current.value = "";
    onDone();
  }

  const sceneName = (n: number) => (scenes[n - 1] ? `Scene ${n} · ${scenes[n - 1]}` : `Scene ${n}`);
  const inScene = takes.filter((t) => t.scene === scene);

  return (
    <div className={p.panel}>
      <b>Your voice: the recordings</b>
      <span className={p.muted}>
        One file per scene (mp3, m4a, wav or ogg), up to 3 takes each. Record in a quiet room, with the phone about a hand’s width away. Saathi listens to every
        take for loudness, noise, pace, the language and the words, and says plainly what to change.
      </span>
      <label className={p.field}>
        Which scene is this?
        <select value={scene} onChange={(e) => setScene(Number(e.target.value))} style={{ minHeight: 44, borderRadius: 10, border: "1px solid var(--border-strong)", padding: "0 10px", font: "inherit" }}>
          {allowed.map((n) => {
            const t = takes.filter((x) => x.scene === n);
            const good = t.some((x) => x.status === "good");
            return (
              <option key={n} value={n}>
                {sceneName(n)}
                {t.length ? ` (${t.length} take${t.length === 1 ? "" : "s"}${good ? ", good" : ""})` : ""}
              </option>
            );
          })}
        </select>
      </label>
      <input ref={input} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.opus,.webm,.flac" aria-label="Choose a recording" disabled={inScene.length >= 3} />
      <div>
        <button type="button" className={p.button} onClick={upload} disabled={busy || inScene.length >= 3}>
          {busy ? "Sending…" : inScene.length ? `Send take ${inScene.length + 1}` : "Send this scene"}
        </button>
      </div>
      {inScene.length >= 3 && <p className={p.muted} style={{ margin: 0 }}>This scene has 3 takes, our limit: we’ll use the best one.</p>}
      {msg && <p className={msg.ok ? p.ok : p.error}>{msg.text}</p>}

      {takes.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          {takes.map((t) => (
            <li key={t.id} style={{ borderTop: "1px solid var(--border)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 4 }}>
              <span>
                <b>
                  {sceneName(t.scene)}, take {t.take}
                </b>{" "}
                <Verdict status={t.status} />
                {t.seconds ? <span className={p.muted}> · {Math.floor(t.seconds / 60)}:{String(Math.round(t.seconds % 60)).padStart(2, "0")}</span> : null}
              </span>
              {t.problems.map((x, i) => (
                <span key={`p${i}`} style={{ fontSize: 14, color: "var(--ink-mid)" }}>
                  {x}
                </span>
              ))}
              {t.notes.map((x, i) => (
                <span key={`n${i}`} className={p.muted}>
                  {x}
                </span>
              ))}
              {t.status === "retake" && <KeepIt id={t.id} onDone={onDone} />}
              {t.status === "kept" && <span className={p.muted}>You kept it as it is: our studio hears it with your note.</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Verdict({ status }: { status: string }) {
  const map: Record<string, { text: string; bg: string; fg: string }> = {
    checking: { text: "Saathi is listening…", bg: "#f2ebf8", fg: "#6a4190" },
    good: { text: "Good take", bg: "#e6f3e8", fg: "#2f7a3e" },
    retake: { text: "One more take?", bg: "#fbf3dc", fg: "#7a5410" },
    kept: { text: "Kept by you", bg: "#e3ecea", fg: "#1e5c57" },
    unreadable: { text: "Couldn’t open it", bg: "#f6e6e9", fg: "#7d2e3a" },
    not_checked: { text: "A person will listen", bg: "#edeae2", fg: "#55605d" },
  };
  const v = map[status] ?? map.not_checked;
  return <span style={{ fontSize: 13, fontWeight: 600, background: v.bg, color: v.fg, borderRadius: 999, padding: "2px 10px" }}>{v.text}</span>;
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

// The first time the director opens their project: what they can do, in plain words (owner, 4 Dec 2026).
function Welcome({ title, plan, firstName, onClose }: { title: string; plan: Plan; firstName: string; onClose: () => void }) {
  const [pending, start] = useTransition();
  const weeks = Math.max(1, Math.ceil(plan.days / 5));
  return (
    <section className={p.panel} aria-labelledby="welcome" style={{ borderColor: "var(--gc, var(--accent))", borderWidth: 2, gap: 10 }}>
      <h2 id="welcome" className={p.h2} style={{ fontSize: 26 }}>
        Thank you for choosing {title}, {firstName}. From today, you are its director.
      </h2>
      <p style={{ margin: 0 }}>
        <b>What you can do:</b> lend it your voice, tell it your way, take it into another language, or choose its music and pictures. Saathi guides
        you at every step, and tells you why.
      </p>
      <p style={{ margin: 0 }}>
        <b>How long:</b> {plan.episodes.length === 1 ? "this story is one episode" : `this story is ${plan.episodes.length} episodes`}. At about{" "}
        {plan.sessionHours} hours a day, you can finish it in about {plan.days === 1 ? "a day" : `${weeks} week${weeks > 1 ? "s" : ""}`}. There’s no
        rush: you have until {longDate(plan.finishBy)}.
      </p>
      <p style={{ margin: 0 }}>
        <b>What it costs you:</b> nothing. We make it at our cost.
      </p>
      <p style={{ margin: 0 }}>
        <b>What you get:</b> your name in the credits beside the author’s, for good; your own copy to share with your family and friends; a director’s
        certificate; Saathi’s report on your voice; a ₹{OPEN_REWARDS.voucherInr} voucher for a story of your own; and {INCOME_SHARE.percent}% of the
        YouTube income for {INCOME_SHARE.years} years. <Link href="/creators/projects/terms">The terms, in plain words</Link>
      </p>
      <p style={{ margin: 0 }}>
        <b>Your first step:</b> {plan.episodes[0]?.scenes?.length ? `record scene ${plan.episodes[0].scenes[0]} of ${plan.episodes[0].title.toLowerCase()}` : "send your first part"}, below. It takes
        about 10 minutes.
      </p>
      <div>
        <button type="button" className={p.button} disabled={pending} onClick={() => start(async () => { await welcomed(); onClose(); })}>
          Let’s begin
        </button>
      </div>
    </section>
  );
}

// Saathi's plan: each episode's state, and sending the open one to the studio.
function PlanPanel({ plan, onDone }: { plan: Plan; onDone: () => void }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className={p.section} aria-labelledby="plan">
      <div>
        <h2 id="plan" className={p.h2}>
          Saathi’s plan for you
        </h2>
        <p className={p.muted} style={{ margin: "4px 0 0" }}>
          One episode at a time, about {plan.sessionHours} hours each. When you send one, the next opens {OPEN_RULES.episodeLockHours} hours later, so
          Saathi can listen and our studio can make it properly. Finish by {longDate(plan.finishBy)}.
        </p>
      </div>
      <ol className={p.prep} style={{ listStyle: "none", padding: 0 }}>
        {plan.episodes.map((e) => (
          <li key={e.n} style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center", justifyContent: "space-between" }}>
            <span>
              <b>{e.title}</b>
              {e.scenes && <span className={p.muted}> · scenes {e.scenes[0]}–{e.scenes.at(-1)}</span>}
              {e.minutes ? <span className={p.muted}> · ≈ {e.minutes} min</span> : null}
            </span>
            {e.state === "sent" && <span className={p.ok}>✓ Sent {shortDate(e.sentAt!)}: with our studio</span>}
            {e.state === "locked" && <span className={p.muted}>Opens {shortDate(e.opensAt!)}</span>}
            {e.state === "waiting" && <span className={p.muted}>After episode {e.n - 1}</span>}
            {e.state === "open" && (
              <button
                type="button"
                className={p.button}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await sendEpisode(e.n);
                    setMsg(r.ok ? { ok: true, text: `${e.title} is with our studio. Thank you!` } : { ok: false, text: r.error ?? "" });
                    if (r.ok) onDone();
                  })
                }
              >
                Send {e.title.toLowerCase()} to the studio
              </button>
            )}
          </li>
        ))}
      </ol>
      {msg && <p className={msg.ok ? p.ok : p.error}>{msg.text}</p>}
    </section>
  );
}

// The director's allowances, in plain words.
function Allowances() {
  return (
    <div className={p.muted} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <b style={{ color: "var(--ink)" }}>Your allowances</b>
      <span>{OPEN_RULES.takesPerScene} takes for each scene</span>
      <span>{OPEN_RULES.changeRoundsPerEpisode} round of changes for each episode</span>
      <span>Up to {OPEN_RULES.repaintsPerProject} pictures repainted at your request</span>
      <span>Pictures for the whole story are painted at the end</span>
    </div>
  );
}

const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const shortDate = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

// "Keep this take: it was meant": when the pause or the softness was on purpose.
function KeepIt({ id, onDone }: { id: number; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <span>
        <button type="button" className={p.ghost} style={{ minHeight: 36, fontSize: 14 }} onClick={() => setOpen(true)}>
          Keep this take: it was meant
        </button>
      </span>
    );
  }
  return (
    <span style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="What was meant? (for example: the long pause is Ali’s grief)" style={{ flex: "1 1 260px", minHeight: 36, padding: "0 10px", borderRadius: 8, border: "1px solid var(--border-strong)", font: "inherit" }} />
      <button type="button" className={p.button} style={{ minHeight: 36 }} disabled={pending} onClick={() => start(async () => { await keepTake(id, note); onDone(); })}>
        Keep it
      </button>
    </span>
  );
}
