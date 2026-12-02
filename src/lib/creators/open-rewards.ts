import "server-only";
import { randomBytes } from "node:crypto";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { STUDIO_FROM, STUDIO_SIGNATURE, studioReplyTo } from "@/lib/creators/team";
import { INCOME_SHARE, OPEN_REWARDS } from "@/config/open-projects";
import { creditLine } from "@/lib/creators/open-parts";

// What a director gets once their project is published (owner, 4 Dec 2026): the voucher is issued, and the email
// tells them where their copy, certificate, voice report and creator page are.

const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
export function voucherCode() {
  const b = randomBytes(8);
  return `VV-${Array.from(b, (x) => B32[x % B32.length]).join("")}`;
}

// The project is on YouTube: the claim becomes "published", the ₹500 voucher is issued (once per claim), the director
// is told everything they now have.
export async function publishClaim(projectId: string, youtube: string | null) {
  const db = adminClient();
  const { data: c } = await db.from("open_project_claims").select("id, user_id, email, first_name, parts, credit_name").eq("project_id", projectId).in("state", ["active", "making"]).maybeSingle();
  if (!c) return null;
  const now = new Date().toISOString();
  await db.from("open_project_claims").update({ state: "published", published_at: now, ended_at: now }).eq("id", c.id);
  const { data: pj } = await db.from("open_projects").select("title").eq("id", projectId).single();
  let code: string | null = null;
  for (let i = 0; i < 3 && !code; i++) {
    const { data, error } = await db
      .from("creator_vouchers")
      .insert({ code: voucherCode(), user_id: c.user_id, amount_inr: OPEN_REWARDS.voucherInr, reason: `Open project: ${pj?.title ?? ""}`, claim_id: c.id })
      .select("code")
      .single();
    if (data) code = data.code as string;
    else if (error?.code === "23505" && /claim_id/.test(error.message)) {
      code = ((await db.from("creator_vouchers").select("code").eq("claim_id", c.id).single()).data?.code as string) ?? null;
      break;
    }
  }
  await sendEmail({
    to: c.email,
    subject: `${pj?.title ?? "Your project"} is on YouTube`,
    text: [
      `Dear ${c.first_name},`,
      "",
      `${pj?.title} is live on our YouTube channel, with your credit: "${creditLine(c.parts, c.credit_name || c.first_name)}".`,
      youtube ? `Watch and share: ${youtube}` : "",
      "",
      "What is yours now (all on https://jambuch.in/creators/projects/mine):",
      `- your own copy: the audio, the video and ${OPEN_REWARDS.clips} short clips with your name, to share with your family and friends;`,
      "- your director's certificate;",
      "- Saathi's report on your voice;",
      "- your creator page on vartavishva.in: add a photo and a few lines about yourself;",
      code ? `- a ₹${OPEN_REWARDS.voucherInr} voucher for a story of your own in our studio: ${code}` : "",
      `- first pick of new projects, ${OPEN_REWARDS.earlyAccessHours} hours before everyone else;`,
      `- ${INCOME_SHARE.percent}% of this video's YouTube income for ${INCOME_SHARE.years} years, paid each quarter once it reaches ₹${INCOME_SHARE.minPayoutInr}. We'll ask for your PAN and bank account when there is something to pay.`,
      "",
      "Thank you for making it with us.",
      "",
      ...STUDIO_SIGNATURE,
    ]
      .filter((l, i, a) => l !== "" || a[i - 1] !== "")
      .join("\n"),
    replyTo: studioReplyTo(),
    from: STUDIO_FROM,
  });
  return { claimId: c.id as number, code };
}

// First pick: someone who has finished a project (one published) may pick a newly listed project in its first 24 hours.
export async function isFinisher(userId: string) {
  const { count } = await adminClient().from("open_project_claims").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("state", "published");
  return (count ?? 0) > 0;
}
export const earlyUntil = (listedAt: string | null, now = Date.now()) => {
  if (!listedAt) return null;
  const until = Date.parse(listedAt) + OPEN_REWARDS.earlyAccessHours * 3600_000;
  return until > now ? new Date(until).toISOString() : null;
};

// Who may see a claim's private pages (its files, its voice report): the director, or our admin.
export async function viewer() {
  const { sessionClient } = await import("@/lib/supabase-server");
  const { isAdminEmail } = await import("@/lib/admin");
  const {
    data: { user },
  } = await (await sessionClient()).auth.getUser();
  if (!user) return null;
  let admin = false;
  if (isAdminEmail(user.email)) {
    const { data: m } = await adminClient().from("members").select("role").eq("user_id", user.id).maybeSingle();
    admin = m?.role === "admin";
  }
  return { id: user.id, email: user.email ?? "", admin };
}
export const mayView = (v: { id: string; admin: boolean } | null, claim: { user_id: string }) => !!v && (v.admin || v.id === claim.user_id);
