"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { STUDIO_FROM, STUDIO_SIGNATURE, studioReplyTo } from "@/lib/creators/team";
import { redirect } from "next/navigation";
import { creditLine } from "@/lib/creators/open-parts";
import { groundworkApproved, type Presets } from "@/lib/creators/open-projects";
import { uploadPrivate } from "@/lib/r2";
import { storyTextKey } from "@/lib/creators/take-job";

// Admin for Open projects: list a project once the home PC's groundwork is in, paste its presets, move a picked
// project into the studio, publish it with its YouTube link, or release a claim.

const STATUSES = ["prep", "listed", "making", "published", "retired"];
const done = () => {
  revalidatePath("/admin/creators/projects");
  revalidatePath("/creators/projects", "layout");
};

export async function saveProject(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!STATUSES.includes(status)) return;
  const youtube = String(form.get("youtube_url") ?? "").trim() || null;
  let presets: unknown = undefined;
  const raw = String(form.get("presets") ?? "").trim();
  if (raw) {
    try {
      presets = JSON.parse(raw);
    } catch {
      console.error("admin: presets are not valid JSON for", id);
      return;
    }
  }
  // On the board only once the home PC has approved the groundwork (its presets.json says "approved"; reply of 2 Dec).
  if (status === "listed") {
    const db0 = adminClient();
    const current = presets !== undefined ? presets : (await db0.from("open_projects").select("presets").eq("id", id).single()).data?.presets;
    if (!groundworkApproved({ presets: (current ?? {}) as Presets })) {
      redirect(`/admin/creators/projects?not_ready=${encodeURIComponent(id)}#p-${id}`);
    }
  }
  // The story's text (the home PC's text.txt), kept privately for Saathi's "right words" check of recordings.
  const story = String(form.get("story_text") ?? "").replace(/\r\n?/g, "\n").trim();
  if (story.length >= 200) await uploadPrivate(storyTextKey(id), new TextEncoder().encode(story).buffer as ArrayBuffer, "text/plain; charset=utf-8");
  const minutes = Number(form.get("minutes")) || null;
  const chars = Number(form.get("chars")) || (story.length >= 200 ? story.length : null);
  const about = String(form.get("about") ?? "").trim() || null;
  const db = adminClient();
  await db
    .from("open_projects")
    .update({ status, youtube_url: youtube, minutes, chars, about, ...(presets !== undefined ? { presets } : {}), updated_at: new Date().toISOString() })
    .eq("id", id);
  // Published: the live claim becomes "published" and the writer is told.
  if (status === "published") {
    const { data: c } = await db.from("open_project_claims").select("id, email, first_name, parts, credit_name").eq("project_id", id).in("state", ["active", "making"]).maybeSingle();
    if (c) {
      await db.from("open_project_claims").update({ state: "published", ended_at: new Date().toISOString() }).eq("id", c.id);
      const { data: pj } = await db.from("open_projects").select("title").eq("id", id).single();
      await sendEmail({
        to: c.email,
        subject: `${pj?.title ?? "Your project"} is on YouTube`,
        text: [
          `Dear ${c.first_name},`,
          "",
          `${pj?.title} is live on our YouTube channel, with your credit: "${creditLine(c.parts, c.credit_name || c.first_name)}".`,
          youtube ? `Watch and share: ${youtube}` : "",
          "",
          "Thank you for making it with us.",
          "",
          ...STUDIO_SIGNATURE,
        ].join("\n"),
        replyTo: studioReplyTo(),
        from: STUDIO_FROM,
      });
    }
  }
  if (status === "making") {
    await db.from("open_project_claims").update({ state: "making" }).eq("project_id", id).eq("state", "active");
  }
  done();
}

export async function releaseClaim(form: FormData) {
  await requireAdmin();
  const id = Number(form.get("claim_id"));
  if (!id) return;
  await adminClient().from("open_project_claims").update({ state: "released", ended_at: new Date().toISOString() }).eq("id", id).in("state", ["active", "making"]);
  done();
}
