import type { Metadata } from "next";
import Link from "next/link";
import { sessionClient } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase-admin";
import LibraryHeader from "../../library/header";
import Flow, { type FlowInitial } from "./flow";
import ListenButton from "./listen-button";
import PayButton from "./pay-button";
import { vouchersFor, type VoucherUse } from "@/lib/creators/vouchers";
import { goAheadNoAdvance, signOutWriter, withdrawRequest } from "./actions";
import { clientDraft } from "./flow-actions";
import { flowSettings, storedPricingSettings } from "@/lib/creators/flow";
import { OPEN_STATES } from "./limits";
import { BY_ID, type Answers } from "@/lib/creators/questions";
import h from "../../home.module.css";
import c from "../creators.module.css";

export const metadata: Metadata = {
  title: "Start your story · Creator's Space · jambuch.in",
  robots: { index: false },
};

// Signed in only beyond stage 0: reads the visitor's session on every request.
export const dynamic = "force-dynamic";
// The plan step runs Claude inside a server action on this page.
export const maxDuration = 120;

const STATE_LABEL: Record<string, string> = {
  draft: "In progress",
  screening: "Being checked",
  questions: "In progress",
  plan: "Plan ready for you",
  sample_due: "Plan approved: your sample is next",
  submitted: "With the studio",
  ordered: "In production",
  needs_human: "A person is reading it",
  refused: "Not accepted",
  withdrawn: "Withdrawn",
  closed: "Closed",
  // Ready for Stage 2 (the finished piece from the engine); the database allows these states once that is built.
  delivered: "Delivered: ready to download",
  changes_requested: "Changes requested · we reply within 2 working days",
};
const EDITABLE = ["draft", "questions", "plan"];
// The list (owner, 2 Dec 2026): what needs the writer first and highlighted; finished-with requests folded away
// under "Earlier requests" (kept, not deleted: a paid request's row belongs with its invoice).
const FINISHED = ["withdrawn", "refused", "closed"];
type Row = { id: string; state: string; created_at: string; story_chars: number; sample_state: string | null; sample_key: string | null; files_delete_at: string | null; quote: unknown; sample_credits: unknown };
const sampleReady = (r: Row) => r.state === "submitted" && r.sample_state === "sent" && !!r.sample_key;
const needsWriter = (r: Row) => ["plan", "sample_due", "delivered", "changes_requested"].includes(r.state) || sampleReady(r);
const rowLabel = (r: Row) =>
  r.state === "closed" && r.sample_state === "sent" ? "Sample expired" : sampleReady(r) ? "Your sample is ready" : (STATE_LABEL[r.state] ?? r.state);

