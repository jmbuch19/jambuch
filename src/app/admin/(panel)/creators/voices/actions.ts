"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { makePreview, saveVoiceSettings, voiceSettings, type OfferedVoice } from "@/lib/creators/voices";
import type { SampleLang } from "@/lib/creators/sample";

// Voices writers can choose (owner, 3 Dec 2026). See src/lib/creators/voices.ts for the rules.

const LANGS = ["gu", "hi", "en"] as const;
const isLang = (l: string): l is SampleLang => (LANGS as readonly string[]).includes(l);
const ID = /^[A-Za-z0-9]{10,40}$/;
const done = () => revalidatePath("/admin/creators/voices");
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function saveVoice(form: FormData) {
  await requireAdmin();
  const voiceId = text(form, "voice_id", 40);
  if (!ID.test(voiceId)) return;
  // The owner's tick: the engine card says client_use "yes" (never the Ramayana cast or narrator).
  if (form.get("cleared") !== "on") return;
  const s = await voiceSettings();
  const old = s.voices.find((v) => v.voice_id === voiceId);
  const gender = text(form, "gender", 10);
  const v: OfferedVoice = {
    voice_id: voiceId,
    engine_id: text(form, "engine_id", 60) || old?.engine_id,
    name: text(form, "name", 60) || old?.name || "A voice",
    about: text(form, "about", 300) || old?.about || "",
    gender: gender === "male" || gender === "female" ? gender : "other",
    langs: old?.langs ?? {},
  };
  await saveVoiceSettings({ voices: [...s.voices.filter((x) => x.voice_id !== voiceId), v] });
  done();
}

export async function removeVoice(form: FormData) {
  await requireAdmin();
  const voiceId = String(form.get("voice_id") ?? "");
  const s = await voiceSettings();
  await saveVoiceSettings({ voices: s.voices.filter((v) => v.voice_id !== voiceId) });
  done();
}

// A preview in one language (costs a few ElevenLabs credits). A new preview is not offered until listened to again.
export async function previewAction(form: FormData) {
  await requireAdmin();
  const voiceId = String(form.get("voice_id") ?? "");
  const lang = String(form.get("lang") ?? "");
  const model = text(form, "model_id", 60);
  if (!isLang(lang)) return;
  const s = await voiceSettings();
  const v = s.voices.find((x) => x.voice_id === voiceId);
  if (!v) return;
  try {
    const url = await makePreview(voiceId, lang, /^[a-z0-9_]{3,60}$/.test(model) ? model : undefined);
    v.langs[lang] = { offered: false, preview: url, model_id: /^[a-z0-9_]{3,60}$/.test(model) ? model : undefined, made_at: new Date().toISOString() };
    await saveVoiceSettings(s);
  } catch (e) {
    console.error("voices: preview failed", voiceId, lang, e instanceof Error ? e.message : e);
  }
  done();
}

export async function offerAction(form: FormData) {
  await requireAdmin();
  const voiceId = String(form.get("voice_id") ?? "");
  const lang = String(form.get("lang") ?? "");
  if (!isLang(lang)) return;
  const s = await voiceSettings();
  const L = s.voices.find((x) => x.voice_id === voiceId)?.langs[lang];
  if (!L?.preview) return;
  L.offered = form.get("offered") === "on";
  await saveVoiceSettings(s);
  done();
}
