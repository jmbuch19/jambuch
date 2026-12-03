import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { adminClient } from "@/lib/supabase-admin";
import { INCOME_SHARE, OPEN_POOL } from "@/config/open-projects";
import { indiaMonth, monthName, poolMonths } from "@/lib/creators/open-pool";
import { quarterName, quarterOf } from "@/lib/creators/income-share";
import { keyStatus, onOldKey, open as unseal, secretBoxReady } from "@/lib/secret-box";
import { addVideo, markPaid, resealPayees, saveIncome, saveUsedCredits, workOutQuarter } from "./actions";
import a from "../../../admin.module.css";

// Open projects, the money side (owner, 4 Dec 2026): the monthly credits pool, the YouTube videos carrying each
// director's work, their monthly income, and the quarterly 15% statements, with a CSV for the CA's TDS filing.
export const dynamic = "force-dynamic";

const warn = { padding: "8px 12px", border: "1px solid #c98a2b", borderRadius: 6, background: "#fbf3dc" } as const;
const rs = (n: number) => `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function IncomeAdmin({ searchParams }: { searchParams: Promise<{ month?: string; quarter?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const now = indiaMonth();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : now;
  const quarter = /^\d{4}-Q[1-4]$/.test(sp.quarter ?? "") ? sp.quarter! : quarterOf(now);
  const db = adminClient();
  const [pool, { data: claims }, { data: videos }, { data: income }, { data: payouts }] = await Promise.all([
    poolMonths(now, 4),
    db.from("open_project_claims").select("id, first_name, email, state, pool_month, reserved_credits, used_credits, open_projects(title)").in("state", ["active", "making", "published"]).order("claimed_at", { ascending: false }),
    db.from("open_videos").select("id, claim_id, youtube_id, title, version, published_on, share_until").order("published_on", { ascending: false }),
    db.from("open_income").select("video_id, income_inr").eq("month", month),
    db.from("open_payouts").select("*").eq("quarter", quarter).order("gross_inr", { ascending: false }),
  ]);
  const cl = (claims ?? []) as unknown as { id: number; first_name: string; email: string; state: string; pool_month: string | null; reserved_credits: number | null; used_credits: number | null; open_projects: { title: string } }[];
  const vids = videos ?? [];
  const inc = new Map((income ?? []).map((x) => [x.video_id as number, Number(x.income_inr)]));
  const active = vids.filter((v) => v.published_on.slice(0, 7) <= month && `${month}-01` < v.share_until);
  const pays = (payouts ?? []) as { id: number; user_id: string; earned_inr: number; carried_in: number; gross_inr: number; tds_percent: number | null; tds_inr: number; net_inr: number; status: string; held_why: string | null; paid_at: string | null; reference: string | null }[];
  const ids = pays.map((x) => x.user_id);
  const { data: payees } = ids.length ? await db.from("creator_payees").select("user_id, legal_name, pan_enc, pan_last4, bank_last4, ifsc").in("user_id", ids) : { data: [] };
  const payee = new Map((payees ?? []).map((x) => [x.user_id as string, x]));

  // The CA's sheet for TDS (Form 26Q): who was paid, PAN, amounts, date and reference.
  const keyReady = secretBoxReady();
  // PAN and bank details still sealed with another key (after a key change), counted over every payee.
  const { data: sealedRows } = await db.from("creator_payees").select("pan_enc, bank_enc");
  const sealedValues = (sealedRows ?? []).flatMap((x) => [x.pan_enc, x.bank_enc]).filter((v): v is string => !!v);
  const onOld = keyReady ? sealedValues.filter((v) => onOldKey(v)).length : 0;
  const keys = keyStatus();
  const csvRows = [["Quarter", "Legal name", "PAN", "Gross ₹", "TDS %", "TDS ₹", "Net ₹", "Status", "Paid on", "Reference"]];
  for (const x of pays.filter((p) => p.status === "due" || p.status === "paid")) {
    const pe = payee.get(x.user_id);
    let pan = pe?.pan_last4 ? `••••••${pe.pan_last4}` : "";
    if (pe?.pan_enc && keyReady) {
      try {
        pan = unseal(pe.pan_enc as string);
      } catch {
        pan = "unreadable";
      }
    }
    csvRows.push([quarter, (pe?.legal_name as string) ?? "", pan, String(x.gross_inr), String(x.tds_percent ?? ""), String(x.tds_inr), String(x.net_inr), x.status, x.paid_at?.slice(0, 10) ?? "", x.reference ?? ""]);
  }
  const csv = csvRows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const csvHref = `data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + csv)}`;
  const shift = (m: string, by: number) => {
    const [y, mo] = m.split("-").map(Number);
    const d = new Date(Date.UTC(y, mo - 1 + by, 1));
    return d.toISOString().slice(0, 7);
  };
  const qShift = (q: string, by: number) => {
    let fy = Number(q.slice(0, 4));
    let n = Number(q.slice(-1)) + by;
    while (n < 1) {
      n += 4;
      fy--;
    }
    while (n > 4) {
      n -= 4;
      fy++;
    }
    return `${fy}-Q${n}`;
  };

  return (
    <>
      <p className={a.crumb}>
        <Link href="/admin/creators/projects">← Open projects</Link>
      </p>
      <h1 className={a.title}>Open projects: credits and income</h1>

      {!keyReady && (
        <p className={a.mutedSmall} role="status" style={warn}>
          <b>PAYEE_KEY is not set.</b> Directors can’t save their PAN and bank details until it is (the server encrypts them with it).
        </p>
      )}
      {keyReady && (
        <p className={a.mutedSmall} style={keys.old || onOld ? warn : undefined}>
          PAN and bank details are locked with key <code>{keys.current}</code>
          {keys.old ? (
            <>
              {" "}
              (old key <code>{keys.old}</code> also set, for opening only)
            </>
          ) : null}
          . {sealedValues.length} detail{sealedValues.length === 1 ? "" : "s"} stored
          {onOld ? `, ${onOld} still on an older key` : ""}.
          {onOld > 0 && (
            <form action={resealPayees} style={{ display: "inline" }}>
              {" "}
              <button type="submit">Re-seal everything with the current key</button>
            </form>
          )}
          {keys.old && !onOld && " Nothing is left on the old key: you can delete PAYEE_KEY_OLD in Vercel and redeploy."}
          <br />
          To change the key: move the current value to PAYEE_KEY_OLD, put a new one in PAYEE_KEY, redeploy, re-seal here, then delete PAYEE_KEY_OLD.
          Keep a backup of the current key outside Vercel.
        </p>
      )}
      {INCOME_SHARE.tdsPercentWithPan === null && (
        <p className={a.mutedSmall} role="status" style={warn}>
          <b>TODO: the TDS rate to confirm with the CA.</b> Statements that reach ₹{INCOME_SHARE.minPayoutInr} are held until it is set in{" "}
          <code>src/config/open-projects.ts</code>.
        </p>
      )}

      <h2 className={a.gapTop}>The credits pool</h2>
      <p className={a.mutedSmall}>
        {OPEN_POOL.monthlyCredits.toLocaleString("en-IN")} credits a month for Open projects. A project sets aside its estimate when picked; when a month is full it moves to
        the next.
      </p>
      <div className={a.tableWrap}>
        <table className={a.table}>
          <thead>
            <tr>
              <th>Month</th>
              <th>Projects</th>
              <th>Set aside</th>
              <th>Used</th>
              <th>Left</th>
            </tr>
          </thead>
          <tbody>
            {pool.map((m) => (
              <tr key={m.month}>
                <td>{monthName(m.month)}</td>
                <td>{m.projects}</td>
                <td>{m.reserved.toLocaleString("en-IN")}</td>
                <td>{m.used.toLocaleString("en-IN")}</td>
                <td>{m.left.toLocaleString("en-IN")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cl.length > 0 && (
        <ul>
          {cl.map((c) => {
            const over = c.used_credits !== null && c.reserved_credits !== null && c.used_credits > c.reserved_credits * (1 + OPEN_POOL.overrunPercent / 100);
            return (
              <li key={c.id}>
                {c.open_projects.title} · {c.first_name} · {c.state} · {c.pool_month ? monthName(c.pool_month) : "no month"} · set aside {(c.reserved_credits ?? 0).toLocaleString("en-IN")}
                {over && <b style={{ color: "#9b2c2c" }}> · over its estimate by more than {OPEN_POOL.overrunPercent}%</b>}{" "}
                <form action={saveUsedCredits} style={{ display: "inline" }}>
                  <input type="hidden" name="claim_id" value={c.id} />
                  used <input name="used_credits" type="number" min={0} defaultValue={c.used_credits ?? ""} style={{ width: 100 }} /> <button type="submit">Save</button>
                </form>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className={a.gapTop}>Videos that carry a director’s work</h2>
      <p className={a.mutedSmall}>
        Every version: the first video, and any later illustrated, AI-clip or film version. Each earns the director {INCOME_SHARE.percent}% for {INCOME_SHARE.years} years from its
        publishing.
      </p>
      <ul>
        {vids.map((v) => (
          <li key={v.id}>
            <a href={`https://www.youtube.com/watch?v=${v.youtube_id}`}>{v.title}</a> · {v.version} · published {v.published_on} · share until {v.share_until} ·{" "}
            {cl.find((c) => c.id === v.claim_id)?.first_name ?? `claim ${v.claim_id}`}
          </li>
        ))}
      </ul>
      <form action={addVideo} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <select name="claim_id" required defaultValue="">
          <option value="" disabled>
            Director and project…
          </option>
          {cl
            .filter((c) => c.state !== "active")
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.open_projects.title} · {c.first_name}
              </option>
            ))}
        </select>
        <input name="title" placeholder="Video title" required />
        <input name="youtube_url" placeholder="YouTube link" required style={{ width: 280 }} />
        <select name="version" defaultValue="first">
          <option value="first">First video</option>
          <option value="illustrated">Fully illustrated</option>
          <option value="ai_clips">AI clips</option>
          <option value="film">Film</option>
          <option value="other">Other</option>
        </select>
        <input name="published_on" type="date" required />
        <button type="submit">Add video</button>
      </form>

      <h2 className={a.gapTop}>YouTube income, {monthName(month)}</h2>
      <p>
        <Link href={`?month=${shift(month, -1)}&quarter=${quarter}`}>← {monthName(shift(month, -1))}</Link> ·{" "}
        <Link href={`?month=${shift(month, 1)}&quarter=${quarter}`}>{monthName(shift(month, 1))} →</Link>
      </p>
      <p className={a.mutedSmall}>From YouTube Studio → Analytics → Revenue, per video, in rupees: what YouTube actually paid us.</p>
      {active.length === 0 ? (
        <p className={a.mutedSmall}>No video is in its share window this month.</p>
      ) : (
        <form action={saveIncome}>
          <input type="hidden" name="month" value={month} />
          <ul>
            {active.map((v) => (
              <li key={v.id}>
                {v.title} ({v.version}) · ₹ <input name={`income_${v.id}`} type="number" step="0.01" min={0} defaultValue={inc.get(v.id) ?? ""} style={{ width: 120 }} />
              </li>
            ))}
          </ul>
          <button type="submit">Save {monthName(month)}</button>
        </form>
      )}

      <h2 className={a.gapTop}>Statements, {quarterName(quarter)}</h2>
      <p>
        <Link href={`?month=${month}&quarter=${qShift(quarter, -1)}`}>← previous quarter</Link> · <Link href={`?month=${month}&quarter=${qShift(quarter, 1)}`}>next quarter →</Link>
      </p>
      <form action={workOutQuarter}>
        <input type="hidden" name="quarter" value={quarter} />
        <button type="submit">Work out the statements for this quarter (and email the directors)</button>
      </form>
      {pays.length > 0 && (
        <>
          <div className={a.tableWrap}>
            <table className={a.table}>
              <thead>
                <tr>
                  <th>Director</th>
                  <th>Earned</th>
                  <th>Carried in</th>
                  <th>Total</th>
                  <th>TDS</th>
                  <th>Net</th>
                  <th>Status</th>
                  <th>PAN / bank</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pays.map((x) => {
                  const pe = payee.get(x.user_id);
                  return (
                    <tr key={x.id}>
                      <td>{(pe?.legal_name as string) ?? x.user_id.slice(0, 8)}</td>
                      <td>{rs(x.earned_inr)}</td>
                      <td>{rs(x.carried_in)}</td>
                      <td>{rs(x.gross_inr)}</td>
                      <td>{x.tds_percent === null ? "–" : `${x.tds_percent}% · ${rs(x.tds_inr)}`}</td>
                      <td>{rs(x.net_inr)}</td>
                      <td>
                        {x.status}
                        {x.held_why ? ` (${x.held_why})` : ""}
                        {x.paid_at ? ` ${x.paid_at.slice(0, 10)} · ${x.reference}` : ""}
                      </td>
                      <td>
                        {pe?.pan_last4 ? `PAN …${pe.pan_last4}` : "no PAN"} · {pe?.bank_last4 ? `a/c …${pe.bank_last4}` : "no bank"}
                      </td>
                      <td>
                        {x.status === "due" && (
                          <form action={markPaid} style={{ display: "flex", gap: 4 }}>
                            <input type="hidden" name="payout_id" value={x.id} />
                            <input name="reference" placeholder="UTR" required style={{ width: 120 }} />
                            <button type="submit">Mark paid</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p>
            <a href={csvHref} download={`open-projects-tds-${quarter}.csv`}>
              <b>Export for the CA (TDS)</b>
            </a>{" "}
            <span className={a.mutedSmall}>(who was paid, PAN, gross, TDS, net, date and reference)</span>
          </p>
        </>
      )}
    </>
  );
}