export default async function StartPage() {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  const { data: requests } = user
    ? await db
        .from("creator_requests")
        .select("id, state, created_at, updated_at, story_chars, sample_state, sample_key, files_delete_at, quote, sample_credits")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30)
    : { data: null };

  // The writer's GST invoices and credit notes (their own rows only, by the database's policy).
  const [{ data: invoices }, { data: creditNotes }] = user
    ? await Promise.all([
        db.from("creator_invoices").select("id, number, invoice_date, total_paise, order_ref").order("issued_at", { ascending: false }).limit(30),
        db.from("creator_credit_notes").select("id, number, note_date, total_paise").order("issued_at", { ascending: false }).limit(30),
      ])
    : [{ data: null }, { data: null }];
  const docs = [
    ...(invoices ?? []).map((x) => ({ key: `i${x.id}`, href: `/api/creators/invoice/invoice/${x.id}`, label: `Tax invoice ${x.number}`, date: x.invoice_date as string, paise: x.total_paise as number })),
    ...(creditNotes ?? []).map((x) => ({ key: `c${x.id}`, href: `/api/creators/invoice/credit_note/${x.id}`, label: `Credit note ${x.number}`, date: x.note_date as string, paise: x.total_paise as number })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  // The writer's open draft, if any, is continued where they left off: the one touched last, so a
  // request the reviewer has just let continue opens even if the writer started a newer one while
  // waiting (owner's live test, 1 Dec 2026).
  const open = [...(requests ?? [])]
    .filter((r) => EDITABLE.includes(r.state))
    .sort((a, b) => String(b.updated_at ?? b.created_at).localeCompare(String(a.updated_at ?? a.created_at)))[0];
  let initial: FlowInitial = null;
  if (open) {
    const { data: row } = await adminClient()
      .from("creator_requests")
      .select("id, answers, current_step, name, whatsapp, story_chars, story_key, language, screening_result, plan_version, state")
      .eq("id", open.id)
      .single();
    if (row) {
      const draft = await clientDraft(row.id);
      initial = {
        id: row.id,
        answers: (row.answers ?? {}) as Answers,
        // A story that hasn't passed the content check always reopens at the boxes to tick, never
        // on a later step (1 Dec 2026): the later steps would refuse to read it anyway.
        currentStep:
          row.state === "plan"
            ? "plan"
            : row.story_key && row.screening_result !== "clear" && (BY_ID[row.current_step ?? ""]?.stage ?? 0) >= 2
              ? "consent"
              : row.current_step,
        name: row.name ?? "",
        whatsapp: row.whatsapp ?? "",
        storyChars: row.story_chars ?? 0,
        storyLang: row.story_key ? row.language : null,
        screened: row.screening_result === "clear",
        draft,
      };
    }
  }
  const [settings, pricing] = await Promise.all([flowSettings(), storedPricingSettings()]);
  // Payments open only when switched on in admin and the keys are set (brief §2).
  const payments = settings.payments_enabled && !!process.env.RAZORPAY_KEY_ID && !!process.env.RAZORPAY_KEY_SECRET;
  const others = ((requests ?? []) as Row[]).filter((r) => r.id !== open?.id);
  const current = others.filter((r) => !FINISHED.includes(r.state)).sort((a, b) => Number(needsWriter(b)) - Number(needsWriter(a)));
  const earlier = others.filter((r) => FINISHED.includes(r.state));
  const quoteOf = (r: Row) => (r.quote ?? {}) as { sample?: number; advance?: number; final?: number };
  // The writer's Open-projects vouchers, off the advance of a request whose sample is ready (owner, 3 Dec 2026).
  const vouchers = new Map<string, VoucherUse>();
  if (user && payments)
    for (const r of [open, ...others].filter((r): r is Row => !!r && sampleReady(r) && !!quoteOf(r).advance)) {
      const v = await vouchersFor(user.id, quoteOf(r).advance!);
      if (v.amount) vouchers.set(r.id, v);
    }

  const row = (r: Row, full: boolean) => (
    <li key={r.id} className={full && needsWriter(r) ? c.reqAction : undefined}>
      <span>{new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
      <span>{r.story_chars.toLocaleString("en-IN")} characters</span>
      <b>{rowLabel(r)}</b>
      {full && sampleReady(r) && <ListenButton id={r.id} />}
      {full &&
        sampleReady(r) &&
        ((r.sample_credits ?? []) as { attribution?: string | null }[])
          .filter((x) => x.attribution)
          .map((x) => (
            <span key={x.attribution!} className={c.small}>
              Sound: {x.attribution}
            </span>
          ))}
      {full && payments && sampleReady(r) && !!quoteOf(r).advance && (
        <PayButton id={r.id} kind="advance" amount={quoteOf(r).advance! - (vouchers.get(r.id)?.amount ?? 0)} voucher={vouchers.get(r.id)} />
      )}
      {/* A short piece: the sample fee already covers the first half, so nothing to pay now. */}
      {full && sampleReady(r) && quoteOf(r).advance === 0 && (
        <form action={goAheadNoAdvance} className={c.inlineForm}>
          <input type="hidden" name="id" value={r.id} />
          <button type="submit" className={c.linkButton}>
            Go ahead with the full story (nothing to pay now; ₹{(quoteOf(r).final ?? 0).toLocaleString("en-IN")} before the download)
          </button>
        </form>
      )}
      {full &&
        r.state === "sample_due" &&
        (payments && quoteOf(r).sample ? (
          <PayButton id={r.id} kind="sample" amount={quoteOf(r).sample!} />
        ) : (
          <span className={c.small}>Online payment opens soon; we’ll email you when you can pay for your sample.</span>
        ))}
      {full && r.state === "submitted" && r.sample_state !== "sent" && <span className={c.small}>your sample is being made</span>}
      {full && r.state === "ordered" && <span className={c.small}>advance paid · in production</span>}
      {full && sampleReady(r) && r.files_delete_at && (
        <span className={c.small}>
          deleted after {new Date(r.files_delete_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}
        </span>
      )}
      {full && OPEN_STATES.includes(r.state) && (
        <form action={withdrawRequest} className={c.inlineForm}>
          <input type="hidden" name="id" value={r.id} />
          <button type="submit" className={c.linkButton}>
            withdraw
          </button>
        </form>
      )}
    </li>
  );

  return (
    <>
      <LibraryHeader cta={{ href: "/creators", label: "Creator’s Space" }} />
      <main className={c.page}>
        <section className={c.block} aria-labelledby="start">
          <p className={h.eyebrow}>Creator’s Space · a paid studio service</p>
          <h1 id="start" className={c.h2}>
            Start your story
          </h1>

          {user && (
            <div className={c.small}>
              Signed in as <b>{user.email}</b> ·{" "}
              <form action={signOutWriter} className={c.inlineForm}>
                <button type="submit" className={c.linkButton}>
                  sign out
                </button>
              </form>
            </div>
          )}

          {!!current.length && (
            <ul className={c.requests} aria-label="Your requests">
              {current.map((r) => row(r, true))}
            </ul>
          )}

          {!!earlier.length && (
            <details className={c.small}>
              <summary>Earlier requests ({earlier.length})</summary>
              <ul className={c.requests}>{earlier.map((r) => row(r, false))}</ul>
            </details>
          )}

          {docs.length > 0 && (
            <details className={c.small}>
              <summary>Your invoices ({docs.length})</summary>
              <ul>
                {docs.map((d) => (
                  <li key={d.key}>
                    <a href={d.href}>{d.label}</a> · {new Date(d.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · ₹
                    {(d.paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <Flow key={initial?.id ?? (user ? "signed-in" : "new")} signedIn={!!user} initial={initial} voiceNotes={settings.voice_notes} addonPrices={pricing.addons_inr} />
        </section>

        <p className={c.apart}>
          <Link href="/creators">← Back to Creator’s Space</Link>
        </p>
      </main>
    </>
  );
}
