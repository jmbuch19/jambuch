"use server";

import { revalidatePath } from "next/cache";
import { sessionClient } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase-admin";
import { choicesFor } from "@/lib/creators/voices";
import { alertTo } from "@/lib/creators/team";
import { sendEmail } from "@/lib/email";

// The writer picks their narrator (owner, 3 Dec 2026): before paying for the sample, or after hearing it while the
// one free remake is still unused (it is then made in the new voice; the studio is told).
export async function chooseNarrator(id: string, voiceId: string): Promise<{ ok: boolean; error?: string }> {
  const {
    data: { user },
  } = await (await sessionClient()).auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const db = adminClient();
  const { data: r } = await db
    .from("creator_requests")
    .select("id, user_id, state, sample_state, sample_remakes, language, narrator_voice_id, name, email")
    .eq("id", id)
    .maybeSingle();
  if (!r || r.user_id !== user.id) return { ok: false, error: "This request isn’t yours." };
  const before = r.state === "sample_due";
  const afterSample = r.state === "submitted" && r.sample_state === "sent" && (r.sample_remakes ?? 0) < 1;
  if (!before && !afterSample) return { ok: false, error: "The voice can’t be changed at this stage." };
  const choice = (await choicesFor(r.language ?? "en")).find((c) => c.voice_id === voiceId);
  if (!choice) return { ok: false, error: "That voice isn’t available for your story’s language." };
  if (r.narrator_voice_id === voiceId) return { ok: true };
  await db.from("creator_requests").update({ narrator_voice_id: voiceId, updated_at: new Date().toISOString() }).eq("id", id);
  if (afterSample) {
    // The studio gives the free remake (admin's click); the sample follows the new choice.
    await db.from("creator_sample_notes").insert({ request_id: id, user_id: user.id, kind: "other", note: `Please remake my sample in another voice: «${choice.name}».`, status: "open", stage: "sample" });
    const studio = await alertTo("reviewer");
    if (studio)
      await sendEmail({
        to: studio,
        subject: `New voice chosen after the sample: ${r.name || r.email}`,
        text: `The writer chose «${choice.name}» after hearing their sample. Give the free remake: it is made in the new voice.\nhttps://jambuch.in/admin/creators/${id}`,
      });
  }
  revalidatePath("/creators/start");
  return { ok: true };
}
