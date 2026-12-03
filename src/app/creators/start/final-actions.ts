"use server";

import { revalidatePath } from "next/cache";
import { sessionClient } from "@/lib/supabase-server";
import { adminClient } from "@/lib/supabase-admin";
import { signedPrivateUrl } from "@/lib/r2";
import { correctionsRequested, deliveriesOf, keyPrefix } from "@/lib/creators/final-delivery";
import { TERMS_VERSION } from "@/lib/creators/terms";

// The writer's side of the end of an order (owner, 3 Dec 2026): the preview, the corrections, the deletion box.

async function signedInUser() {
  const {
    data: { user },
  } = await (await sessionClient()).auth.getUser();
  return user ? { id: user.id } : null;
}

export type PreviewFile = { kind: string; name: string; url: string };

// Fresh 15-minute links to the watermarked preview (only the preview folder, only while it is with the writer).
export async function previewFiles(id: string): Promise<{ files?: PreviewFile[]; error?: string }> {
  const user = await signedInUser();
  if (!user) return { error: "Please sign in again." };
  const { data: r } = await adminClient().from("creator_requests").select("id, user_id, state, deliveries").eq("id", id).maybeSingle();
  if (!r || r.user_id !== user.id || !["preview", "changes_requested", "delivered"].includes(r.state)) return { error: "This preview isn’t available any more." };
  const files = deliveriesOf(r).filter((d) => d.stage === "preview" && d.key.startsWith(keyPrefix(id, "preview")));
  const out: PreviewFile[] = [];
  for (const f of files) {
    const url = await signedPrivateUrl({ url: "", bucket: "private", key: f.key }, 15 * 60).catch(() => null);
    if (url) out.push({ kind: f.kind, name: f.name, url });
  }
  return out.length ? { files: out } : { error: "The preview couldn’t be opened. Please try again." };
}

export async function sendCorrections(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await signedInUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const res = await correctionsRequested(id, user.id);
  revalidatePath("/creators/start");
  return res;
}

// The box before the clean download (brief §6B, §8): ticked once per order, recorded with the terms version.
export async function acknowledgeDeletion(id: string, lang: string): Promise<{ ok: boolean }> {
  const user = await signedInUser();
  if (!user) return { ok: false };
  const db = adminClient();
  const { data: r } = await db.from("creator_requests").select("user_id, state").eq("id", id).maybeSingle();
  if (!r || r.user_id !== user.id || r.state !== "delivered") return { ok: false };
  const { count } = await db.from("creator_consents").select("id", { count: "exact", head: true }).eq("request_id", id).eq("kind", "deletion_ack");
  if (!count) await db.from("creator_consents").insert({ user_id: user.id, request_id: id, kind: "deletion_ack", terms_version: TERMS_VERSION, language: ["gu", "hi"].includes(lang) ? lang : "en" });
  return { ok: true };
}
