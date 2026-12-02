import "server-only";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import { readPrivate } from "@/lib/r2";

// Saathi's automatic check of a writer's recording for an Open project (owner, 3 Dec 2026). Every verdict says why,
// in plain words, and what to do: the Saathi guardrails ("every decision explained"). Measures come from FFmpeg
// (length, loudness, peaks, noise floor, long silences) and ElevenLabs speech-to-text (language, pace, words).
// A take is "good", or "retake" with the reasons; things worth knowing that don't need a retake are notes.

const run = promisify(execFile);

export type Measures = {
  seconds: number;
  lufs: number | null; // integrated loudness
  peak: number | null; // true peak, dBFS
  rms: number | null;
  noise: number | null; // noise floor, dB (null: none measurable, i.e. clean)
  pauses: { at: number; seconds: number }[]; // silences of 5 s or more
};
export type Heard = { text: string; language: string | null; probability: number | null } | null;
export type Verdict = { status: "good" | "retake"; problems: string[]; codes: string[]; notes: string[]; pace: number | null };

// For a raw voice recording at home (we level and clean it in the mix).
export const TAKE_LIMITS = {
  minSeconds: 5,
  maxSeconds: 20 * 60,
  quietLufs: -32,
  loudLufs: -10,
  peakDbfs: -0.5,
  noiseFloor: -42, // dB: above this, a fan, traffic or a TV is likely
  minVoiceOverNoise: 18, // dB between the voice and the room
  pauseSeconds: 5,
  fastPace: 1.35, // × our narration rate
  slowPace: 0.55,
  minWordsInText: 0.5, // share of the heard words found in the story's text
};
// Our narration rate, characters a minute (as the price engine's settings).
const CHARS_PER_MINUTE: Record<string, number> = { gu: 700, hi: 800, en: 850 };
const LANG_CODES: Record<string, string[]> = { gu: ["gu", "guj"], hi: ["hi", "hin"], en: ["en", "eng"] };
const LANG_NAME: Record<string, string> = { gu: "Gujarati", hi: "Hindi", en: "English" };
// Speech-to-text's language codes, as names.
const HEARD_NAME: Record<string, string> = { guj: "Gujarati", gu: "Gujarati", hin: "Hindi", hi: "Hindi", eng: "English", en: "English", mar: "Marathi", urd: "Urdu", ben: "Bengali", pan: "Punjabi", san: "Sanskrit", tam: "Tamil", tel: "Telugu", kan: "Kannada", mal: "Malayalam" };

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
// The LAST match: FFmpeg's EBU meter prints a running "I: … LUFS" line from the start (-70 at first) before its
// summary, so the summary's figure is the last one.
const num = (re: RegExp, s: string) => {
  const all = [...s.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))];
  const m = all.at(-1);
  if (!m) return null;
  return m[1] === "-inf" ? -Infinity : Number(m[1]);
};

export async function measure(path: string): Promise<Measures> {
  if (!ffmpegPath) throw new Error("FFmpeg is not available on this server.");
  const out = await run(ffmpegPath, ["-hide_banner", "-nostats", "-i", path, "-af", `astats=measure_perchannel=none,ebur128=peak=true,silencedetect=n=-45dB:d=${TAKE_LIMITS.pauseSeconds}`, "-f", "null", "-"], {
    timeout: 240_000,
    maxBuffer: 64 * 1024 * 1024,
  }).catch((e: { stderr?: string }) => ({ stderr: e.stderr ?? "" }));
  const s = String(out.stderr);
  const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(s);
  if (!d) throw new Error("unreadable");
  const seconds = Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]);
  const noise = num(/Noise floor dB:\s*(-inf|-?\d+(?:\.\d+)?)/, s);
  const pauses: Measures["pauses"] = [];
  for (const m of s.matchAll(/silence_end:\s*(\d+(?:\.\d+)?)\s*\|\s*silence_duration:\s*(\d+(?:\.\d+)?)/g)) {
    const end = Number(m[1]);
    const len = Number(m[2]);
    pauses.push({ at: Math.max(0, end - len), seconds: Math.round(len * 10) / 10 });
  }
  return {
    seconds: Math.round(seconds * 10) / 10,
    lufs: num(/I:\s*(-?\d+(?:\.\d+)?) LUFS/, s),
    peak: num(/Peak:\s*(-inf|-?\d+(?:\.\d+)?) dBFS/, s),
    rms: num(/RMS level dB:\s*(-inf|-?\d+(?:\.\d+)?)/, s),
    noise: noise === -Infinity ? null : noise,
    pauses,
  };
}

// ElevenLabs Scribe, no language given, so it tells us what it heard.
export async function listen(path: string): Promise<Heard> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return null;
  const form = new FormData();
  form.append("model_id", "scribe_v1");
  form.append("file", new Blob([new Uint8Array(await readFile(path))]), "take");
  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": key }, body: form, signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`speech-to-text ${res.status}`);
  const j = (await res.json()) as { text?: string; language_code?: string; language_probability?: number };
  return { text: String(j.text ?? ""), language: j.language_code ?? null, probability: typeof j.language_probability === "number" ? j.language_probability : null };
}

