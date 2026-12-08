import { LIMITS } from "@/lib/creators/limits";
import { sendGatheringNotes } from "@/lib/gathering-notes";
import { adminClient } from "@/lib/supabase-admin";
import { expired, purge, trash } from "@/lib/trash";
import { deleteRequestFiles } from "@/lib/creators/files";
import { deleteSample } from "@/lib/creators/sample";
import { sendEmail } from "@/lib/email";
import { refreshFx } from "@/lib/fx";
import { triggerSampleJob } from "@/lib/creators/sample-job";
import { isDirected } from "@/lib/creators/pricing";
import type { Answers } from "@/lib/creators/questions";
import { reconcilePayments, refundUndeliveredSamples } from "@/lib/creators/payment-checks";
import { completeDocuments } from "@/lib/creators/invoices";
import { openProjectsDaily } from "@/lib/creators/open-projects-daily";
import { STUDIO_FROM, STUDIO_SIGNATURE, studioReplyTo, alertTo } from "@/lib/creators/team";
import { forgetAgentText, runAgent } from "@/lib/creators/agent";
import { LETTER_KEEP_YEARS, REMIND_DAYS_BEFORE } from "@/lib/creators/permission-letters";
import { deleteForever } from "@/lib/r2";
import { letterWord } from "@/lib/creators/permission-words";

// Creator's Space: request files whose time is up (brief §6B): 7 days after the sample was
// sent, at once for withdrawn, refused or closed requests without a sent sample, and for
// abandoned drafts (below). Everything under creators/<id>/ goes; the row stays, without
// file keys, marked files_purged_at.
async function purgeCreatorFiles(db: ReturnType<typeof adminClient>, now: string) {
  const { data: rows, error } = await db
    .from("creator_requests")
    .select("id, state, story_key, sample_key, sample_state, files_delete_at")
    .is("files_purged_at", null)
    .or("story_key.not.is.null,sample_key.not.is.null,files_delete_at.not.is.null,state.in.(withdrawn,refused,closed)")
    .limit(200);
  if (error) throw new Error(error.message);
  let n = 0;
  for (const r of rows ?? []) {
    if (r.state === "ordered" || r.state === "changes_requested") continue; // production needs the files
    const due =
      (r.files_delete_at && r.files_delete_at <= now) ||
      (["withdrawn", "refused", "closed"].includes(r.state) && r.sample_state !== "sent");
    if (!due) continue;
    await deleteRequestFiles(r.id);
    if (r.sample_key) await deleteSample(r.sample_key);
    await forgetAgentText(r.id);
    // A sample the writer didn't go ahead with in time: the request closes ("Sample expired"), so it can no longer be
    // paid for or shown as with the studio (owner, 2 Dec 2026). The payment checks accept only "submitted".
    const expiredSample = r.state === "submitted" && r.sample_state === "sent";
    // Day 7 after a preview not paid for, or after the clean files (brief §6B): the order closes, files gone.
    const endOfOrder = r.state === "preview" || r.state === "delivered";
    await db
      .from("creator_requests")
      .update({
        story_key: null,
        sample_key: null,
        files_purged_at: now,
        updated_at: now,
        ...(expiredSample || endOfOrder ? { state: "closed" } : {}),
        ...(endOfOrder ? { deliveries: [] } : {}),
      })
      .eq("id", r.id);
    console.log("daily: creator files deleted for", r.id, expiredSample ? "(sample expired)" : endOfOrder ? `(order ended at ${r.state})` : "");
    n++;
  }
  return n;
}

