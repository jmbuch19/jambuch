import "server-only";
import { adminClient } from "@/lib/supabase-admin";
import { readPrivate } from "@/lib/r2";
import { sendEmail } from "@/lib/email";
import { STUDIO_FROM, STUDIO_SIGNATURE, studioReplyTo } from "@/lib/creators/team";
import { checkTake } from "@/lib/creators/take-check";

// Where the admin keeps a project's story text (the home PC's text.txt), for the "right words" check.
export const storyTextKey = (projectId: string) => `open-projects/texts/${projectId}.txt`;

// Checks every take of a claim still marked "checking", then tells the writer what Saathi found.
export async function runTakeChecks(claimId: number) {
  const db = adminClient();
  const { data: claim } = await db.from("open_project_claims").select("id, email, first_name, parts, project_id, open_projects(slug, title, lang)").eq("id", claimId).maybeSingle();
  if (!claim) return { checked: 0 };
  const pj = claim.open_projects as unknown as { slug: string; title: string; lang: string };
  const { data: takes } = await db.from("open_project_takes").select("id, key, scene, take").eq("claim_id", claimId).eq("status", "checking").order("id");
  if (!takes?.length) return { checked: 0 };
  let storyText: string | null = null;
  try {
    storyText = new TextDecoder().decode(await readPrivate(storyTextKey(claim.project_id)));
  } catch {
    storyText = null; // not given yet: the words check is skipped
  }
  // An adapted telling or a translation is the writer's own words: they are not compared with the original.
  const ownWords = (claim.parts as string[]).some((x) => x === "telling" || x === "language");
  const lines: string[] = [];
  for (const t of takes) {
    let status: string;
    let result: Record<string, unknown>;
    try {
      ({ status, result } = await checkTake(t.key, { lang: pj.lang, storyText, ownWords }));
    } catch (e) {
      status = "not_checked";
      result = { problems: [], notes: ["We couldn't check this one automatically; a person from our team will listen."], error: e instanceof Error ? e.message : String(e) };
    }
    await db.from("open_project_takes").update({ status, result, checked_at: new Date().toISOString() }).eq("id", t.id);
    const problems = (result.problems as string[]) ?? [];
    lines.push(
      status === "good"
        ? `Scene ${t.scene}, take ${t.take}: a good take.`
        : status === "retake"
          ? `Scene ${t.scene}, take ${t.take}: one more take, please. ${problems.join(" ")}`
          : `Scene ${t.scene}, take ${t.take}: ${problems[0] ?? "a person from our team will listen."}`,
    );
  }
  await sendEmail({
    to: claim.email,
    subject: `Saathi listened to your recording${takes.length > 1 ? "s" : ""}: ${pj.title}`,
    text: [`Dear ${claim.first_name},`, "", ...lines, "", `Your project: https://jambuch.in/creators/projects/${pj.slug}`, "", ...STUDIO_SIGNATURE].join("\n"),
    replyTo: studioReplyTo(),
    from: STUDIO_FROM,
  });
  return { checked: takes.length };
}

// Starts the check in the background (the route answers at once and works after the response).
export async function triggerTakeChecks(claimId: number) {
  const secret = process.env.CRON_SECRET;
  const base = process.env.VERCEL_ENV === "production" || !process.env.VERCEL_URL ? "https://jambuch.in" : `https://${process.env.VERCEL_URL}`;
  if (!secret) {
    console.error("open projects: CRON_SECRET missing; take check not started for claim", claimId);
    return false;
  }
  try {
    const res = await fetch(`${base}/api/creators/take-check`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ claimId }),
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok;
  } catch (e) {
    console.error("open projects: take check not started", claimId, e instanceof Error ? e.message : e);
    return false;
  }
}
