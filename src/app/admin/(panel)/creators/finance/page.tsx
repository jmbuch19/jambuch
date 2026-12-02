import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { claudePrices, pricingSettings, type CostLog } from "@/lib/creators/flow";
import type { Quote } from "@/lib/creators/pricing";
import type { ProviderRate, RateChange } from "../rates-actions";
import RatesForm from "./rates-form";
import { GST_RATE, PRICES_INCLUDE_GST } from "@/config/gst";
import a from "../../../admin.module.css";

// Finance and usage, one row per creation (owner, 1 Dec 2026): who, what was used per provider (credits and tokens),
// what it cost, what was charged and paid, the discount, the team's charge and the profit. Every rate comes from the
// same settings the quote uses (creators.pricing: ElevenLabs $ per 1,000 credits; creators.claude_prices: Anthropic
// $ per million tokens per model), converted at the day's dollar rate, so changing a provider's price in one place
// changes both. "Actual" is what this site has measured so far (Saathi's calls, the sample); full-production use is
// reported by the engine (home PC) and shows as the quote's estimate until then.
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  created_at: string;
  name: string | null;
  email: string;
  state: string;
  answers: Record<string, unknown> | null;
  quote: Quote | null;
  claude_cost: CostLog | null;
  sample_cost: Record<string, unknown> | null;
};

