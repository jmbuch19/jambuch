"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { adminClient } from "@/lib/supabase-admin";
import { deleteForever, signedPrivatePutUrl } from "@/lib/r2";
import { deliveryProblem } from "@/lib/creators/delivery";
import { deliveriesOf, EXTENSIONS, keyPrefix, safeName, sendPreview, STAGE_KINDS, unlockFinal, type DeliveryKind, type Stage } from "@/lib/creators/final-delivery";

// The studio's side of the end of an order (owner, 3 Dec 2026): upload the watermarked preview and the clean files
// (straight to the private bucket), send the preview, and mark a final payment received by hand.

const done = (id: string) => {
  revalidatePath(`/admin/creators/${id}`);
  revalidatePath("/admin/creators");
};

function check(id: string, stage: string, kind: string, name: string): string | null {
  if (!(stage in STAGE_KINDS)) return "Unknown stage.";
  if (!STAGE_KINDS[stage as Stage].includes(kind as DeliveryKind)) return `A ${stage} can't be a ${kind} file.`;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (!EXTENSIONS[kind as DeliveryKind].includes(ext)) return `A ${kind} file must be ${EXTENSIONS[kind as DeliveryKind].join(" or ")}.`;
  if (stage === "final") return deliveryProblem(id, `${keyPrefix(id, "final")}${safeName(name)}`, kind as DeliveryKind);
  return null;
}

export async function deliveryUploadLink(id: string, stage: string, kind: string, name: string) {
  await requireAdmin();
  const problem = check(id, stage, kind, name);
  if (problem) return { ok: false as const, error: problem };
  const key = `${keyPrefix(id, stage as Stage)}${safeName(name)}`;
  return { ok: true as const, key, url: await signedPrivatePutUrl(key, 3600) };
}

export async function deliverySaved(id: string, stage: string, kind: string, key: string, name: string, bytes: number) {
  await requireAdmin();
  if (check(id, stage, kind, name) || !key.startsWith(keyPrefix(id, stage as Stage))) return { ok: false as const };
  const db = adminClient();
  const { data: r } = await db.from("creator_requests").select("deliveries").eq("id", id).single();
  const list = deliveriesOf(r ?? {}).filter((d) => d.key !== key);
  const item = { stage, kind, key, name: String(name).slice(0, 120), bytes: Math.max(0, Number(bytes) || 0), at: new Date().toISOString() };
  await db.from("creator_requests").update({ deliveries: [...list, item] }).eq("id", id);
  done(id);
  return { ok: true as const };
}

export async function deliveryRemove(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const key = String(form.get("key") ?? "");
  if (!key.startsWith(`creators/${id}/preview/`) && !key.startsWith(`creators/${id}/final/`)) return;
  const db = adminClient();
  const { data: r } = await db.from("creator_requests").select("deliveries, state").eq("id", id).single();
  if (r?.state === "delivered") return; // the writer is downloading these
  await db.from("creator_requests").update({ deliveries: deliveriesOf(r ?? {}).filter((d) => d.key !== key) }).eq("id", id);
  await deleteForever({ bucket: "private", key, url: "" }).catch(() => {});
  done(id);
}

export async function sendPreviewAction(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const res = await sendPreview(id);
  if (!res.ok) console.error("admin: preview not sent for", id, res.error);
  done(id);
}

// By hand until Razorpay is switched on (like "advance received").
export async function finalReceived(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  await unlockFinal(id);
  done(id);
}
