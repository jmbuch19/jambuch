import "server-only";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { readDraft, readStory, savePack } from "./files";
import { engineAnswers, engineIntake } from "./engine-bridge";
import { flowSettings, orderPack } from "./flow";
import { fetchOrder } from "./razorpay";
import { triggerSampleJob } from "./sample-job";
import { issueInvoice } from "./invoices";
import { markVouchersUsed, voucherWords } from "./vouchers";
import { unlockFinal } from "./final-delivery";
import { isDirected } from "./pricing";
import type { Answers } from "./questions";
import { STUDIO_CREDIT, STUDIO_FROM, STUDIO_SIGNATURE, alertTo, assignDirector, directedCredit, studioReplyTo, teamMembers } from "./team";

const now = () => new Date().toISOString();

// Who checks an order before delivery (owner's decision, 25 Nov 2026): the reviewer checks the
// first 10 orders and every Premium order; after that 1 in 5 is audited and the rest pass on
// the automatic checks. Review hours stay in the price until 10 clean orders and a month of
// audits. (Packs made before 26 Nov say "jaydeep" for "reviewer".)
export async function reviewFor(level: string): Promise<"reviewer" | "audit" | "auto"> {
  const s = await flowSettings();
  if (level === "premium" && s.review.premium_always) return "reviewer";
  const { count } = await adminClient().from("creator_requests").select("id", { count: "exact", head: true }).eq("state", "ordered");
  const n = (count ?? 0) + 1; // this order's number
  if (n <= s.review.first_orders_reviewed) return "reviewer";
  return s.review.audit_every > 0 && n % s.review.audit_every === 0 ? "audit" : "auto";
}

// A request becomes an order: the order pack is built and stored privately, and the 7-day
// sample clock stops (the files are needed for production).
export async function buildOrder(requestId: string) {
  const db = adminClient();
  const { data: r } = await db
    .from("creator_requests")
    .select("id, state, language, answers, style_tags, quote, plan_version, sample_state, director_id")
    .eq("id", requestId)
    .maybeSingle();
  if (!r || r.state !== "submitted" || r.sample_state !== "sent" || !r.plan_version) return false;
  const { data: consents } = await db.from("creator_consents").select("kind, terms_version").eq("request_id", requestId);
  const version = (k: string) => consents?.find((c) => c.kind === k)?.terms_version ?? "";
  const draft = await readDraft(requestId);
  const story = await readStory(requestId).catch(() => "");
  // The engine's side (parity row 2, 1 Dec 2026): the order in the engine's intake shape (the story's paragraphs as
  // the website split them, and the writer's answers to the engine's own questions), checked against the engine's
  // intake schema; and Saathi's reading with those answers applied.
  const answered = engineAnswers(draft.followups);
  const answers = r.answers as Answers;
  const intake = engineIntake(
    { orderId: requestId, lang: String(answers.lang ?? "en"), writerAudience: answers.audience, genre: answers.genre },
    story,
    answered,
  );
  if (intake.errors.length) console.error("creators: order intake does not match the engine's schema:", requestId, intake.errors.slice(0, 5).join("; "));
  const pack = {
    ...orderPack(r, draft, {
      terms_version: version("terms_refund"),
      data_consent_version: version("data_processing"),
      own_voice: !!consents?.some((c) => c.kind === "own_voice"),
    }),
    review: await reviewFor(String((r.answers as Record<string, unknown>)?.level ?? "standard")),
    engine_intake: intake.intake,
    engine_intake_errors: intake.errors,
    saathi_judgment: draft.judgment ?? null, // as Saathi made it: the engine keeps every turn (single_style scores one)
    // Varta Vishva Directors: who directs it, and the credit line on the finished work.
    ...(await directorAndCredit(r.answers as Answers, r.director_id)),
  };
  const key = await savePack(requestId, pack);
  await db
    .from("creator_requests")
    .update({ state: "ordered", order_pack_key: key, files_delete_at: null, updated_at: now() })
    .eq("id", requestId)
    .eq("state", "submitted");
  return true;
}

async function directorAndCredit(a: Answers, directorId: string | null) {
  if (!isDirected(a)) return { director: null, credit_line: STUDIO_CREDIT };
  const m = directorId ? (await teamMembers()).find((x) => x.id === directorId) : undefined;
  return { director: m ? { id: m.id, name: m.name } : null, credit_line: m ? directedCredit(m.name) : null };
}