const gstIn = (inclusive: number) => (PRICES_INCLUDE_GST ? inclusive - inclusive / (1 + GST_RATE / 100) : 0);
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const usd = (n: number) => `$${n.toFixed(n < 1 ? 3 : 2)}`;
const num = (n: number) => Math.round(n).toLocaleString("en-IN");
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default async function FinancePage() {
  const { db } = await requireAdmin();
  const [s, cp] = await Promise.all([pricingSettings(), claudePrices()]);
  const rate = s.fx.effective; // ₹ per $, the day's rate with the card markup
  const creditUsd = s.credit_usd_per_1000 / 1000;

  const { data } = await db
    .from("creator_requests")
    .select("id, created_at, name, email, state, answers, quote, claude_cost, sample_cost")
    .order("created_at", { ascending: false })
    .limit(500);
  const rows = (data ?? []) as Row[];
  const ids = rows.map((r) => r.id);
  const [{ data: pays }, { data: refunds }] = await Promise.all([
    ids.length ? db.from("creator_payments").select("request_id, amount_paise, status").in("request_id", ids) : Promise.resolve({ data: [] }),
    ids.length ? db.from("creator_refunds").select("request_id, amount_paise, status").in("request_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const paidBy = new Map<string, number>();
  for (const p of (pays ?? []) as { request_id: string; amount_paise: number; status: string }[])
    if (p.status === "paid") paidBy.set(p.request_id, (paidBy.get(p.request_id) ?? 0) + p.amount_paise / 100);
  const refundedBy = new Map<string, number>();
  for (const f of (refunds ?? []) as { request_id: string; amount_paise: number; status: string }[])
    if (f.status !== "failed") refundedBy.set(f.request_id, (refundedBy.get(f.request_id) ?? 0) + f.amount_paise / 100);

  const lines = rows.map((r) => {
    const q = r.quote;
    const eps = q?.episodes ?? [];
    const sum = (f: (b: NonNullable<Quote["episodes"]>[number]) => number) => eps.reduce((t, e) => t + (f(e) || 0), 0);
    // estimates, from the quote's breakdown
    const estVoice = sum((e) => e.breakdown.credits.narration + e.breakdown.credits.shorts);
    const estSoundFx = sum((e) => e.breakdown.credits.music + e.breakdown.credits.effects);
    const estImages = sum((e) => e.breakdown.credits.paintings + e.breakdown.credits.motion);
    const estClaudeUsd = sum((e) => e.breakdown.claude_usd);
    const estToolInr = sum((e) => e.breakdown.inr.tool_cost);
    const teamInr = sum((e) => e.breakdown.inr.review);
    const overheadInr = sum((e) => e.breakdown.inr.overhead);
    const feeInr = sum((e) => e.breakdown.inr.gateway_fee);
    const price = q?.total ?? 0;
    const regular = sum((e) => e.launch?.regular ?? e.price);
    const discount = Math.max(0, regular - price);
    // actual so far, measured on this site
    const claudeUsd = Number(r.claude_cost?.usd ?? 0);
    const tokensIn = (r.claude_cost?.calls ?? []).reduce((t, c) => t + (c.input ?? 0), 0);
    const tokensOut = (r.claude_cost?.calls ?? []).reduce((t, c) => t + (c.output ?? 0), 0);
    const sampleChars = Number(r.sample_cost?.elevenlabs_chars_total ?? r.sample_cost?.elevenlabs_chars ?? 0); // every attempt
    const sampleCredits = sampleChars * (s.credits_per_char.dramatised ?? 1);
    const actualUsd = claudeUsd + sampleCredits * creditUsd;
    const paid = paidBy.get(r.id) ?? 0;
    const refunded = refundedBy.get(r.id) ?? 0;
    const received = paid - refunded;
    // The GST inside every price goes to the government (registered 1 Dec 2026), so it is never profit.
    const profitSoFar = received - gstIn(received) - actualUsd * rate - (received > 0 ? received * s.gateway_fee_rate : 0);
    const expectedProfit = price ? price - gstIn(price) - estToolInr - overheadInr - feeInr : 0;
    const a_ = (r.answers ?? {}) as Record<string, unknown>;
    const minutes = sum((e) => e.breakdown.minutes);
    return {
      r,
      what: [a_.make, a_.level, a_.service === "directed" ? "directed" : "studio", minutes ? `${minutes.toFixed(1)} min` : ""].filter(Boolean).join(" · "),
      estVoice,
      estSoundFx,
      estImages,
      estClaudeUsd,
      estToolInr,
      sampleCredits,
      claudeUsd,
      tokensIn,
      tokensOut,
      actualUsd,
      regular,
      discount,
      teamInr,
      price,
      paid,
      refunded,
      profitSoFar,
      expectedProfit,
    };
  });

  const T = lines.reduce(
    (t, l) => ({
      estVoice: t.estVoice + l.estVoice,
      estSoundFx: t.estSoundFx + l.estSoundFx,
      estImages: t.estImages + l.estImages,
      estClaudeUsd: t.estClaudeUsd + l.estClaudeUsd,
      estToolInr: t.estToolInr + l.estToolInr,
      sampleCredits: t.sampleCredits + l.sampleCredits,
      claudeUsd: t.claudeUsd + l.claudeUsd,
      actualUsd: t.actualUsd + l.actualUsd,
      regular: t.regular + l.regular,
      discount: t.discount + l.discount,
      teamInr: t.teamInr + l.teamInr,
      price: t.price + l.price,
      paid: t.paid + l.paid,
      refunded: t.refunded + l.refunded,
      profitSoFar: t.profitSoFar + l.profitSoFar,
      expectedProfit: t.expectedProfit + l.expectedProfit,
    }),
    { estVoice: 0, estSoundFx: 0, estImages: 0, estClaudeUsd: 0, estToolInr: 0, sampleCredits: 0, claudeUsd: 0, actualUsd: 0, regular: 0, discount: 0, teamInr: 0, price: 0, paid: 0, refunded: 0, profitSoFar: 0, expectedProfit: 0 },
  );

  // The same table as a CSV download (every column, full IDs).
  const head = [
    "ID", "Date", "Creator", "Email", "State", "Order",
    "ElevenLabs voice credits (est.)", "Sound/music credits (est.)", "Image credits (est.)", "Anthropic $ (est. production)", "Tool cost ₹ (est.)",
    "ElevenLabs credits used (sample)", "Anthropic $ used", "Anthropic tokens in", "Anthropic tokens out", "Cost so far $", "Cost so far ₹",
    "Regular price ₹", "Discount ₹", "Team's charge ₹", "Price ₹", "Paid ₹", "Refunded ₹", "Profit so far ₹", "Profit so far %", "Expected profit ₹", "Expected profit %",
  ];
  const csv = [
    head.join(","),
    ...lines.map((l) =>
      [
        l.r.id, l.r.created_at.slice(0, 10), l.r.name ?? "", l.r.email, l.r.state, l.what,
        Math.round(l.estVoice), Math.round(l.estSoundFx), Math.round(l.estImages), l.estClaudeUsd.toFixed(3), Math.round(l.estToolInr),
        Math.round(l.sampleCredits), l.claudeUsd.toFixed(4), l.tokensIn, l.tokensOut, l.actualUsd.toFixed(4), Math.round(l.actualUsd * rate),
        Math.round(l.regular), Math.round(l.discount), Math.round(l.teamInr), Math.round(l.price), Math.round(l.paid), Math.round(l.refunded),
        Math.round(l.profitSoFar), l.paid ? Math.round((l.profitSoFar / Math.max(1, l.paid - l.refunded)) * 100) : "", Math.round(l.expectedProfit), l.price ? Math.round((l.expectedProfit / l.price) * 100) : "",
      ]
        .map(csvCell)
        .join(","),
    ),
  ].join("\n");
  const csvHref = `data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + csv)}`;

  const models = Object.entries(cp?.models ?? {});
  // Extra fields the rates form keeps in creators.pricing (rates-actions.ts).
  const extra = s as typeof s & { rates_checked?: Record<string, string>; other_providers?: ProviderRate[]; rates_history?: RateChange[] };
  const checked = extra.rates_checked ?? {};
  const others = extra.other_providers ?? [];
  const history = extra.rates_history ?? [];

  return (
    <>
      <p className={a.crumb}>
        <Link href="/admin/creators">← Creator’s Space</Link>
      </p>
      <h1 className={a.title}>Finance and usage</h1>
      <p className={a.intro}>
        One row per creation: what each provider was used for, what it cost, what was charged and paid, and what is left.
        <b> Est.</b> is the quote’s estimate for the whole work; <b>used</b> is what this site has measured so far (Saathi’s
        calls and the sample). Full-production use comes from the engine on the home PC and replaces the estimates when it is
        reported. <a href={csvHref} download={`creators-finance-${new Date().toISOString().slice(0, 10)}.csv`}>Download as CSV</a>.
      </p>

      <h2 className={a.gapTop}>Provider rates</h2>
      <p className={a.mutedSmall}>
        Change a price when a provider changes its terms, and save: the quote and this report use it at once. Prices stay in
        dollars; rupees follow the day’s rate (<b>₹{rate.toFixed(2)} per $</b>: {s.fx.source}, {s.fx.date}, ₹{s.fx.rate.toFixed(2)}{" "}
        + {(s.fx.markup * 100).toFixed(2)}% card markup). The last line of each kind adds a new model or provider.
      </p>
      <RatesForm
        elUsdPer10k={Math.round(s.credit_usd_per_1000 * 10 * 1e6) / 1e6}
        elChecked={checked.elevenlabs ?? ""}
        anChecked={checked.anthropic ?? ""}
        models={models}
        others={others}
        rupeesPerUsd={rate}
      />
      {history.length > 0 && (
        <details className={a.gapTop}>
          <summary>Rate changes ({history.length})</summary>
          <ul>
            {history.map((h, i) => (
              <li key={i} className={a.mutedSmall}>
                {h.at.slice(0, 16).replace("T", " ")} UTC · {h.by}: {h.what}: {h.from} → {h.to}
              </li>
            ))}
          </ul>
        </details>
      )}

      <h2 className={a.gapTop}>Creations ({lines.length})</h2>
      <div className={a.tableWrap}>
        <table className={a.table}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Date</th>
              <th>Creator</th>
              <th>Order</th>
              <th title="ElevenLabs credits for voices, estimated for the whole work">Voice cr. est.</th>
              <th title="Sound and music credits, estimated">Sound cr. est.</th>
              <th title="Image credits, estimated">Image cr. est.</th>
              <th title="ElevenLabs credits used so far (the sample)">ElevenLabs used</th>
              <th title="Anthropic used so far (Saathi's calls)">Anthropic used</th>
              <th>Cost so far</th>
              <th title="All tools, estimated for the whole work">Tool cost est.</th>
              <th>Regular</th>
              <th>Discount</th>
              <th title="Review or director time in the price">Team’s charge</th>
              <th>Price</th>
              <th>Paid</th>
              <th>Refunded</th>
              <th title="Received − refunds − cost so far − payment fee">Profit so far</th>
              <th title="Price − estimated tool cost − fixed-cost share − payment fee">Expected profit</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.r.id}>
                <td>
                  <Link href={`/admin/creators/${l.r.id}`}>{l.r.id.slice(0, 8)}</Link>
                  <div className={a.mutedSmall}>{l.r.state}</div>
                </td>
                <td>{l.r.created_at.slice(0, 10)}</td>
                <td>
                  {l.r.name ?? "—"}
                  <div className={a.mutedSmall}>{l.r.email}</div>
                </td>
                <td>{l.what || "—"}</td>
                <td>{l.estVoice ? num(l.estVoice) : "—"}</td>
                <td>{l.estSoundFx ? num(l.estSoundFx) : "—"}</td>
                <td>{l.estImages ? num(l.estImages) : "—"}</td>
                <td>{l.sampleCredits ? num(l.sampleCredits) : "—"}</td>
                <td>
                  {l.claudeUsd ? usd(l.claudeUsd) : "—"}
                  {l.tokensIn + l.tokensOut ? <div className={a.mutedSmall}>{num(l.tokensIn + l.tokensOut)} tokens</div> : null}
                </td>
                <td>
                  {l.actualUsd ? inr(l.actualUsd * rate) : "—"}
                  {l.actualUsd ? <div className={a.mutedSmall}>{usd(l.actualUsd)}</div> : null}
                </td>
                <td>{l.estToolInr ? inr(l.estToolInr) : "—"}</td>
                <td>{l.regular ? inr(l.regular) : "—"}</td>
                <td>{l.discount ? inr(l.discount) : "—"}</td>
                <td>{l.teamInr ? inr(l.teamInr) : "—"}</td>
                <td>{l.price ? inr(l.price) : "—"}</td>
                <td>{l.paid ? inr(l.paid) : "—"}</td>
                <td>{l.refunded ? inr(l.refunded) : "—"}</td>
                <td>
                  {l.paid || l.actualUsd ? inr(l.profitSoFar) : "—"}
                  {l.paid ? <div className={a.mutedSmall}>{pct(l.profitSoFar, l.paid - l.refunded)}</div> : null}
                </td>
                <td>
                  {l.price ? inr(l.expectedProfit) : "—"}
                  {l.price ? <div className={a.mutedSmall}>{pct(l.expectedProfit, l.price)}</div> : null}
                </td>
              </tr>
            ))}
            <tr>
              <td colSpan={4}>
                <b>Total</b>
              </td>
              <td>
                <b>{num(T.estVoice)}</b>
              </td>
              <td>
                <b>{num(T.estSoundFx)}</b>
              </td>
              <td>
                <b>{num(T.estImages)}</b>
              </td>
              <td>
                <b>{num(T.sampleCredits)}</b>
              </td>
              <td>
                <b>{usd(T.claudeUsd)}</b>
              </td>
              <td>
                <b>{inr(T.actualUsd * rate)}</b>
              </td>
              <td>
                <b>{inr(T.estToolInr)}</b>
              </td>
              <td>
                <b>{inr(T.regular)}</b>
              </td>
              <td>
                <b>{inr(T.discount)}</b>
              </td>
              <td>
                <b>{inr(T.teamInr)}</b>
              </td>
              <td>
                <b>{inr(T.price)}</b>
              </td>
              <td>
                <b>{inr(T.paid)}</b>
              </td>
              <td>
                <b>{inr(T.refunded)}</b>
              </td>
              <td>
                <b>{inr(T.profitSoFar)}</b>
                <div className={a.mutedSmall}>{pct(T.profitSoFar, T.paid - T.refunded)}</div>
              </td>
              <td>
                <b>{inr(T.expectedProfit)}</b>
                <div className={a.mutedSmall}>{pct(T.expectedProfit, T.price)}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className={a.mutedSmall}>
        ElevenLabs used = the sample’s billed characters × {s.credits_per_char.dramatised} credits per character. Anthropic
        used = every Saathi call on the order (content check, reading, questions, plan), cache reads and writes included.
        Profit so far can be negative while an order is unpaid: the AI has already been used.
      </p>
    </>
  );
}
