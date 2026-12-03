"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { youtubeId } from "@/lib/youtube";
import { STUDIO_FROM, STUDIO_SIGNATURE, studioReplyTo } from "@/lib/creators/team";
import { INCOME_SHARE } from "@/config/open-projects";
import { carriedFrom, fyOf, monthsOf, previousQuarter, quarterName, shareUntil, statement, type IncomeLine } from "@/lib/creators/income-share";

// Admin for the Open projects money (owner, 4 Dec 2026): the credits each project used, the YouTube videos that carry
// a director's work, their monthly income, and the quarterly statements of the 15% share.

const done = () => revalidatePath("/admin/creators/income");

// The home PC's report of what a project actually used.
export async function saveUsedCredits(form: FormData) {
  await requireAdmin();
  const id = Number(form.get("claim_id"));
  const used = Number(form.get("used_credits"));
  if (!id || !Number.isFinite(used) || used < 0) return;
  await adminClient().from("open_project_claims").update({ used_credits: Math.round(used) }).eq("id", id);
  done();
}

export async function addVideo(form: FormData) {
  await requireAdmin();
  const claimId = Number(form.get("claim_id"));
  const id = youtubeId(String(form.get("youtube_url") ?? ""));
  const version = String(form.get("version") ?? "first");
  const published = String(form.get("published_on") ?? "");
  const title = String(form.get("title") ?? "").trim().slice(0, 200);
  if (!claimId || !id || !/^\d{4}-\d{2}-\d{2}$/.test(published) || !title) return;
  await adminClient().from("open_videos").insert({ claim_id: claimId, youtube_id: id, title, version, published_on: published, share_until: shareUntil(published) });
  done();
}

// One month's YouTube income per video (from YouTube Studio → Analytics → Revenue, per video, in rupees).
export async function saveIncome(form: FormData) {
  await requireAdmin();
  const month = String(form.get("month") ?? "");
  if (!/^\d{4}-\d{2}$/.test(month)) return;
  const rows: { video_id: number; month: string; income_inr: number }[] = [];
  for (const [k, v] of form.entries()) {
    const m = /^income_(\d+)$/.exec(k);
    const val = String(v).trim();
    if (m && val !== "" && Number.isFinite(Number(val)) && Number(val) >= 0) rows.push({ video_id: Number(m[1]), month, income_inr: Math.round(Number(val) * 100) / 100 });
  }
  if (rows.length) await adminClient().from("open_income").upsert(rows, { onConflict: "video_id,month" });
  done();
}

