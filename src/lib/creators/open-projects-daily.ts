import "server-only";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { deleteForever, listPrivate } from "@/lib/r2";
import { STUDIO_FROM, STUDIO_SIGNATURE, studioReplyTo } from "@/lib/creators/team";
import { CLAIM_DAYS, REMIND_DAY, indiaDate, lapsesAt, type Claim } from "@/lib/creators/open-projects";
import { triggerTakeChecks } from "@/lib/creators/take-job";

// Open projects, once a day (owner, 2 Dec 2026): a reminder on day 10 to a writer who hasn't sent anything, the claim
// lapsing on day 15 (the project goes back to the board), and the files of a project given back or lapsed deleted.
export async function openProjectsDaily(now = new Date()) {
  const db = adminClient();
  const day = 86400_000;
  const t = now.getTime();
  const out = { reminded: 0, expired: 0, purged: 0 };

  const { data: waiting } = await db
    .from("open_project_claims")
    .select("id, email, first_name, claimed_at, reminded_at, open_projects(slug, title)")
    .eq("state", "active")
    .is("started_at", null)
    .lt("claimed_at", new Date(t - REMIND_DAY * day).toISOString())
    .limit(200);
  for (const c of (waiting ?? []) as unknown as (Pick<Claim, "id" | "email" | "first_name" | "claimed_at" | "reminded_at"> & { open_projects: { slug: string; title: string } })[]) {
    const pj = c.open_projects;
    if (Date.parse(c.claimed_at) < t - CLAIM_DAYS * day) {
      const { count } = await db.from("open_project_claims").update({ state: "expired", ended_at: now.toISOString() }, { count: "exact" }).eq("id", c.id).eq("state", "active").is("started_at", null);
      if (count) {
        out.expired++;
        await sendEmail({
          to: c.email,
          subject: `Open projects: ${pj.title} is back on the board`,
          text: [
            `Dear ${c.first_name},`,
            "",
            `Nothing arrived for ${pj.title} in ${CLAIM_DAYS} days, so it has gone back to the board for someone else.`,
            "You're welcome to pick another project, or this one again if it is still open: https://jambuch.in/creators/projects",
            "",
            ...STUDIO_SIGNATURE,
          ].join("\n"),
          replyTo: studioReplyTo(),
          from: STUDIO_FROM,
        });
      }
      continue;
    }
    if (c.reminded_at) continue;
    const ok = await sendEmail({
      to: c.email,
      subject: `Open projects: ${pj.title} is waiting for you`,
      text: [
        `Dear ${c.first_name},`,
        "",
        `${pj.title} is still yours. Please send your first part by ${indiaDate(lapsesAt(c))}: a recording, your telling, a translation or your direction notes.`,
        "If you can't make it, you can give it back on the page, so someone else can make it.",
        "",
        `Your project: https://jambuch.in/creators/projects/${pj.slug}`,
        "",
        ...STUDIO_SIGNATURE,
      ].join("\n"),
      replyTo: studioReplyTo(),
      from: STUDIO_FROM,
    });
    if (ok) {
      await db.from("open_project_claims").update({ reminded_at: now.toISOString() }).eq("id", c.id);
      out.reminded++;
    }
  }

  // Given back or lapsed: what the writer sent is deleted (the claim row stays, as a record of who had it).
  const { data: done } = await db.from("open_project_claims").select("id, sent").in("state", ["released", "expired"]).or("sent.neq.[],direction_notes.not.is.null").limit(100);
  for (const c of done ?? []) {
    const keys = await listPrivate(`open-projects/${c.id}/`).catch(() => [] as string[]);
    for (const key of keys) await deleteForever({ bucket: "private", key, url: "" });
    await db.from("open_project_claims").update({ sent: [], direction_notes: null }).eq("id", c.id);
    await db.from("open_project_takes").delete().eq("claim_id", c.id);
    out.purged++;
  }

  // A take still "checking" after 30 minutes (the background check died): start it again.
  const { data: stuck } = await db.from("open_project_takes").select("claim_id").eq("status", "checking").lt("created_at", new Date(t - 30 * 60_000).toISOString()).limit(50);
  for (const id of new Set((stuck ?? []).map((x) => x.claim_id as number))) await triggerTakeChecks(id);
  return out;
}