// The sample fee is in (Razorpay, or the admin's "received" button). Studio-made: the sample
// starts by itself. Varta Vishva Directors: the order goes to a director, who calls the writer
// within 2 days and makes the sample on their PC (brief §3A); nothing starts automatically.
export async function sampleFeeReceived(requestId: string) {
  const { data } = await adminClient()
    .from("creator_requests")
    .update({ state: "submitted", updated_at: now() })
    .eq("id", requestId)
    .eq("state", "sample_due")
    .select("id, name, email, whatsapp, answers, language");
  const r = data?.[0];
  if (!r) return false;
  if (isDirected(r.answers as Answers)) {
    const d = await assignDirector(requestId);
    if (d.email) {
      await sendEmail({
        to: d.email,
        subject: `Varta Vishva Directors: new order from ${r.name || r.email}`,
        text: [
          `${d.name ? `${d.name}, this` : "This"} order is yours to direct. The sample fee is paid.`,
          "",
          `Writer: ${r.name} <${r.email}>${r.whatsapp ? ` · WhatsApp ${r.whatsapp}` : ""} · story in ${r.language}`,
          "1. Call the writer within 2 days (we promised that on their page).",
          `2. On your PC: import the order (client-import ${requestId}); it opens in its own folder outside every repo.`,
          "3. Make the 30–60 second sample, export it, then check and send it from the request page.",
          "",
          `Request: https://jambuch.in/admin/creators/${requestId}`,
        ].join("\n"),
        replyTo: r.email,
      });
    }
    return true;
  }
  await triggerSampleJob(requestId);
  return true;
}

