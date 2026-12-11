"use client";

import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { submitFix, type FixState } from "./actions";
import { SpamCheckBox, sendLabel, useSpamCheck } from "../../spam-check";
import f from "../../creators/film/film.module.css";
import x from "./fix.module.css";
import { toSeconds } from "@/engine-mirror/engine/corrections.mjs";

type Kind = { id: string; en: string; gu: string };
type Item = { n: number; at: string; kind: string; now: string; want: string; ref: string; again?: number };
const blank = (n: number): Item => ({ n, at: "", kind: "text", now: "", want: "", ref: "" });

export default function FixForm({ token, round, kinds, earlier, lengthS }: { token: string; round: number; kinds: Kind[]; earlier: { n: number; at?: string; want: string }[]; lengthS: number }) {
  const [state, action, pending] = useActionState<FixState, FormData>(submitFix.bind(null, token), { status: "idle" });
  const check = useSpamCheck("corrections");
  const DRAFT = `fix-draft-${token}-${round}`;
  const [items, setItems] = useState<Item[]>([blank(1)]);
  const [general, setGeneral] = useState("");

  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null");
      if (d?.items?.length) { setItems(d.items); setGeneral(d.general || ""); }
    } catch {}
  }, [DRAFT]);
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify({ items, general })); } catch {} }, [DRAFT, items, general]);
  useEffect(() => {
    if (state.status === "error") check.reset();
    if (state.status === "sent") { try { localStorage.removeItem(DRAFT); } catch {} }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the result changes
  }, [state]);

  if (state.status === "sent") {
    return (
      <p className={x.done} role="status">
        Thank you. We have your corrections (round {state.round} of 2) and will write when the corrected version is ready.
        <br /><span lang="gu">આભાર. તમારા સુધારા મળી ગયા છે; સુધારેલી આવૃત્તિ તૈયાર થશે ત્યારે અમે લખીશું.</span>
      </p>
    );
  }

  const put = (i: number, patch: Partial<Item>) => setItems((a) => a.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const add = () => setItems((a) => (a.length >= 60 ? a : [...a, blank(Math.max(...a.map((it) => it.n)) + 1)]));
  const remove = (i: number) => setItems((a) => (a.length === 1 ? [blank(1)] : a.filter((_, j) => j !== i)));
  const timed = (k: string) => k !== "length" && k !== "other";
  const badTime = (it: Item) => it.at !== "" && (toSeconds(it.at) == null || (lengthS > 0 && (toSeconds(it.at) ?? 0) > lengthS + 1));
  const filled = items.filter((it) => it.want.trim());

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const clean = filled.map(({ ref, again, ...it }) => ({ ...it, at: it.at.trim(), now: it.now.trim(), want: it.want.trim(), ...(ref.trim() && { ref: ref.trim() }), ...(again && { again }) }));
    fd.set("items", JSON.stringify(clean));
    fd.set("general", general);
    startTransition(() => action(fd));
  };

  return (
    <form className={f.form} onSubmit={submit} noValidate>
      {round === 2 && (
        <p className={x.note}>
          Round 2 of 2: only what is still not right, or what we missed. For a round-1 correction that is still wrong, pick it in
          “Still not right”. After this, anything more comes by email with your files attached.
        </p>
      )}
      {items.map((it, i) => (
        <fieldset key={it.n} className={f.q}>
          <legend>Correction {i + 1}</legend>
          <div className={x.row}>
            <label className={x.small}>Time / સમય
              <input inputMode="numeric" placeholder="19:22" value={it.at} onChange={(e) => put(i, { at: e.target.value })} aria-invalid={badTime(it) || undefined} disabled={!timed(it.kind)} />
            </label>
            <label className={x.grow}>What it is / શું છે
              <select value={it.kind} onChange={(e) => put(i, { kind: e.target.value })}>
                {kinds.map((k) => <option key={k.id} value={k.id}>{k.en} / {k.gu}</option>)}
              </select>
            </label>
            {round === 2 && earlier.length > 0 && (
              <label className={x.grow}>Still not right
                <select value={it.again ?? ""} onChange={(e) => put(i, { again: e.target.value ? Number(e.target.value) : undefined })}>
                  <option value="">— a new one —</option>
                  {earlier.map((p) => <option key={p.n} value={p.n}>#{p.n} {p.at ?? ""} {p.want.slice(0, 40)}</option>)}
                </select>
              </label>
            )}
          </div>
          {badTime(it) && <p className={x.err}>A time like 19:22{lengthS ? `, within the length of the piece` : ""}.</p>}
          {timed(it.kind) && !it.at && it.want && <p className={x.err}>Please give the time.</p>}
          <label className={x.block}>Now it is / હાલ
            <textarea rows={2} maxLength={1000} value={it.now} onChange={(e) => put(i, { now: e.target.value })} />
          </label>
          <label className={x.block}>It should be / હોવું જોઈએ
            <textarea rows={2} maxLength={1000} value={it.want} onChange={(e) => put(i, { want: e.target.value })} />
          </label>
          <label className={x.block}>A link to a picture or a source (optional)
            <input type="url" placeholder="https://" maxLength={500} value={it.ref} onChange={(e) => put(i, { ref: e.target.value })} />
          </label>
          <div className={f.qmeta}><button type="button" className={f.skip} onClick={() => remove(i)}>Remove</button></div>
        </fieldset>
      ))}
      <button type="button" className={f.small} onClick={add} disabled={items.length >= 60}>+ Add another correction ({items.length} of 60)</button>
      <label className={x.block}>Anything else (not one place in the piece) / બીજું કંઈ
        <textarea rows={4} maxLength={4000} value={general} onChange={(e) => setGeneral(e.target.value)} />
      </label>
      <label className={f.field}>Your name<input name="name" autoComplete="name" maxLength={120} /></label>
      <label className={f.field}>Your email (we reply here)<input name="email" type="email" autoComplete="email" required maxLength={200} /></label>
      <label className={f.field}>Phone (optional)<input name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className={x.hp} aria-hidden="true" />
      <SpamCheckBox check={check} noteClass={f.note} />
      {state.status === "error" && <p className={x.err} role="alert">{state.message}</p>}
      <button type="submit" className={f.send} disabled={pending || !filled.length || check.status === "waiting"}>
        {sendLabel(check, pending, `Send ${filled.length} correction${filled.length === 1 ? "" : "s"} (round ${round} of 2)`)}
      </button>
    </form>
  );
}
