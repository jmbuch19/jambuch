"use client";

import { startTransition, useActionState, useEffect, useMemo, useState, type FormEvent } from "react";
import { submitBrief, type BriefState } from "./actions";
import { SpamCheckBox, sendLabel, useSpamCheck } from "../../spam-check";
import f from "./film.module.css";
import { isSettled, isShown } from "@/engine-mirror/engine/filmbrief.mjs";

type When = Record<string, string[]>;
type Opt = { id: string; label: string; hint?: string; benchmark?: boolean; avoid?: boolean; when?: When };
type Q = { id: string; q: string; type: "one" | "many" | "text"; options?: Opt[]; ask_self: string; ask_crew: string; default_owner: string; when?: When; examples?: string[]; long?: boolean; required?: boolean };
type Dept = { id: string; name: string; why: string; questions: Q[] };
type Answer = { choice: string[]; other: string; why: string; decides: string; skip?: boolean };
const DRAFT = "film-brief-draft";
// The craft departments: what the benchmark film (a comedy) can lend a film of another genre (engine, 11 Dec 2026).
const CRAFT = ["people", "space", "camera", "perf", "prod", "rights"];

export default function BriefForm({ departments, owners }: { departments: Dept[]; owners: string[] }) {
  const [state, action, pending] = useActionState<BriefState, FormData>(submitBrief, { status: "idle" });
  const check = useSpamCheck("film_brief");
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [film, setFilm] = useState("");
  // Genre first: a question or option with `when` shows only once the chosen genre matches (engine/filmbrief.mjs).
  const shown = useMemo(() => departments.map((d) => ({ ...d, questions: d.questions.filter((q) => isShown(q, answers)).map((q) => (q.options ? { ...q, options: q.options.filter((o) => isShown(o, answers)) } : q)).filter((q) => q.type === "text" || (q.options || []).length >= 2 || ((q.options || []).length === 1 && q.type === "many")) })).filter((d) => d.questions.length), [departments, answers]);
  const total = shown.reduce((n, d) => n + d.questions.length, 0);
  // Settled: answered, or marked not needed (a question every film needs can never be skipped).
  const done = shown.reduce((n, d) => n + d.questions.filter((q) => isSettled(answers[q.id], q)).length, 0);

  // The visitor's draft stays in this browser until it is sent.
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null");
      if (d) { setAnswers(d.answers || {}); setFilm(d.film || ""); }
    } catch {}
  }, []);
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify({ answers, film })); } catch {} }, [answers, film]);
  useEffect(() => {
    if (state.status === "error") check.reset();
    if (state.status === "sent") { try { localStorage.removeItem(DRAFT); } catch {} }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the result changes
  }, [state]);

  const get = (id: string): Answer => answers[id] ?? { choice: [], other: "", why: "", decides: "" };
  const put = (id: string, patch: Partial<Answer>) => setAnswers((a) => ({ ...a, [id]: { ...get(id), ...patch } }));
  const toggle = (q: Q, opt: string) => {
    const c = get(q.id).choice;
    put(q.id, { choice: q.type === "one" ? (c.includes(opt) ? [] : [opt]) : c.includes(opt) ? c.filter((x) => x !== opt) : [...c, opt], skip: false });
  };
  // Not needed clears what was given, as a pick or words clear Not needed.
  const skip = (q: Q) => { const on = !get(q.id).skip; put(q.id, on ? { skip: true, choice: [], other: "" } : { skip: false }); };
  const useBenchmark = () => {
    const next = { ...answers };
    const g = departments.flatMap((d) => d.questions).find((q) => q.id === "genre");
    const benchGenre = (g?.options || []).filter((o) => o.benchmark).map((o) => o.id);
    if (g && !(next.genre && next.genre.choice.length)) next.genre = { choice: benchGenre, other: "", why: "", decides: "" };
    // The benchmark is a comedy: a film of another genre takes only its craft choices, never its story or tone.
    const sameGenre = (next.genre?.choice || []).some((c) => benchGenre.includes(c));
    for (const d of departments) for (const q of d.questions) {
      if (q.id === "genre" || !isShown(q, next) || (!sameGenre && !CRAFT.includes(d.id))) continue;
      const a = next[q.id];
      if (a && (a.choice.length || a.other.trim() || a.skip)) continue;
      const pick = (q.options || []).filter((o) => o.benchmark && isShown(o, next)).map((o) => o.id);
      if (pick.length) next[q.id] = { choice: q.type === "one" ? pick.slice(0, 1) : pick, other: "", why: "", decides: "" };
    }
    setAnswers(next);
  };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    // Only what this film is asked is sent: answers to questions hidden by the genre, and picks that do not fit it, stay
    // in the draft but never reach the brief (the studio page does the same, 11 Dec 2026).
    const clean: Record<string, Answer> = {};
    for (const q of shown.flatMap((d) => d.questions)) {
      const a = answers[q.id];
      if (!a) continue;
      const ok = new Set((q.options || []).map((o) => o.id));
      const choice = q.type === "text" ? [] : a.choice.filter((c) => ok.has(c));
      const other = a.other.trim(), why = a.why.trim(), skipped = a.skip === true && !q.required && !choice.length && !other;
      if (!choice.length && !other && !why && !skipped) continue;
      clean[q.id] = { choice, other, why, decides: a.decides || q.default_owner || "", ...(skipped && { skip: true }) };
    }
    data.set("answers", JSON.stringify(clean));
    startTransition(() => action(data));
  }

  if (state.status === "sent") {
    return (
      <div className={f.sent} role="status">
        <p>Your film is directed. Thank you.</p>
        <span>We read every brief ourselves and will write to you with a plan and a price.</span>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className={f.form}>
      <div className={f.progress} aria-live="polite">
        <b>{done}</b> of {total} decisions made
        <span className={f.bar}><i style={{ width: `${(100 * done) / total}%` }} /></span>
        <button type="button" className={f.small} onClick={useBenchmark}>Fill the rest from our benchmark film</button>
      </div>

      <label className={f.field}>
        <span>Your film’s name</span>
        <input name="film" value={film} onChange={(e) => setFilm(e.target.value)} maxLength={200} required />
      </label>

      {shown.map((d) => (
        <section key={d.id} className={f.dept} aria-labelledby={`d-${d.id}`}>
          <h2 id={`d-${d.id}`}>{d.name}</h2>
          <p className={f.why}>{d.why}</p>
          {d.questions.map((q) => {
            const a = get(q.id);
            const skipped = !!a.skip && !q.required;
            const placeholder = q.type === "text" ? (q.examples ? `e.g. ${q.examples[0]}` : q.long ? "Write it here, one line each" : "Write it here") : "Or in your own words";
            const onOther = (v: string) => put(q.id, v.trim() ? { other: v, skip: false } : { other: v });
            return (
              <fieldset key={q.id} className={`${f.q}${skipped ? ` ${f.skipped}` : ""}`}>
                <legend>{q.q}</legend>
                <div className={f.qmeta}>
                  {q.required ? <span className={f.need}>Needed for every film</span> : <button type="button" className={f.skip} aria-pressed={skipped} onClick={() => skip(q)}>Not needed</button>}
                </div>
                {q.type !== "text" && (
                  <div className={f.chips}>
                    {(q.options || []).map((o) => (
                      <button key={o.id} type="button" className={f.chip} aria-pressed={a.choice.includes(o.id)} onClick={() => toggle(q, o.id)}>
                        {o.benchmark && <span className={f.bench}>Our pick</span>}
                        {o.avoid && <span className={f.avoid}>Not recommended</span>}
                        <span>{o.label}</span>
                        {o.hint && <small>{o.hint}</small>}
                      </button>
                    ))}
                  </div>
                )}
                {q.long
                  ? <textarea className={`${f.other} ${f.long}`} aria-label={q.q} placeholder={placeholder} value={a.other} onChange={(e) => onOther(e.target.value)} rows={q.id === "logline" || q.id === "theme" ? 3 : 5} maxLength={6000} />
                  : <input className={f.other} aria-label={q.type === "text" ? q.q : "In your own words"} placeholder={placeholder} value={a.other} onChange={(e) => onOther(e.target.value)} maxLength={2000} />}
                <details className={f.more}>
                  <summary>Ask yourself · Ask your team · Why</summary>
                  <p><b>Ask yourself.</b> {q.ask_self}</p>
                  <p><b>Ask your team.</b> {q.ask_crew}</p>
                  <div className={f.row}>
                    <textarea aria-label="Why this choice" placeholder="Why this choice (optional)" value={a.why} onChange={(e) => put(q.id, { why: e.target.value })} maxLength={2000} />
                    <select aria-label="Who decides" value={a.decides || q.default_owner || ""} onChange={(e) => put(q.id, { decides: e.target.value })}>
                      <option value="">Who decides</option>
                      {owners.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  </div>
                </details>
              </fieldset>
            );
          })}
        </section>
      ))}

      <section className={f.dept} aria-labelledby="d-you">
        <h2 id="d-you">Where we reply</h2>
        <div className={f.contact}>
          <label className={f.field}><span>Your name</span><input name="name" maxLength={120} autoComplete="name" /></label>
          <label className={f.field}><span>Email</span><input name="email" type="email" maxLength={200} required autoComplete="email" /></label>
          <label className={f.field}><span>Phone (optional)</span><input name="phone" maxLength={40} autoComplete="tel" /></label>
        </div>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" className={f.hp} aria-hidden="true" />
        <SpamCheckBox check={check} noteClass={f.note} />
        {state.status === "error" && <p className={f.error} role="alert">{state.message}</p>}
        <button type="submit" className={f.send} disabled={pending || check.status === "waiting"}>{sendLabel(check, pending, "Send my film brief")}</button>
        <p className={f.note}>Sending this asks for nothing to be made yet: we reply with a plan and a price first.</p>
      </section>
    </form>
  );
}