// A payment is confirmed: from the checkout (signature checked) or the webhook (signature
// checked). Safe to call twice: only the first call does anything.
export async function paymentPaid(razorpayOrderId: string, paymentId: string, source: "checkout" | "webhook") {
  const db = adminClient();
  const { data: p } = await db
    .from("creator_payments")
    .select("id, request_id, user_id, kind, amount_paise, status, voucher_codes, voucher_inr")
    .eq("razorpay_order_id", razorpayOrderId)
    .maybeSingle();
  if (!p) return { ok: false, reason: "unknown order" };
  if (p.status === "paid") {
    // A second successful payment on an order already paid: refund it automatically.
    const { data: rec } = await db.from("creator_payments").select("razorpay_payment_id").eq("id", p.id).single();
    if (rec?.razorpay_payment_id && rec.razorpay_payment_id !== paymentId) {
      const { refund } = await import("./refunds");
      await refund({ paymentRowId: p.id, razorpayPaymentId: paymentId, amountPaise: p.amount_paise, reason: "duplicate_payment", by: "auto:duplicate-same-order" });
    }
    return { ok: true, already: true };
  }

  // Ask Razorpay itself that the full amount was paid, before anything changes.
  const order = await fetchOrder(razorpayOrderId);
  if (order.amount_paid < p.amount_paise) return { ok: false, reason: `not fully paid (${order.amount_paid}/${p.amount_paise})` };

  const { data: claimed } = await db
    .from("creator_payments")
    .update({ status: "paid", razorpay_payment_id: paymentId, paid_at: now(), failure_reason: null })
    .eq("id", p.id)
    .neq("status", "paid")
    .select("id");
  if (!claimed?.length) return { ok: true, already: true };

  // The same thing already paid through another order (two tabs, two clicks): refund this one.
  const { data: other } = await db
    .from("creator_payments")
    .select("id")
    .eq("request_id", p.request_id)
    .eq("kind", p.kind)
    .eq("status", "paid")
    .neq("id", p.id)
    .limit(1);
  if (other?.length) {
    const { refund } = await import("./refunds");
    await refund({ paymentRowId: p.id, amountPaise: p.amount_paise, reason: "duplicate_payment", by: "auto:duplicate-second-order" });
    return { ok: true, already: true };
  }

  if (p.kind === "sample") await sampleFeeReceived(p.request_id);
  if (p.kind === "advance" || p.kind === "final") await markVouchersUsed((p.voucher_codes ?? []) as string[], p.user_id as string, p.request_id);
  if (p.kind === "advance") await buildOrder(p.request_id);
  // The final payment: the clean files unlock, and their own email says so.
  if (p.kind === "final") {
    if (!(await unlockFinal(p.request_id))) {
      // Paid, but the order was no longer at the preview (closed meanwhile?): a person must look at once.
      console.error("creators: final paid but not unlocked", p.request_id);
      const admin = await alertTo("admin");
      if (admin)
        await sendEmail({
          to: admin,
          subject: "Creator's Space: final paid but files not unlocked",
          text: `A final payment of ₹${p.amount_paise / 100} came in, but the order wasn't at the preview. Check it now (refund, or unlock by hand).
https://jambuch.in/admin/creators/${p.request_id}`,
        });
    }
    await issueInvoice(p.id).catch((e) => console.error("creators: invoice failed for payment", p.id, e instanceof Error ? e.message : e));
    return { ok: true };
  }
  // The GST invoice, now that the payment is confirmed (once per payment; the daily check completes a failure).
  await issueInvoice(p.id).catch((e) => console.error("creators: invoice failed for payment", p.id, e instanceof Error ? e.message : e));

  const { data: r } = await db.from("creator_requests").select("id, name, email, language").eq("id", p.request_id).maybeSingle();
  if (r) {
    const rupees = `₹${(p.amount_paise / 100).toLocaleString("en-IN")}`;
    // Gujarati or Hindi first for a story in that language, with the English below.
    const lang: "gu" | "hi" | null = r.language === "gu" || r.language === "hi" ? r.language : null;
    const what =
      p.kind === "sample"
        ? {
            gu: `તમારા સેમ્પલના ${rupees} મળી ગયા. સેમ્પલ હવે બને છે; તૈયાર થશે ત્યારે ઇમેઇલ કરીશું.`,
            hi: `आपके सैंपल के ${rupees} मिल गए। सैंपल अब बन रहा है; तैयार होने पर हम ईमेल करेंगे।`,
            en: `We have received ${rupees} for your sample. It is being made now; we'll email you when it is ready.`,
          }
        : {
            gu: `તમારું ${rupees}નું એડવાન્સ મળી ગયું. તમારી વાર્તાનું કામ હવે શરૂ થાય છે.`,
            hi: `आपका ${rupees} का अग्रिम मिल गया। आपकी कहानी का काम अब शुरू होता है।`,
            en: `We have received your advance of ${rupees}${p.voucher_inr ? `, after your ${voucherWords({ codes: p.voucher_codes ?? [], amount: p.voucher_inr })}` : ""}. Work on your story now begins.`,
          };
    const subjects = {
      sample: { gu: "સેમ્પલનું પેમેન્ટ મળ્યું · Sample payment received", hi: "सैंपल का पेमेंट मिला · Sample payment received", en: "Creator's Space: sample payment received" },
      advance: { gu: "એડવાન્સ મળી ગયું · Advance received", hi: "अग्रिम मिल गया · Advance received", en: "Creator's Space: your advance is received" },
    }[p.kind === "sample" ? "sample" : "advance"];
    await sendEmail({
      to: r.email,
      subject: subjects[lang ?? "en"],
      text: [
        `Dear ${r.name || "writer"},`,
        "",
        lang ? what[lang] : "",
        what.en,
        `Razorpay payment: ${paymentId}`,
        "",
        "You can follow your request at https://jambuch.in/creators/start",
        "",
        ...STUDIO_SIGNATURE,
      ]
        .filter((l, i, a) => l !== "" || a[i - 1] !== "")
        .join("\n"),
      replyTo: studioReplyTo(),
      from: STUDIO_FROM,
    });
    const admin = await alertTo("admin");
    if (admin) {
      await sendEmail({
        to: admin,
        subject: `Creator's Space: ${p.kind} ${rupees} paid by ${r.name || r.email}`,
        text: [`${r.name} <${r.email}> paid the ${p.kind} (${rupees}) via ${source}.`, `Razorpay order ${razorpayOrderId}, payment ${paymentId}.`, "", `https://jambuch.in/admin/creators/${r.id}`].join("\n"),
        replyTo: r.email,
      });
    }
  }
  return { ok: true };
}

export async function paymentFailed(razorpayOrderId: string, reason: string) {
  await adminClient()
    .from("creator_payments")
    .update({ status: "failed", failure_reason: reason.slice(0, 300) })
    .eq("razorpay_order_id", razorpayOrderId)
    .eq("status", "created");
}