const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

// Pure: the measures (and what was heard) → Saathi's verdict, every reason in plain words.
export function verdict(m: Measures, heard: Heard, ctx: { lang: string; storyText: string | null; ownWords: boolean }): Verdict {
  const L = TAKE_LIMITS;
  const problems: string[] = [];
  const codes: string[] = []; // the reasons, for Saathi's voice report
  const add = (code: string, text: string) => {
    codes.push(code);
    problems.push(text);
  };
  const notes: string[] = [];
  if (m.seconds < L.minSeconds) add("short", `It is only ${m.seconds} seconds long. Please record the whole scene in one file.`);
  if (m.seconds > L.maxSeconds) notes.push(`It is ${mmss(m.seconds)} long. That's fine, but one file per scene is easier for both of us.`);
  if (m.lufs !== null && m.lufs < L.quietLufs) add("quiet", "Your voice is very quiet. Hold the phone about a hand’s width from your mouth, and speak as if to someone across a table.");
  if (m.lufs !== null && m.lufs > L.loudLufs) add("loud", "It is recorded too loud. Hold the phone a little further away, or speak a little softer.");
  if (m.peak !== null && m.peak >= L.peakDbfs) add("peaks", "Some words hit the top and may crackle. Move the phone a little further away for the loud moments.");
  const overNoise = m.rms !== null && m.noise !== null ? m.rms - m.noise : null;
  if (m.noise !== null && (m.noise > L.noiseFloor || (overNoise !== null && overNoise < L.minVoiceOverNoise))) {
    add("noise", "There is steady noise behind your voice: a fan, an AC, traffic or a TV. Please switch off what you can, or try a quieter room (a room with curtains and a bed is best).");
  }
  for (const p of m.pauses.slice(0, 3)) {
    const n = Math.round(p.seconds);
    const article = /^(8|11|18|80|8\d)$/.test(String(n)) ? "An" : "A";
    notes.push(`${article} ${n}-second silence at ${mmss(p.at)}. If that wasn't meant, no need to record again: we trim it.`);
  }

  let rate: number | null = null;
  if (heard) {
    const want = LANG_CODES[ctx.lang] ?? [ctx.lang];
    const wrongLanguage = !!heard.language && !want.includes(heard.language.toLowerCase());
    if (wrongLanguage) {
      add("language", `We heard this as ${HEARD_NAME[heard.language!.toLowerCase()] ?? heard.language!.toUpperCase()}, not ${LANG_NAME[ctx.lang] ?? ctx.lang}. The project is told in ${LANG_NAME[ctx.lang] ?? ctx.lang}: please record it in that language.`);
    } else if (heard.probability !== null && heard.probability < 0.6) {
      notes.push("The words were hard to make out in places. Speak a little slower and clearer, especially at the ends of sentences.");
    }
    const chars = heard.text.replace(/\s+/g, " ").trim().length;
    rate = m.seconds > 20 && chars ? chars / (m.seconds / 60) / (CHARS_PER_MINUTE[ctx.lang] ?? 750) : null;
    if (rate !== null && rate > L.fastPace) add("fast", "It is quite fast. Slow down and let the sentences breathe: listeners need a moment to see each picture.");
    else if (rate !== null && rate < L.slowPace) notes.push("It is slow in places. That's fine for a dramatic moment; elsewhere a little quicker keeps listeners with you.");
    // (Not when the language is already wrong: one clear reason is enough.)
    if (ctx.storyText && !ctx.ownWords && !wrongLanguage) {
      const story = new Set(words(ctx.storyText));
      const got = words(heard.text);
      if (got.length >= 20) {
        const inText = got.filter((w) => story.has(w)).length / got.length;
        if (inText < L.minWordsInText) add("words", "Much of what we heard isn't in the story's text. Please check it is this project's story, and read it as written.");
      }
    }
  } else {
    notes.push("We couldn't listen for the words this time; a person from our team will.");
  }
  return { status: problems.length ? "retake" : "good", problems, codes, notes, pace: rate === null ? null : Math.round(rate * 100) / 100 };
}

// Downloads one take from the private bucket, measures and listens, and gives the verdict.
export async function checkTake(key: string, ctx: { lang: string; storyText: string | null; ownWords: boolean }) {
  const dir = await mkdtemp(join(tmpdir(), "take-"));
  const path = join(dir, key.split("/").pop() || "take");
  try {
    await writeFile(path, await readPrivate(key));
    let m: Measures;
    try {
      m = await measure(path);
    } catch {
      return { status: "unreadable" as const, result: { problems: ["We couldn't open this file. Please send it again as mp3, m4a or wav."], notes: [] } };
    }
    let heard: Heard = null;
    let listenError: string | null = null;
    try {
      heard = await listen(path);
    } catch (e) {
      listenError = e instanceof Error ? e.message : String(e);
    }
    const v = verdict(m, heard, ctx);
    return { status: v.status, result: { ...m, heard_language: heard?.language ?? null, language_probability: heard?.probability ?? null, heard_chars: heard?.text.length ?? null, listen_error: listenError, problems: v.problems, codes: v.codes, pace: v.pace, notes: v.notes } };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
