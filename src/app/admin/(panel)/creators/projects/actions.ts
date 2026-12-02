"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { adminClient } from "@/lib/supabase-admin";
import { sendEmail } from "@/lib/email";
import { STUDIO_FROM, STUDIO_SIGNATURE, studioReplyTo } from "@/lib/creators/team";
import { redirect } from "next/navigation";
import { publishClaim } from "@/lib/creators/open-rewards";
import { groundworkApproved, type Presets } from "@/lib/creators/open-projects";
import { deleteForever, signedPrivatePutUrl, uploadPrivate } from "@/lib/r2";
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
  // The premiere (India time, from the form's date and time), or none.
  const pr = String(form.get("premiere_at") ?? "").trim();
  const premiereAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(pr) ? new Date(`${pr}:00+05:30`).toISOString() : null;
  const db = adminClient();
  const { data: before } = await db.from("open_projects").select("status, premiere_at, title, slug").eq("id", id).single();
  await db
    .from("open_projects")
    .update({
      status,
      youtube_url: youtube,
      minutes,
      chars,
      about,
      premiere_at: premiereAt,
      // First pick counts from the moment a project goes on the board.
      ...(status === "listed" && before?.status !== "listed" ? { listed_at: new Date().toISOString() } : {}),
      ...(presets !== undefined ? { presets } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  // Published: the claim becomes "published", the voucher is issued and the director is told what is theirs.
  if (status === "published" && before?.status !== "published") await publishClaim(id, youtube);
  if (status === "making") {
    await db.from("open_project_claims").update({ state: "making" }).eq("project_id", id).eq("state", "active");
  }
  // A new premiere date: the director is told, so they can invite their circle.
  if (premiereAt && premiereAt !== before?.premiere_at) {
    const { data: c } = await db.from("open_project_claims").select("email, first_name").eq("project_id", id).in("state", ["active", "making", "published"]).order("claimed_at", { ascending: false }).limit(1).maybeSingle();
    if (c) {
      const when = new Date(premiereAt).toLocaleString("en-IN", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
      await sendEmail({
        to: c.email,
        subject: `Your premiere: ${before?.title ?? "your project"}, ${when}`,
        text: [
          `Dear ${c.first_name},`,
          "",
          `${before?.title} premieres on our YouTube channel on ${when} (India time), with your name in the credits.`,
          youtube ? `The premiere link, to send to your family and friends: ${youtube}` : "We'll send the link as soon as it is ready.",
          "",
          "Invite your circle to watch it together; you can chat with them live during the premiere.",
          "",
          ...STUDIO_SIGNATURE,
        ].join("\n"),
        replyTo: studioReplyTo(),
        from: STUDIO_FROM,
      });
    }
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

// ---------------------------------------------------------------- the director's own copy (deliverables)

const KINDS = ["audio", "video", "clip"] as const;
const safe = (n: string) => n.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "file";

// A short-lived link to upload one finished file (large videos go straight to the private bucket).
export async function deliverableLink(claimId: number, name: string, kind: string) {
  await requireAdmin();
  if (!KINDS.includes(kind as (typeof KINDS)[number]) || !Number.isInteger(claimId)) return { ok: false as const, error: "Unknown file kind." };
  const key = `open-projects/${claimId}/deliverables/${kind}-${Date.now()}-${safe(name)}`;
  return { ok: true as const, key, url: await signedPrivatePutUrl(key, 3600) };
}

export async function deliverableSaved(claimId: number, key: string, name: string, kind: string, bytes: number) {
  await requireAdmin();
  if (!key.startsWith(`open-projects/${claimId}/deliverables/`) || !KINDS.includes(kind as (typeof KINDS)[number])) return { ok: false as const };
  const db = adminClient();
  const { data: c } = await db.from("open_project_claims").select("deliverables").eq("id", claimId).single();
  const list = ((c?.deliverables ?? []) as { key: string }[]).filter((x) => x.key !== key);
  await db
    .from("open_project_claims")
    .update({ deliverables: [...list, { kind, key, name: String(name).slice(0, 120), bytes: Math.max(0, Number(bytes) || 0), at: new Date().toISOString() }] })
    .eq("id", claimId);
  done();
  return { ok: true as const };
}

export async function deliverableRemove(form: FormData) {
  await requireAdmin();
  const claimId = Number(form.get("claim_id"));
  const key = String(form.get("key") ?? "");
  if (!key.startsWith(`open-projects/${claimId}/deliverables/`)) return;
  const db = adminClient();
  const { data: c } = await db.from("open_project_claims").select("deliverables").eq("id", claimId).single();
  await db.from("open_project_claims").update({ deliverables: ((c?.deliverables ?? []) as { key: string }[]).filter((x) => x.key !== key) }).eq("id", claimId);
  await deleteForever({ bucket: "private", key, url: "" }).catch(() => {});
  done();
}

// ---------------------------------------------------------------- the invitation to paid work

// A director whose takes were consistently good is invited to narrate paid Varta Vishva productions.
export async function inviteToNarrate(form: FormData) {
  await requireAdmin();
  const claimId = Number(form.get("claim_id"));
  const db = adminClient();
  const { data: c } = await db.from("open_project_claims").select("id, email, first_name, invited_at").eq("id", claimId).single();
  if (!c || c.invited_at) return;
  await db.from("open_project_claims").update({ invited_at: new Date().toISOString() }).eq("id", claimId);
  await sendEmail({
    to: c.email,
    subject: "An invitation: narrate for Varta Vishva",
    text: [
      `Dear ${c.first_name},`,
      "",
      "We listened to every take of your project, and your voice is consistently clear, steady and warm.",
      "We would like to invite you to narrate some of our paid productions. Each one is paid per finished minute, agreed before you start.",
      "",
      "If you're interested, simply reply to this email with the languages you read in and when you're usually free. There's no obligation.",
      "",
      ...STUDIO_SIGNATURE,
    ].join("\n"),
    replyTo: studioReplyTo(),
    from: STUDIO_FROM,
  });
  done();
}

// A creator page on vartavishva.in can be taken down (and put back) by the admin.
export async function toggleProfile(form: FormData) {
  await requireAdmin();
  const userId = String(form.get("user_id") ?? "");
  const hidden = form.get("hidden") === "1";
  await adminClient().from("creator_profiles").update({ hidden, updated_at: new Date().toISOString() }).eq("user_id", userId);
  done();
}
