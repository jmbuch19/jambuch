import "server-only";
import { adminClient } from "@/lib/supabase-admin";
import { uploadPublic } from "@/lib/r2";
import { DEFAULT_MODEL, type SampleLang } from "./sample";

// The voices a writer can choose for their narrator (owner, 3 Dec 2026). Settings row "creators.voices", edited at
// /admin/creators/voices. Rules:
//   * only voices whose engine card says client_use "yes" (never the Ramayana cast or narrator);
//   * a language is offered only after the owner has listened to its preview and switched it on;
//   * the preview is a fixed short passage (the same for every voice), made once and public: it reads no writer's
//     story, so nothing private is in it.
// The writer hears the previews before paying for the sample, then their own story in the chosen voice.

export type VoiceLang = { offered: boolean; preview: string | null; model_id?: string; made_at?: string };
export type OfferedVoice = {
  voice_id: string;
  engine_id?: string;
  name: string;
  about: string;
  gender?: "male" | "female" | "other";
  langs: Partial<Record<SampleLang, VoiceLang>>;
};
export type VoiceSettings = { voices: OfferedVoice[] };

export const PREVIEW_TEXT: Record<SampleLang, string> = {
  gu: "એક નાનકડા ગામમાં, નદીના કિનારે, એક વૃદ્ધ દાદી રહેતાં હતાં. રોજ સાંજે બાળકો તેમની પાસે આવીને બેસતાં, અને દાદી તેમને એક નવી વાર્તા સંભળાવતાં.",
  hi: "एक छोटे से गाँव में, नदी के किनारे, एक बूढ़ी दादी रहती थीं। हर शाम बच्चे उनके पास आकर बैठते, और दादी उन्हें एक नई कहानी सुनातीं।",
  en: "In a small village by the river lived an old grandmother. Every evening the children gathered around her, and she told them a new story.",
};

export async function voiceSettings(): Promise<VoiceSettings> {
  const { data } = await adminClient().from("settings").select("value").eq("key", "creators.voices").maybeSingle();
  const v = (data?.value ?? {}) as Partial<VoiceSettings>;
  return { voices: Array.isArray(v.voices) ? v.voices : [] };
}

export async function saveVoiceSettings(v: VoiceSettings) {
  await adminClient().from("settings").upsert({ key: "creators.voices", value: v, updated_at: new Date().toISOString() });
}

// What a writer may choose for a story in this language: offered and with a preview to hear.
export type Choice = { voice_id: string; name: string; about: string; preview: string };
export async function choicesFor(lang: string): Promise<Choice[]> {
  const l = (["gu", "hi", "en"].includes(lang) ? lang : "en") as SampleLang;
  return (await voiceSettings()).voices
    .filter((v) => v.langs[l]?.offered && v.langs[l]?.preview)
    .map((v) => ({ voice_id: v.voice_id, name: v.name, about: v.about, preview: v.langs[l]!.preview! }));
}

// The voice and model for a request: the writer's choice if it is still offered in the story's language, else null
// (the language's default narrator in the sample settings is used).
export async function chosenVoice(voiceId: string | null | undefined, lang: string): Promise<{ voice_id: string; model_id: string } | null> {
  if (!voiceId) return null;
  const l = (["gu", "hi", "en"].includes(lang) ? lang : "en") as SampleLang;
  const v = (await voiceSettings()).voices.find((x) => x.voice_id === voiceId);
  const L = v?.langs[l];
  return v && L?.offered ? { voice_id: v.voice_id, model_id: L.model_id || DEFAULT_MODEL[l] } : null;
}

// One preview: the fixed passage in this voice and language, stored publicly (a new name each time, so a remade
// preview is never served from a cache).
export async function makePreview(voiceId: string, lang: SampleLang, modelId?: string): Promise<string> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set.");
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text: PREVIEW_TEXT[lang], model_id: modelId || DEFAULT_MODEL[lang] }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`ElevenLabs answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = await res.arrayBuffer();
  return uploadPublic(`creators/voices/${voiceId}-${lang}-${Date.now().toString(36)}.mp3`, body, "audio/mpeg");
}