// A sample about to be deleted (owner, 2 Dec 2026): one email 2 days before, so the writer can go ahead in time.
// reminded_at is otherwise used only before payment, so "reminded after the sample was sent" marks this one.
const SAMPLE_WARN_DAYS = 2;
async function sampleExpiryReminders(db: ReturnType<typeof adminClient>, now: string) {
  const soon = new Date(Date.parse(now) + SAMPLE_WARN_DAYS * 86400_000).toISOString();
  const { data: rows, error } = await db
    .from("creator_requests")
    .select("id, email, name, language, files_delete_at, sample_sent_at, reminded_at")
    .eq("state", "submitted")
    .eq("sample_state", "sent")
    .is("files_purged_at", null)
    .gt("files_delete_at", now)
    .lte("files_delete_at", soon)
    .limit(200);
  if (error) throw new Error(error.message);
  let sent = 0;
  for (const r of rows ?? []) {
    if (r.reminded_at && r.sample_sent_at && r.reminded_at > r.sample_sent_at) continue;
    const day = new Date(r.files_delete_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
    const gu = r.language === "gu";
    const hi = r.language === "hi";
    const ok = await sendEmail({
      to: r.email,
      subject: gu ? `તમારું સેમ્પલ ${day}એ ડિલીટ થશે · Your sample` : hi ? `आपका सैंपल ${day} को डिलीट होगा · Your sample` : `Creator's Space: your sample will be deleted on ${day}`,
      text: [
        `Dear ${r.name || "writer"},`,
        "",
        gu ? `તમારી વાર્તાનું સેમ્પલ અને વાર્તા ${day}એ ડિલીટ થશે. આખી વાર્તા બનાવવા માટે તે પહેલાં આગળ વધો:` : "",
        hi ? `आपकी कहानी का सैंपल और कहानी ${day} को डिलीट होंगे। पूरी कहानी बनवाने के लिए उससे पहले आगे बढ़ें:` : "",
        `Your sample and your story will be deleted on ${day}. To have the full story made, go ahead before then:`,
        "https://jambuch.in/creators/start",
        "",
        "If you don't go ahead, nothing more is needed from you: the request simply closes.",
        "",
        ...STUDIO_SIGNATURE,
      ]
        .filter((l, i, a) => l !== "" || a[i - 1] !== "")
        .join("\n"),
      replyTo: studioReplyTo(),
      from: STUDIO_FROM,
    });
    if (ok) {
      await db.from("creator_requests").update({ reminded_at: now }).eq("id", r.id);
      sent++;
    }
  }
  return sent;
}

// The rights holder's permission letter (owner, 8 Dec 2026): one reminder, REMIND_DAYS_BEFORE days before the 30
// days run out, to a writer who chose to send it later. Refused or withdrawn requests owe nothing.
// Permission letters are kept LETTER_KEEP_YEARS years after delivery (or after the request ended, if nothing was
// delivered), then deleted, as the privacy policy says. The dates on the request stay as the record.
async function purgePermissionLetters(db: ReturnType<typeof adminClient>, now: string) {
  const cutoff = new Date(Date.parse(now));
  cutoff.setFullYear(cutoff.getFullYear() - LETTER_KEEP_YEARS);
  const before = cutoff.toISOString();
  const { data: rows, error } = await db
    .from("creator_requests")
    .select("id, permission_letter_key, delivered_at, updated_at")
    .not("permission_letter_key", "is", null)
    .lt("permission_received_at", before);
  if (error) throw new Error(error.message);
  let n = 0;
  for (const r of rows ?? []) {
    if ((r.delivered_at ?? r.updated_at) >= before) continue;
    await deleteForever({ url: "", bucket: "private", key: r.permission_letter_key as string });
    await db.from("creator_requests").update({ permission_letter_key: null }).eq("id", r.id);
    n++;
  }
  return n;
}

async function permissionLetterReminders(db: ReturnType<typeof adminClient>, now: string) {
  const soon = new Date(Date.parse(now) + REMIND_DAYS_BEFORE * 86400_000).toISOString();
  const { data: rows, error } = await db
    .from("creator_requests")
    .select("id, email, name, answers, permission_due_at")
    .not("permission_due_at", "is", null)
    .is("permission_received_at", null)
    .is("permission_reminded_at", null)
    .not("state", "in", "(refused,withdrawn)")
    .gt("permission_due_at", now)
    .lte("permission_due_at", soon)
    .limit(200);
  if (error) throw new Error(error.message);
  let sent = 0;
  const email = studioReplyTo() ?? "";
  for (const r of rows ?? []) {
    const lang = (["gu", "hi"].includes(String((r.answers as Answers | null)?.lang)) ? (r.answers as Answers).lang : "en") as "en" | "gu" | "hi";
    const day = new Date(r.permission_due_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
    const ok = await sendEmail({
      to: r.email,
      subject:
        lang === "gu"
          ? `પરવાનગી પત્ર ${day} સુધીમાં · Permission letter`
          : lang === "hi"
            ? `अनुमति पत्र ${day} तक · Permission letter`
            : `Creator's Space: the permission letter is due on ${day}`,
      text: [
        `Dear ${r.name || "writer"},`,
        "",
        ...(lang !== "en" ? [letterWord("caveat", lang, email), letterWord("emailIt", lang, email), ""] : []),
        `You chose to send the rights holder's permission letter later. It is due on ${day}. Please email it to ${email || "us"} (a phone photo is fine) and mention your story's title.`,
        "",
        "Until it reaches us, you can't start another request with written permission.",
        "",
        ...STUDIO_SIGNATURE,
      ]
        .filter((l, i, a) => l !== "" || a[i - 1] !== "")
        .join("\n"),
      replyTo: studioReplyTo(),
      from: STUDIO_FROM,
    });
    if (ok) {
      await db.from("creator_requests").update({ permission_reminded_at: now }).eq("id", r.id);
      sent++;
    }
  }
  return sent;
}

// Question-flow drafts left unfinished (docs/CREATORS_QUESTION_FLOW.md §13): a reminder at
// day 3, and at day 14 the draft is withdrawn and its story and files deleted (the purge
// above runs right after this).
async function abandonedDrafts(db: ReturnType<typeof adminClient>, now: string) {
  const day = 86400_000;
  const t = Date.parse(now);
  const { data: rows, error } = await db
    .from("creator_requests")
    .select("id, email, name, language, updated_at, reminded_at")
    .in("state", ["draft", "questions", "plan", "sample_due"])
    .lt("updated_at", new Date(t - LIMITS.unfinishedReminderDays * day).toISOString())
    .limit(200);
  if (error) throw new Error(error.message);
  let reminded = 0;
  let closed = 0;
  for (const r of rows ?? []) {
    if (Date.parse(r.updated_at) < t - LIMITS.unfinishedDeleteDays * day) {
      await db.from("creator_requests").update({ state: "withdrawn", files_delete_at: now, updated_at: now }).eq("id", r.id);
      closed++;
      continue;
    }
    if (r.reminded_at) continue;
    const gu = r.language === "gu";
    const sent = await sendEmail({
      to: r.email,
      subject: gu ? "તમારી વાર્તા રાહ જુએ છે · Your story is waiting" : "Creator's Space: your story is waiting",
      text: [
        `Dear ${r.name || "writer"},`,
        "",
        gu ? "તમારી Creator's Space વિનંતી અધૂરી છે. જ્યાં છોડી હતી ત્યાંથી આગળ વધો:" : "",
        "Your Creator's Space request is not finished yet. You can continue where you left off:",
        "https://jambuch.in/creators/start",
        "",
        `Unfinished requests and their stories are deleted ${LIMITS.unfinishedDeleteDays} days after the last change.`,
        "",
        ...STUDIO_SIGNATURE,
      ]
        .filter((l, i, a) => l !== "" || a[i - 1] !== "")
        .join("\n"),
      replyTo: studioReplyTo(),
      from: STUDIO_FROM,
    });
    // reminded_at only, so the 14-day clock still counts from the writer's last change.
    if (sent) {
      await db.from("creator_requests").update({ reminded_at: now }).eq("id", r.id);
      reminded++;
    }
  }
  return { reminded, closed };
}

// Called once a day by Vercel Cron (see vercel.json) with CRON_SECRET as a
// bearer token. It keeps the free Supabase project awake, expires old
// Courtyard invites, removes unconfirmed submissions, and permanently deletes
// items (rows and R2 files) that have been in the Trash for 30 days.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const db = adminClient();
  const { error } = await db.from("site_text").select("key").limit(1);
  if (error) {
    console.error("daily: keep-awake query failed:", error.message);
    return Response.json({ ok: false }, { status: 500 });
  }

  const purged: Record<string, number> = {};
  const failed: Record<string, string> = {};
  const now = new Date().toISOString();

  // Courtyard invites nobody accepted within 14 days: the link dies and the
  // invite shows as "Link expired" (waiting on the admin).
  const { count: invitesExpired, error: inviteErr } = await db
    .from("courtyard_invites")
    .update({ stage: "expired", token_hash: null }, { count: "exact" })
    .eq("stage", "invited")
    .lt("expires_at", now);
  if (inviteErr) failed.courtyard_invites_expiry = inviteErr.message;

  // Backstop for the 15-minute gathering job: any "your turn" note not yet sent.
  try {
    purged.gathering_notes_sent = (await sendGatheringNotes(db)).sent;
  } catch (err) {
    failed.gathering_notes = err instanceof Error ? err.message : String(err);
  }

  // Submissions never confirmed by email within 7 days never reached the
  // admin. Delete them (row and private file) the normal way, so it's logged.
  try {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: stale, error: staleErr } = await db
      .from("courtyard_submissions")
      .select("id")
      .eq("status", "unconfirmed")
      .lt("created_at", cutoff)
      .is("deleted_at", null)
      .limit(500);
    if (staleErr) throw new Error(staleErr.message);
    const ids = (stale ?? []).map((r) => r.id as string);
    if (ids.length) {
      const target = [{ table: "courtyard_submissions", ids }];
      await trash(db, null, target);
      purged.unconfirmed_submissions = await purge(db, null, target, "expired");
    }
  } catch (err) {
    failed.unconfirmed_submissions = err instanceof Error ? err.message : String(err);
    console.error("daily: removing unconfirmed submissions failed:", failed.unconfirmed_submissions);
  }

  // A series whose first part was never confirmed has nothing left in it:
  // remove it, so the contributor can start again.
  {
    const { data: pendingSeries } = await db
      .from("courtyard_series")
      .select("id")
      .eq("status", "pending")
      .lt("created_at", new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString());
    for (const s of pendingSeries ?? []) {
      const { count } = await db
        .from("courtyard_submissions")
        .select("id", { count: "exact", head: true })
        .eq("series_id", s.id);
      if (!count) await db.from("courtyard_series").delete().eq("id", s.id);
    }
  }

  // Payment safety: missed confirmations, duplicate payments, undelivered samples (3 days).
  try {
    const rec = await reconcilePayments();
    purged.payments_completed = rec.completed;
    purged.payments_duplicates_refunded = rec.duplicates;
    purged.samples_refunded = await refundUndeliveredSamples();
  } catch (err) {
    failed.payments = err instanceof Error ? err.message : String(err);
  }

  // GST documents: an invoice or credit note missed, or a PDF or email that failed, is completed now.
  try {
    const docs = await completeDocuments();
    purged.invoices_issued = docs.invoices;
    purged.credit_notes_issued = docs.credit_notes;
    purged.documents_redelivered = docs.redelivered;
    purged.invoices_waiting_billing = docs.waiting_billing.length;
  } catch (err) {
    failed.invoices = err instanceof Error ? err.message : String(err);
  }

  // Paid samples not made yet (the daily cap was reached, or a start was missed): try again.
  // Not for Varta Vishva Directors orders: their director makes the sample.
  try {
    const { data: due } = await db
      .from("creator_requests")
      .select("id, answers")
      .eq("state", "submitted")
      .is("sample_state", null)
      .is("needs_human_why", null)
      .limit(20);
    let started = 0;
    for (const r of due ?? []) if (!isDirected((r.answers ?? {}) as Answers) && (await triggerSampleJob(r.id))) started++;
    purged.creator_samples_started = started;
  } catch (err) {
    failed.creator_samples = err instanceof Error ? err.message : String(err);
  }

  // The day's USD → INR rate for pricing (src/lib/fx.ts). A refused rate (no answer, or a
  // jump of more than 8%) keeps yesterday's and emails the admin.
  try {
    const fx = await refreshFx();
    purged.fx_usd_inr = fx.fx?.rate ?? 0;
    if (!fx.ok) {
      failed.fx = fx.note ?? "rate not updated";
      const admin = await alertTo("admin");
      if (admin) await sendEmail({ to: admin, subject: "jambuch.in: USD→INR rate not updated today", text: `${fx.note}\n\nPrices keep using ₹${fx.fx?.rate ?? "?"} (${fx.fx?.date ?? "no date"}). Check /admin/creators.` });
    }
  } catch (err) {
    failed.fx = err instanceof Error ? err.message : String(err);
  }

  try {
    const drafts = await abandonedDrafts(db, now);
    purged.creator_drafts_reminded = drafts.reminded;
    purged.creator_drafts_closed = drafts.closed;
  } catch (err) {
    failed.creator_drafts = err instanceof Error ? err.message : String(err);
    console.error("daily: creator drafts failed:", failed.creator_drafts);
  }

  try {
    const op = await openProjectsDaily();
    purged.open_projects_reminded = op.reminded;
    purged.open_projects_expired = op.expired;
    purged.open_projects_files_deleted = op.purged;
  } catch (err) {
    failed.open_projects = err instanceof Error ? err.message : String(err);
    console.error("daily: open projects failed:", failed.open_projects);
  }

  try {
    const { deliveryReminders } = await import("@/lib/creators/final-delivery");
    purged.creator_delivery_reminders = await deliveryReminders(now);
  } catch (err) {
    failed.creator_delivery_reminders = err instanceof Error ? err.message : String(err);
    console.error("daily: delivery reminders failed:", failed.creator_delivery_reminders);
  }

  try {
    purged.creator_sample_reminders = await sampleExpiryReminders(db, now);
  } catch (err) {
    failed.creator_sample_reminders = err instanceof Error ? err.message : String(err);
    console.error("daily: sample reminders failed:", failed.creator_sample_reminders);
  }

  try {
    purged.creator_letter_reminders = await permissionLetterReminders(db, now);
  } catch (err) {
    failed.creator_letter_reminders = err instanceof Error ? err.message : String(err);
    console.error("daily: permission letter reminders failed:", failed.creator_letter_reminders);
  }

  try {
    purged.creator_letters_deleted = await purgePermissionLetters(db, now);
  } catch (err) {
    failed.creator_letters_deleted = err instanceof Error ? err.message : String(err);
    console.error("daily: permission letter deletion failed:", failed.creator_letters_deleted);
  }

  try {
    purged.creator_files = await purgeCreatorFiles(db, now);
  } catch (err) {
    failed.creator_files = err instanceof Error ? err.message : String(err);
    console.error("daily: creator files purge failed:", failed.creator_files);
  }

  // The studio agent, shadow mode (docs/agent-studio-design.md): sample notes left since yesterday, then the morning
  // summary to the owner. Never blocks the rest of the daily job; stops starting runs near the time limit.
  try {
    const started = Date.now();
    const { data: noted } = await db.from("creator_sample_notes").select("request_id").eq("stage", "sample").eq("status", "open").gte("created_at", new Date(Date.now() - 86400_000).toISOString());
    for (const rid of [...new Set((noted ?? []).map((n) => n.request_id as string))].slice(0, 3)) {
      if (Date.now() - started > 120_000) break;
      await runAgent("notes", rid, { trigger: "daily" });
    }
    if (Date.now() - started < 180_000) await runAgent("morning", null, { trigger: "daily" });
  } catch (err) {
    failed.studio_agent = err instanceof Error ? err.message : String(err);
  }

  // One table at a time, so a failure (say, a file R2 won't delete) leaves
  // those items in the Trash for tomorrow and the rest still get cleaned.
  try {
    for (const target of await expired(db)) {
      try {
        purged[target.table] = await purge(db, null, [target], "expired");
      } catch (err) {
        failed[target.table] = err instanceof Error ? err.message : String(err);
        console.error(`daily: purge of ${target.table} failed:`, failed[target.table]);
      }
    }
  } catch (err) {
    console.error("daily: finding expired items failed:", err instanceof Error ? err.message : err);
    return Response.json({ ok: false }, { status: 500 });
  }

  return Response.json({
    ok: Object.keys(failed).length === 0,
    invitesExpired: invitesExpired ?? 0,
    purged,
    failed,
    at: new Date().toISOString(),
  });
}
