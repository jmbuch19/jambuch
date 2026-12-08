import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { saveJsonSetting, setRequestState } from "./actions";
import { flowSettings, pricingSettings, storedPricingSettings } from "@/lib/creators/flow";
import { fixedPerMonth, overheadPerOrder } from "@/lib/creators/pricing";
import { emptyTags } from "@/lib/creators/library";
import a from "../../admin.module.css";

// Creator's Space sample requests (docs/CREATORS_SPACE_BRIEF.md §6A "Safeguards").
// No story text is stored: the story and answers are in the email each request sends.
export const dynamic = "force-dynamic";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

const OPEN = ["draft", "screening", "questions", "plan", "sample_due", "submitted", "needs_human"];
const WHY: Record<string, string> = {
  big_screen: "festival / TV / cinema",
  screening: "screening unsure",
  screening_permission: "check the declared written permission",
  screening_public_domain: "check the declared public domain",
  claude_cap: "Claude budget reached",
  plan_discuss: "wants to discuss the plan",
  child_audience: "for children: how to tell hard scenes",
};

export default async function CreatorRequestsPage() {
  const { db } = await requireAdmin();
  const { data: rows, error } = await db
    .from("creator_requests")
    .select("id, created_at, name, email, language, make, story_chars, state, screening_result, screening_categories, screening_reason, style_tags, big_screen, music_replacement, sample_state, needs_human_why, quote, claude_cost")
    .order("created_at", { ascending: false })
    .limit(200);
  const [pricing, flow, live] = await Promise.all([storedPricingSettings(), flowSettings(), pricingSettings()]);
  const fx = live.fx;
  const lib = await emptyTags();
  // Which ticks each request was sent with (brief §7), and under which terms version.
  const { data: consents } = rows?.length
    ? await db.from("creator_consents").select("request_id, kind, terms_version, language").in("request_id", rows.map((r) => r.id))
    : { data: [] as { request_id: string; kind: string; terms_version: string; language: string }[] };
  type Ticks = { kinds: string[]; version: string; language: string };
  const ticks = new Map<string, Ticks>();
  for (const c of consents ?? []) {
    const t: Ticks = ticks.get(c.request_id) ?? { kinds: [], version: c.terms_version, language: c.language };
    t.kinds.push(c.kind);
    ticks.set(c.request_id, t);
  }

  return (
    <>
      <h1 className={a.title}>Creator’s Space requests</h1>
      <p className={a.mutedSmall}>
        <Link href="/admin/creators/finance">Finance and usage →</Link> ·{" "}
        <Link href="/admin/creators/invoices">GST invoices and returns →</Link> ·{" "}
        <Link href="/admin/creators/projects">Open projects →</Link> ·{" "}
        <Link href="/admin/creators/voices">Voices writers can choose →</Link> ·{" "}
        <Link href="/admin/creators/desk">Studio agent (shadow) →</Link> ·{" "}
        <Link href="/admin/creators/agent">Production agent and engine test →</Link> ·{" "}
        <Link href="/admin/creators/team">Team, roles and legal entity →</Link>
      </p>
      <p className={a.intro}>
        The guided question flow (docs/CREATORS_QUESTION_FLOW.md): sign-in, the limits (3 open per writer, 5 new a day),
        the story, consents and screening come before any other Claude call. “Needs your eye” requests are emailed to the on-duty reviewer;
        open one to let the writer continue, close it or refuse it. They go to the on-duty reviewer (Team).
      </p>
      {error && <p className={a.error}>Couldn’t load requests: {error.message}</p>}
      {!rows?.length ? (
        <p className={a.empty}>No requests yet.</p>
      ) : (
        <div className={a.tableWrap}>
          <table className={a.table}>
            <thead>
              <tr>
                <th>When</th>
                <th>Writer</th>
                <th>Story</th>
                <th>State</th>
                <th>Screening</th>
                <th>Consents</th>
                <th>Style tags</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{when(r.created_at)}</td>
                  <td>
                    <Link href={`/admin/creators/${r.id}`}>{r.name || "(no name yet)"}</Link>
                    <br />
                    <span className={a.mutedSmall}>{r.email}</span>
                  </td>
                  <td>
                    {r.language} · {r.make}
                    <br />
                    <span className={a.mutedSmall}>{r.story_chars.toLocaleString("en-IN")} characters</span>
                  </td>
                  <td>
                    {r.state === "needs_human" ? <b>Needs your eye</b> : r.state}
                    {r.needs_human_why && (
                      <>
                        <br />
                        <span className={a.mutedSmall}>{WHY[r.needs_human_why] ?? r.needs_human_why}</span>
                      </>
                    )}
                    {r.quote && (
                      <>
                        <br />
                        <span className={a.mutedSmall}>quote ₹{Number((r.quote as { total: number }).total).toLocaleString("en-IN")}</span>
                      </>
                    )}
                    {typeof (r.claude_cost as { usd?: number } | null)?.usd === "number" && (r.claude_cost as { usd: number }).usd > 0 && (
                      <>
                        <br />
                        <span className={a.mutedSmall}>Claude ${(r.claude_cost as { usd: number }).usd.toFixed(2)}</span>
                      </>
                    )}
                    {r.sample_state && (
                      <>
                        <br />
                        <span className={a.mutedSmall}>sample: {r.sample_state}</span>
                      </>
                    )}
                    {r.music_replacement && (
                      <>
                        <br />
                        <b>Music replacement</b>
                      </>
                    )}
                    {r.big_screen === "unsure" && (
                      <>
                        <br />
                        <span className={a.mutedSmall}>big screen: not sure</span>
                      </>
                    )}
                  </td>
                  <td>
                    {r.screening_result ?? "—"}
                    {!!r.screening_categories?.length && (
                      <>
                        <br />
                        <span className={a.mutedSmall}>{r.screening_categories.join(", ")}</span>
                      </>
                    )}
                    {r.screening_reason && (
                      <>
                        <br />
                        <span className={a.mutedSmall}>{r.screening_reason}</span>
                      </>
                    )}
                  </td>
                  <td className={a.mutedSmall}>
                    {ticks.get(r.id)
                      ? `${ticks.get(r.id)!.kinds.length} ticks · v${ticks.get(r.id)!.version} · ${ticks.get(r.id)!.language}`
                      : "none"}
                  </td>
                  <td className={a.mutedSmall}>{r.style_tags?.join(", ") || "—"}</td>
                  <td>
                    {OPEN.includes(r.state) && (
                      <>
                        <form action={setRequestState}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="state" value="closed" />
                          <button type="submit" className={a.linkButton}>
                            Close
                          </button>
                        </form>
                        {r.state === "needs_human" && (
                          <form action={setRequestState}>
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="state" value="refused" />
                            <button type="submit" className={a.linkButton}>
                              Refuse
                            </button>
                          </form>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className={a.gapTop}>Sound library</h2>
      <p className={a.intro}>
        {lib.cards ? (
          <>
            <b>{lib.cards} client-safe sounds</b> in the shared library (the engine’s export, media/assets/catalog.json
            {lib.exported_at ? `, exported ${lib.exported_at.slice(0, 16).replace("T", " ")} UTC` : ""}
            {lib.in_file > lib.cards ? `; ${lib.in_file - lib.cards} in the file did not pass the site's checks` : ""}).
          </>
        ) : (
          <>
            <b>No library export yet: samples use Freesound (CC0, or CC BY with a credit line) until the home PC exports it.</b>{" "}
            {lib.problem ? `Why: ${lib.problem}.` : ""}
          </>
        )}{" "}
        Style words with no client-safe sound yet: music {lib.music.join(", ") || "none"}; moods {lib.moods.join(", ") || "none"};
        effects {lib.sounds.join(", ") || "none"}.
      </p>

      <h2 className={a.gapTop}>Pricing settings (brief §5)</h2>
      <p className={a.intro}>
        <b>
          Today’s rate: $1 = ₹{fx.rate.toFixed(2)}
        </b>{" "}
        ({fx.source}, {fx.date}; fetched daily) + your card’s forex markup {(fx.markup * 100).toFixed(2)}% = ₹
        {fx.effective.toFixed(2)} per dollar in quotes. Each quote keeps the rate it was made with.
      </p>
      <p className={a.intro}>
        <b>Fixed running costs: ₹{Math.round(fixedPerMonth(live)).toLocaleString("en-IN")} a month</b> ÷{" "}
        {live.expected_orders_per_month} expected orders = <b>₹{Math.round(overheadPerOrder(live)).toLocaleString("en-IN")} added to each price</b>.
        Edit <b>fixed_costs</b> (name, amount, USD or INR, per month or year, share 0–1) and{" "}
        <b>expected_orders_per_month</b> below. ElevenLabs credits and Claude API tokens are already priced per order: don’t
        list them here.
      </p>
      <p className={a.intro}>
        Every number of the pricing engine. Dollar costs stay in dollars (<b>credit_usd_per_1000</b>: ElevenLabs plan price ÷
        credits; <b>render_usd_per_minute</b>; <b>other_flat_usd</b>); only your own prices are in rupees. <b>fx_markup</b>: your
        card’s charge on dollar payments (default 3.5% + 18% GST on it). Still assumptions until you set them:{" "}
        <b>review_hours</b> per level and service, <b>render_usd_per_minute</b>, <b>credits_per_motion_clip</b>,{" "}
        <b>addons_inr</b>, the Hindi and English <b>chars_per_minute</b>. Claude token prices are in the separate setting
        creators.claude_prices.
      </p>
      <form action={saveJsonSetting} className={a.form}>
        <input type="hidden" name="key" value="creators.pricing" />
        <textarea name="value" rows={24} defaultValue={JSON.stringify(pricing, null, 2)} style={{ fontFamily: "monospace", fontSize: 13, width: "100%" }} />
        <button type="submit" className={a.secondary}>
          Save pricing
        </button>
      </form>

      <h2 className={a.gapTop}>Question flow settings</h2>
      <p className={a.intro}>
        <b>claude_cap_usd</b>: the most Claude may cost per request before it waits for you. <b>voice_notes</b>: off until you
        approve the cost (ElevenLabs speech-to-text, credits per note). <b>examples</b>: links to the 15-second example
        clips, when made. <b>payments_enabled</b>: the Razorpay advance button for writers (LIVE key: real money). Keep it{" "}
        false until Vercel Pro, the GST answer, Razorpay KYC and one full test order are done (brief §2).{" "}
        <b>delivery_days</b>: the days shown in quotes and on the FAQ. <b>features</b>: switch a feature on only when it is
        live; its answer then appears on <Link href="/creators/faq">the FAQ</Link>. <b>directed</b>: opening date and weekly caps.
      </p>
      <form action={saveJsonSetting} className={a.form}>
        <input type="hidden" name="key" value="creators.flow" />
        <textarea name="value" rows={10} defaultValue={JSON.stringify(flow, null, 2)} style={{ fontFamily: "monospace", fontSize: 13, width: "100%" }} />
        <button type="submit" className={a.secondary}>
          Save flow settings
        </button>
      </form>
    </>
  );
}
