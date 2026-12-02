"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PARTS, creditLine, type Part } from "@/lib/creators/open-parts";
import { pickProject } from "../actions";
import { INCOME_SHARE, OPEN_REWARDS, OPEN_RULES } from "@/config/open-projects";
import p from "../projects.module.css";

type Status = "open" | "signin" | "has_other" | "picked" | "making" | "published" | "closed";

// A project page for someone it isn't (yet) theirs: the four ways to make it theirs, the studio's groundwork, the
// credit as it will appear, and the pick box (or why it can't be picked now).
export default function PickArea(props: {
  slug: string;
  title: string;
  author: string;
  translator: string | null;
  lang: string;
  status: Status;
  pickedBy: string | null;
  pickedUntil: string | null;
  claimDays: number;
  rights: string;
  head: ReactNode;
  prepared: ReactNode;
  signIn: ReactNode;
}) {
  const router = useRouter();
  const [parts, setParts] = useState<Part[]>(["voice", "direction"]);
  const [name, setName] = useState("");
  const [showName, setShowName] = useState(true);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const canPick = props.status === "open";

  function toggle(id: Part) {
    setParts((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  }

  function pick(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData();
    parts.forEach((x) => form.append("parts", x));
    form.set("first_name", name);
    if (showName) form.set("show_name", "1");
    if (agree) form.set("agree", "1");
    start(async () => {
      const res = await pickProject(props.slug, form);
      if (!res.ok) return setError(res.error ?? "");
      router.refresh();
    });
  }

  const credit = creditLine(parts, name.trim() || "you");

  return (
    <div className={p.split}>
      <div className={p.mainCol}>
        {props.head}

        <section className={p.section} aria-labelledby="yours">
          <div>
            <h2 id="yours" className={p.h2}>
              Make it yours
            </h2>
            <p className={p.muted} style={{ margin: "4px 0 0" }}>
              Choose one or more. Each one adds your name to the credits.
            </p>
          </div>
          <div className={p.ways}>
            {PARTS.map((w) => (
              <label key={w.id} className={p.way}>
                <span className={p.wayTop}>
                  <b>{w.title}</b>
                  <input type="checkbox" checked={parts.includes(w.id)} onChange={() => toggle(w.id)} disabled={!canPick} />
                </span>
                <span>{w.what}</span>
                <span className={p.help}>
                  <b>We help:</b> {w.help}
                </span>
              </label>
            ))}
          </div>
        </section>

        {props.prepared}

        <section className={p.section} aria-labelledby="credit">
          <h2 id="credit" className={p.h2}>
            Your credit, as it will appear
          </h2>
          <div className={p.credits}>
            <span className={p[`script_${props.lang}`]} lang={props.lang} style={{ fontSize: 32, fontWeight: 600 }}>
              {props.title}
            </span>
            <span lang={props.lang} style={{ color: "#d8d4cb" }}>
              Story: {props.author}
              {props.translator && ` · Translation: ${props.translator}`}
            </span>
            <span style={{ fontSize: 20 }}>{credit}</span>
            <small>Made with Studio Saathi · jambuch.in</small>
          </div>
          <p className={p.muted} style={{ margin: 0 }}>
            The same lines go in the YouTube description.
          </p>
        </section>
      </div>

      <aside className={p.side} aria-label="Pick this project">
        {props.status === "open" && (
          <form onSubmit={pick} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <span className={p.open}>Open: nobody has picked it yet</span>
              <div style={{ fontFamily: "var(--font-heading)", fontSize: 30 }}>Free</div>
              <span className={p.muted}>We make it at our cost and publish it on our YouTube channel.</span>
            </div>
            <div className={p.muted} style={{ background: "var(--accent-tint)", borderRadius: 10, padding: "10px 12px", color: "var(--ink-mid)" }}>
              <b>What you get:</b> your name in the credits · your own copy and {OPEN_REWARDS.clips} clips to share · a director’s certificate · Saathi’s
              voice report · a creator page · a ₹{OPEN_REWARDS.voucherInr} voucher · {INCOME_SHARE.percent}% of the YouTube income for {INCOME_SHARE.years} years.
            </div>
            <ul className={p.muted} style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>One project at a time: picking this one is your one.</li>
              <li>
                Made episode by episode, about {OPEN_RULES.sessionHours} hours each; up to {OPEN_RULES.finishMonths} months for the whole story.
              </li>
              <li>
                {props.claimDays} days to make a start. We remind you a few days before; after that it goes back to the board.
              </li>
              <li>{props.rights}</li>
            </ul>
            <label className={p.field}>
              Your first name, for the credits
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required autoComplete="given-name" />
            </label>
            <label className={p.check}>
              <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} />
              <span>Show my first name on the projects board</span>
            </label>
            <label className={p.check}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>
                I am 18 or older and agree to the <Link href="/creators/projects/terms" target="_blank">Open projects terms</Link>: we publish it on our
                YouTube channel, and later versions (full pictures, AI clips, a film) may use my work, always with my credit; I get {INCOME_SHARE.percent}% of
                their YouTube income for {INCOME_SHARE.years} years.
              </span>
            </label>
            {error && (
              <p className={p.error} role="alert">
                {error}
              </p>
            )}
            <button type="submit" className={p.button} disabled={pending || !agree || !name.trim() || !parts.length} style={{ minHeight: 52, fontSize: 17 }}>
              {pending ? "Picking…" : "Pick this project"}
            </button>
          </form>
        )}
        {props.status === "signin" && (
          <>
            <span className={p.open}>Open</span>
            <p style={{ margin: 0 }}>Sign in to pick it. We send a short code to your email; no password is needed.</p>
            {props.signIn}
          </>
        )}
        {props.status === "has_other" && (
          <>
            <span className={p.open}>Open</span>
            <p style={{ margin: 0 }}>You already have a project. Finish it, or give it back, before picking another.</p>
            <Link className={p.ghost} href="/creators/projects">
              Back to the board
            </Link>
          </>
        )}
        {props.status === "picked" && (
          <>
            <p style={{ margin: 0 }}>
              Picked by <b>{props.pickedBy}</b>.
            </p>
            {props.pickedUntil && <p className={p.muted} style={{ margin: 0 }}>If it isn’t started by {props.pickedUntil}, it comes back to the board.</p>}
            <Link className={p.ghost} href="/creators/projects">
              See the open projects
            </Link>
          </>
        )}
        {props.status === "making" && <p style={{ margin: 0 }}>Being made in our studio{props.pickedBy ? <> with <b>{props.pickedBy}</b></> : ""}.</p>}
        {props.status === "published" && <p style={{ margin: 0 }}>Published on our YouTube channel.</p>}
        {props.status === "closed" && <p style={{ margin: 0 }}>Not open for picking right now.</p>}
      </aside>
    </div>
  );
}