// Works out every director's statement for a quarter (again if needed; a paid one is never changed), and emails
// each director whose statement is new or changed.
export async function workOutQuarter(form: FormData) {
  await requireAdmin();
  const quarter = String(form.get("quarter") ?? "");
  if (!/^\d{4}-Q[1-4]$/.test(quarter)) return;
  const db = adminClient();
  const months = monthsOf(quarter);
  const { data: videos } = await db.from("open_videos").select("id, title, version, published_on, share_until, claim_id, open_project_claims(user_id, email, first_name)");
  const { data: income } = await db.from("open_income").select("video_id, month, income_inr").in("month", months);
  const byUser = new Map<string, { email: string; name: string; lines: IncomeLine[] }>();
  for (const v of (videos ?? []) as unknown as { id: number; title: string; version: string; published_on: string; share_until: string; open_project_claims: { user_id: string; email: string; first_name: string } }[]) {
    const c = v.open_project_claims;
    const u = byUser.get(c.user_id) ?? { email: c.email, name: c.first_name, lines: [] };
    for (const i of (income ?? []).filter((x) => x.video_id === v.id)) {
      u.lines.push({ video_id: v.id, title: v.title, version: v.version, month: i.month as string, income_inr: Number(i.income_inr), published_on: v.published_on, share_until: v.share_until });
    }
    byUser.set(c.user_id, u);
  }
  for (const [userId, u] of byUser) {
    const { data: existing } = await db.from("open_payouts").select("status, gross_inr").eq("user_id", userId).eq("quarter", quarter).maybeSingle();
    if (existing?.status === "paid") continue;
    const { data: prev } = await db.from("open_payouts").select("status, gross_inr").eq("user_id", userId).eq("quarter", previousQuarter(quarter)).maybeSingle();
    const { data: payee } = await db.from("creator_payees").select("pan_enc, bank_enc").eq("user_id", userId).maybeSingle();
    // Earlier quarters of this financial year that were paid or are due (carried and held ones are in this gross).
    const { data: year } = await db
      .from("open_payouts")
      .select("gross_inr, tds_inr")
      .eq("user_id", userId)
      .like("quarter", `${fyOf(quarter)}-Q%`)
      .lt("quarter", quarter)
      .in("status", ["due", "paid"]);
    const yearSoFar = (year ?? []).reduce((a, x) => ({ gross: a.gross + Number(x.gross_inr), tds: a.tds + Number(x.tds_inr) }), { gross: 0, tds: 0 });
    const st = statement(u.lines, carriedFrom(prev as { status: string; gross_inr: number } | null), { pan: !!payee?.pan_enc, bank: !!payee?.bank_enc }, yearSoFar);
    if (!st.lines.length && !st.carriedIn) continue;
    const changed = !existing || Number(existing.gross_inr) !== st.gross || existing.status !== st.status;
    await db.from("open_payouts").upsert(
      {
        user_id: userId,
        quarter,
        earned_inr: st.earned,
        carried_in: st.carriedIn,
        gross_inr: st.gross,
        tds_percent: st.tdsPercent,
        tds_inr: st.tds,
        net_inr: st.net,
        status: st.status,
        held_why: st.heldWhy,
        lines: st.lines,
        ...(changed ? { emailed_at: null } : {}),
      },
      { onConflict: "user_id,quarter" },
    );
    if (!changed) continue;
    const rs = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const sent = await sendEmail({
      to: u.email,
      subject: `Your YouTube share for ${quarterName(quarter)}`,
      text: [
        `Dear ${u.name},`,
        "",
        `Your ${INCOME_SHARE.percent}% share for ${quarterName(quarter)}:`,
        ...st.lines.filter((l) => l.counted).map((l) => `- ${l.title} (${l.month}): YouTube paid ${rs(l.income_inr)}, your share ${rs(l.share_inr)}`),
        st.carriedIn ? `- carried from last quarter: ${rs(st.carriedIn)}` : "",
        `Total: ${rs(st.gross)}.`,
        "",
        st.status === "carried"
          ? `That's under ₹${INCOME_SHARE.minPayoutInr}, so it is carried to next quarter.`
          : st.status === "held"
            ? `${st.heldWhy} ${st.heldWhy?.includes("bank") ? "Please add them on https://jambuch.in/creators/projects/mine" : ""}`
            : st.tds > 0
              ? `After TDS of ${rs(st.tds)}, we will pay ${rs(st.net)} to your bank account.${st.tdsNote ? ` ${st.tdsNote}` : ""}`
              : `We will pay ${rs(st.net)} to your bank account.${st.tdsNote ? ` ${st.tdsNote}` : ""}`,
        "",
        ...STUDIO_SIGNATURE,
      ]
        .filter((l, i, a) => l !== "" || a[i - 1] !== "")
        .join("\n"),
      replyTo: studioReplyTo(),
      from: STUDIO_FROM,
    });
    if (sent) await db.from("open_payouts").update({ emailed_at: new Date().toISOString() }).eq("user_id", userId).eq("quarter", quarter);
  }
  done();
}

export async function markPaid(form: FormData) {
  await requireAdmin();
  const id = Number(form.get("payout_id"));
  const ref = String(form.get("reference") ?? "").trim().slice(0, 60);
  if (!id || !ref) return;
  await adminClient().from("open_payouts").update({ status: "paid", paid_at: new Date().toISOString(), reference: ref }).eq("id", id).eq("status", "due");
  done();
}

// After a key change (src/lib/secret-box.ts): every PAN and bank detail sealed again with the current key.
export async function resealPayees() {
  await requireAdmin();
  const { open, seal, onOldKey, secretBoxReady } = await import("@/lib/secret-box");
  if (!secretBoxReady()) return;
  const db = adminClient();
  const { data: rows } = await db.from("creator_payees").select("user_id, pan_enc, bank_enc");
  let moved = 0;
  let failed = 0;
  for (const r of rows ?? []) {
    const patch: Record<string, string> = {};
    try {
      if (r.pan_enc && onOldKey(r.pan_enc)) patch.pan_enc = seal(open(r.pan_enc));
      if (r.bank_enc && onOldKey(r.bank_enc)) patch.bank_enc = seal(open(r.bank_enc));
    } catch (e) {
      failed++;
      console.error("payees: couldn't re-seal", r.user_id, e instanceof Error ? e.message : e);
      continue;
    }
    if (!Object.keys(patch).length) continue;
    const { error } = await db.from("creator_payees").update(patch).eq("user_id", r.user_id);
    if (error) failed++;
    else moved++;
  }
  console.log("payees: re-sealed", moved, "failed", failed);
  done();
}
