// The bridge between the website's StudioSaathi and the home PC's engine (owner, 1 Dec 2026: "identical/mirror
// image engine in our webcodebase… as a guide for our Saathi"). Everything here USES the engine's own files from
// src/engine-mirror/ (synced unchanged by scripts/engine-sync.mjs, checked before every build); nothing restates
// an engine rule. Parity register: src/engine-mirror/docs/saathi-parity.md (row 2: "validate before sending;
// exact words").

import schema from "@/engine-mirror/engine/order/saathi-judgment.schema.json";
import intakeSchema from "@/engine-mirror/engine/order/intake.schema.json";
import labels from "@/engine-mirror/engine/order/labels.json";
import { AUDIENCES, GENRES, GUARDRAILS, quoteFound, resolveSections as resolve } from "@/engine-mirror/engine/genres.mjs";
import { checkSaathi, fromSaathi, moodmapFromSaathi } from "@/engine-mirror/engine/saathi.mjs";
import { CARD_BY_ID } from "./genre-cards";

// ---------------------------------------------------------------- the reading, in the engine's shape

export type EngineQuote = { quote: string; why?: string };
export type SaathiJudgment = {
  primary_genre: string;
  secondary_genres: { genre: string; confidence?: number; quotes: EngineQuote[]; counter_quotes?: EngineQuote[] }[];
  tone: string;
  period_place?: string;
  suitable_for: string;
  confidence: number;
  supporting_quotes: EngineQuote[];
  counter_quotes: EngineQuote[];
  tonal_pivots: { quote: string; from: string; to: string }[];
  must_land_moments: { quote: string; kind: string }[];
  for_you_decide: { choice: string; proposal: string; why?: string }[];
};
export type EngineFlag = { id: string; needs?: string; [k: string]: unknown };

export const ENGINE_JUDGMENT_SCHEMA = schema as unknown as JsonSchema;
export const ENGINE_GENRE_IDS = Object.keys(GENRES as Record<string, unknown>);
export const ENGINE_AUDIENCE_IDS = AUDIENCES as readonly string[];

// ---------------------------------------------------------------- paragraphs

// The website sends the story's paragraphs (the engine's intake: script.paragraphs); quotes are checked against
// them. Blank lines separate paragraphs; a story without blank lines is split at line breaks.
export function storyParagraphs(story: string): string[] {
  const text = story.replace(/\r\n/g, "\n").trim();
  const byBlank = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return byBlank.length > 1 ? byBlank : text.split("\n").map((p) => p.trim()).filter(Boolean);
}

// ---------------------------------------------------------------- the schema Saathi answers in

type JsonSchema = { [k: string]: unknown; type?: string | string[]; enum?: unknown[]; properties?: Record<string, JsonSchema>; items?: JsonSchema; required?: string[] };

// The engine's schema, as the answer format for the AI call: limits that format can't take are removed here and
// checked afterwards by validateEngine() against the same file; every field is required (empty lists allowed).
export function answerSchemaFrom(s: JsonSchema): JsonSchema {
  const DROP = new Set(["$schema", "$id", "title", "minLength", "maxLength", "minItems", "maxItems", "minimum", "maximum"]);
  const out: JsonSchema = {};
  for (const [k, v] of Object.entries(s)) {
    if (DROP.has(k)) continue;
    if (k === "properties" && v && typeof v === "object") {
      out.properties = Object.fromEntries(Object.entries(v as Record<string, JsonSchema>).map(([p, sub]) => [p, answerSchemaFrom(sub)]));
    } else if (k === "items" && v && typeof v === "object") out.items = answerSchemaFrom(v as JsonSchema);
    else out[k] = v;
  }
  if (out.enum && !out.type) out.type = "string";
  if (out.properties) {
    out.required = Object.keys(out.properties);
    out.additionalProperties = false;
  }
  return out;
}

// ---------------------------------------------------------------- the check before sending (row 2)

// Every rule the engine's schema states: type, enum, required, no extra fields, lengths, counts, ranges.
export function validateEngine(value: unknown, s: JsonSchema = ENGINE_JUDGMENT_SCHEMA, at = "judgment"): string[] {
  const errs: string[] = [];
  const types = [s.type].flat().filter(Boolean) as string[];
  const typeOf = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v);
  if (types.length && !types.some((t) => t === typeOf(value) || (t === "number" && typeOf(value) === "integer"))) return [`${at}: expected ${types.join("|")}`];
  if (s.enum && !s.enum.includes(value)) errs.push(`${at}: "${String(value)}" is not one of the engine's words`);
  const n = (k: string) => (typeof s[k] === "number" ? (s[k] as number) : null);
  if (typeof value === "string") {
    if (n("minLength") !== null && value.length < n("minLength")!) errs.push(`${at}: shorter than ${n("minLength")}`);
    if (n("maxLength") !== null && value.length > n("maxLength")!) errs.push(`${at}: longer than ${n("maxLength")}`);
  }
  if (typeof value === "number") {
    if (n("minimum") !== null && value < n("minimum")!) errs.push(`${at}: below ${n("minimum")}`);
    if (n("maximum") !== null && value > n("maximum")!) errs.push(`${at}: above ${n("maximum")}`);
  }
  if (Array.isArray(value)) {
    if (n("minItems") !== null && value.length < n("minItems")!) errs.push(`${at}: fewer than ${n("minItems")} items`);
    if (n("maxItems") !== null && value.length > n("maxItems")!) errs.push(`${at}: more than ${n("maxItems")} items`);
    if (s.items) value.forEach((v, i) => errs.push(...validateEngine(v, s.items!, `${at}[${i}]`)));
  }
  if (value && typeof value === "object" && !Array.isArray(value) && s.properties) {
    const obj = value as Record<string, unknown>;
    for (const r of s.required ?? []) if (obj[r] === undefined) errs.push(`${at}.${r}: missing`);
    for (const [k, v] of Object.entries(obj)) {
      if (!s.properties[k]) {
        if (s.additionalProperties === false) errs.push(`${at}.${k}: not in the engine's schema`);
        continue;
      }
      if (v !== undefined) errs.push(...validateEngine(v, s.properties[k], `${at}.${k}`));
    }
  }
  return errs;
}

// ---------------------------------------------------------------- clean, then prove with the engine's own code

const limit = (k: string, path: string[], fallback: number) => {
  let s: JsonSchema | undefined = ENGINE_JUDGMENT_SCHEMA;
  for (const p of path) s = p === "[]" ? s?.items : s?.properties?.[p];
  const v = s?.[k];
  return typeof v === "number" ? v : fallback;
};
const clip = (v: unknown, path: string[], fallback = 400) => String(v ?? "").trim().slice(0, limit("maxLength", path, fallback));

// Saathi's raw answer → a reading the engine accepts: quotes kept only where the engine's quoteFound finds them in
// one paragraph; a secondary genre without 2 proven quotes of its own is left out (the engine never takes a genre
// unproven); every length and count from the engine's schema. Then the engine's own fromSaathi() runs on it, and
// any flag that would stop the order at the engine is returned, so the website can see it first ("both": the
// website checks first and the engine proves it again).
// The order as the engine's gate sees it (engine/order/intake.schema.json): the writer's genre card (genre-cards.ts)
// is the intake's genres.primary, so the engine asks "primary-differs" when the reading disagrees; "not sure" or no
// card leaves the reading to decide; "all moods" tells the engine the turns are wanted (mixed_ok). The audience goes
// only when the writer chose children.
export type IntakeInfo = { orderId: string; lang: string; writerAudience?: unknown; genre?: unknown };
export type EngineGate = { ok: boolean; stop: boolean; questions: { id?: string; text?: string }[] };
export function intakeFor(i: IntakeInfo, paragraphs: string[]) {
  const card = CARD_BY_ID[String(i.genre ?? "")];
  return {
    schema_version: 1,
    order_id: i.orderId.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 64),
    language: ["gu", "hi", "en"].includes(i.lang) ? i.lang : "en",
    script: { paragraphs },
    genres: card?.engine ? { primary: card.engine } : { not_sure: true },
    ...(card?.mixed ? { mixed_ok: true } : {}),
    ...(i.writerAudience === "children" ? { audience: { value: "children" } } : {}),
  };
}

export function proveReading(
  raw: SaathiJudgment,
  story: string,
  intake?: IntakeInfo,
): { judgment: SaathiJudgment | null; flags: EngineFlag[]; gate: EngineGate | null; errors: string[] } {
  const paragraphs = storyParagraphs(story);
  const found = (q: unknown) => quoteFound(String(q ?? ""), paragraphs).ok;
  const quotes = (list: EngineQuote[] | undefined, path: string[]) =>
    (list ?? [])
      .filter((q) => q && found(q.quote))
      .slice(0, limit("maxItems", path, 4))
      .map((q) => ({ quote: clip(q.quote, [...path, "[]", "quote"]), ...(q.why ? { why: clip(q.why, [...path, "[]", "why"], 200) } : {}) }));
  const genreOk = (g: unknown) => ENGINE_GENRE_IDS.includes(String(g));

  const secondary = (raw.secondary_genres ?? [])
    .filter((s) => s && genreOk(s.genre) && s.genre !== raw.primary_genre)
    .map((s) => ({
      genre: s.genre,
      ...(typeof s.confidence === "number" ? { confidence: Math.min(1, Math.max(0, s.confidence)) } : {}),
      quotes: quotes(s.quotes, ["secondary_genres", "[]", "quotes"]),
      counter_quotes: quotes(s.counter_quotes, ["secondary_genres", "[]", "counter_quotes"]),
    }))
    .filter((s) => s.quotes.length >= 2)
    .slice(0, limit("maxItems", ["secondary_genres"], 2));

  const judgment: SaathiJudgment = {
    primary_genre: raw.primary_genre,
    secondary_genres: secondary,
    tone: clip(raw.tone, ["tone"], 120),
    period_place: clip(raw.period_place, ["period_place"], 160),
    suitable_for: raw.suitable_for,
    confidence: Math.min(1, Math.max(0, Number(raw.confidence) || 0)),
    supporting_quotes: quotes(raw.supporting_quotes, ["supporting_quotes"]),
    counter_quotes: quotes(raw.counter_quotes, ["counter_quotes"]),
    tonal_pivots: (raw.tonal_pivots ?? [])
      .filter((p) => p && found(p.quote) && genreOk(p.from) && genreOk(p.to))
      .slice(0, limit("maxItems", ["tonal_pivots"], 8))
      .map((p) => ({ quote: clip(p.quote, ["tonal_pivots", "[]", "quote"]), from: p.from, to: p.to })),
    must_land_moments: (raw.must_land_moments ?? [])
      .filter((m) => m && found(m.quote))
      .slice(0, limit("maxItems", ["must_land_moments"], 10))
      .map((m) => ({ quote: clip(m.quote, ["must_land_moments", "[]", "quote"]), kind: m.kind })),
    for_you_decide: (raw.for_you_decide ?? [])
      .filter((d) => d?.choice && d?.proposal)
      .slice(0, limit("maxItems", ["for_you_decide"], 10))
      .map((d) => ({
        choice: clip(d.choice, ["for_you_decide", "[]", "choice"], 80),
        proposal: clip(d.proposal, ["for_you_decide", "[]", "proposal"], 200),
        ...(d.why ? { why: clip(d.why, ["for_you_decide", "[]", "why"], 200) } : {}),
      })),
  };
  if (!judgment.period_place) delete judgment.period_place;

  const errors = validateEngine(judgment);
  if (!genreOk(judgment.primary_genre) || !ENGINE_AUDIENCE_IDS.includes(judgment.suitable_for) || errors.length) {
    return { judgment: null, flags: [], gate: null, errors: errors.length ? errors : ["primary genre or audience is not an engine word"] };
  }
  // The engine's own checkSaathi (home PC, 1 Dec 2026: "run the copied checkSaathi before saving"): its conversion,
  // its gate, and the questions the engine would ask. Without an intake (older callers), fromSaathi alone.
  if (!intake) {
    const converted = fromSaathi(judgment, paragraphs) as { flags: EngineFlag[] };
    return { judgment, flags: converted.flags ?? [], gate: null, errors: [] };
  }
  // With the engine's labels, its questions name genres and audiences in the writer's language (engine 361e3c8).
  const checked = (checkSaathi as (i: unknown, j: unknown, p: string[], o: unknown) => unknown)(intakeFor(intake, paragraphs), judgment, paragraphs, { labels }) as {
    flags?: EngineFlag[];
    ok?: boolean;
    stop?: boolean;
    gate?: { questions?: { id?: string; text?: string }[] };
  };
  return {
    judgment,
    flags: checked.flags ?? [],
    gate: { ok: !!checked.ok, stop: !!checked.stop, questions: checked.gate?.questions ?? [] },
    errors: [],
  };
}

// ---------------------------------------------------------------- the engine's own questions, asked on the website

// The engine's gate stops a story until the writer answers its questions (a story that turns from light to heavy,
// an audience that differs from what the story suits, a genre it is unsure of). The website asks them after
// Saathi's own questions, one at a time, in the engine's own words (its text, in the writer's language), and sends
// the answers back in the engine's intake shape. Options are the plain answers those fields can take; genre names
// come from the engine's labels.json.
type Lang3 = "en" | "gu" | "hi";
type GateQ = { id?: string; text?: string; values?: Record<string, unknown> };
export const ENGINE_Q = "engine-";
const L = (lang: string): Lang3 => (["gu", "hi", "en"].includes(lang) ? (lang as Lang3) : "en");
const genreName = (g: unknown, lang: Lang3) => (labels as { genres: Record<string, Record<Lang3, string[]>> }).genres[String(g)]?.[lang]?.[0] ?? String(g);
const audienceName = (a: unknown, lang: Lang3) => (labels as { audiences: Record<string, Record<Lang3, string>> }).audiences[String(a)]?.[lang] ?? String(a);
const WHY: Record<Lang3, string> = {
  en: "Our studio engine asks this so the sound and the pictures follow your story the right way.",
  gu: "અમારું સ્ટુડિયો એન્જિન આ પૂછે છે, જેથી સાઉન્ડ અને ચિત્રો તમારી વાર્તાને બરાબર અનુસરે.",
  hi: "हमारा स्टूडियो इंजन यह पूछता है, ताकि साउंड और चित्र आपकी कहानी का सही ढंग से साथ दें।",
};
const OPT: Record<string, (v: Record<string, unknown>, lang: Lang3) => string[]> = {
  mixed: (v, l) =>
    ({
      en: [`Yes: from there, tell it as ${genreName(v.turn, l)}`, "No: keep one style throughout"],
      gu: [`હા: ત્યાંથી ${genreName(v.turn, l)} પ્રમાણે`, "ના: આખી વાર્તા એક જ શૈલીમાં"],
      hi: [`हाँ: वहाँ से ${genreName(v.turn, l)} के अनुसार`, "नहीं: पूरी कहानी एक ही शैली में"],
    })[l],
  "audience-differs": (v, l) =>
    ({
      en: [`Keep ${audienceName(v.theirs, l)}, and soften those parts`, `Change it to ${audienceName(v.ours, l)}`],
      gu: [`${audienceName(v.theirs, l)} રાખો, એ ભાગ હળવા કરીને`, `${audienceName(v.ours, l)} કરો`],
      hi: [`${audienceName(v.theirs, l)} रखें, उन भागों को हल्का करके`, `${audienceName(v.ours, l)} कर दें`],
    })[l],
  "primary-differs": (v, l) =>
    ({
      en: [`Keep ${genreName(v.theirs, l)}, as I chose`, `Tell it as ${genreName(v.ours, l)}`],
      gu: [`મેં પસંદ કર્યું તેમ ${genreName(v.theirs, l)} રાખો`, `${genreName(v.ours, l)} પ્રમાણે રજૂ કરો`],
      hi: [`मेरे चुने अनुसार ${genreName(v.theirs, l)} रखें`, `${genreName(v.ours, l)} के अनुसार प्रस्तुत करें`],
    })[l],
  "low-confidence": (v, l) => [v.ours, ...((v.alts as string[] | undefined) ?? [])].map((g) => genreName(g, l)),
};

// The next engine question not yet asked (a guardrail's "stop" has no answer here: it stops the plan instead).
export function nextEngineQuestion(gate: EngineGate | null | undefined, askedIds: string[], lang: string, otherGenres: string[] = []) {
  const l = L(lang);
  for (const q of (gate?.questions ?? []) as GateQ[]) {
    if (!q.id || !OPT[q.id] || askedIds.includes(`${ENGINE_Q}${q.id}`)) continue;
    const values = q.id === "low-confidence" ? { ...(q.values ?? {}), alts: otherGenres.filter((g) => g !== q.values?.ours).slice(0, 2) } : (q.values ?? {});
    return { id: `${ENGINE_Q}${q.id}`, topic: "engine", question: String(q.text ?? ""), options: OPT[q.id](values, l), why: WHY[l], values };
  }
  return null;
}

// The order in the engine's intake shape (engine/order/intake.schema.json), with the writer's answers to the
// engine's questions; checked against that schema before it goes into the order pack.
export function engineIntake(i: IntakeInfo, story: string, answered: { id: string; answer: string; options: string[]; values?: Record<string, unknown> }[]) {
  const base = intakeFor(i, storyParagraphs(story)) as Record<string, unknown>;
  for (const a of answered) {
    const pick = a.options.indexOf(a.answer); // 0 = the first option; "you decide" or own words = no change
    // The engine's intake fields for these answers (engine 361e3c8): the turn wanted (mixed_ok) or one style
    // (single_style: the engine scores one style and keeps the turns, unscored, for the reviewer); the writer's
    // audience kept with softening (audience.confirmed) or changed to the story's own.
    if (a.id === `${ENGINE_Q}mixed` && pick === 0) base.mixed_ok = true;
    if (a.id === `${ENGINE_Q}mixed` && pick === 1) base.single_style = true;
    if (a.id === `${ENGINE_Q}audience-differs` && pick === 0) base.audience = { value: String(a.values?.theirs), confirmed: true };
    if (a.id === `${ENGINE_Q}audience-differs` && pick === 1) base.audience = { value: String(a.values?.ours) };
    // The writer's genre card kept (the engine's playbook follows it), or the reading's genre taken instead.
    if (a.id === `${ENGINE_Q}primary-differs` && pick === 1 && a.values?.ours) base.genres = { primary: String(a.values.ours) };
    if (a.id === `${ENGINE_Q}low-confidence` && pick >= 0) {
      const g = pick === 0 ? a.values?.ours : ((a.values?.alts as string[] | undefined) ?? [])[pick - 1];
      if (g) base.genres = { primary: g };
    }
  }
  return { intake: base, errors: validateEngine(base, intakeSchema as unknown as JsonSchema, "intake") };
}

// The writer's answers to the engine's questions, from the draft's rounds.
export function engineAnswers(rounds: { questions: { id: string; options: string[]; values?: Record<string, unknown> }[]; answers: Record<string, string> }[]) {
  return rounds.flatMap((rd) =>
    rd.questions.filter((q) => q.id.startsWith(ENGINE_Q)).map((q) => ({ id: q.id, answer: rd.answers[q.id] ?? "", options: q.options, values: q.values })),
  );
}

// ---------------------------------------------------------------- the engine's direction for this story (rows 3–5)

// From the engine's docs/sound-guide.md (row 8, home PC's note of 1 Dec 2026, engine 361e3c8): passed to the plan
// writer as notes, word for word in meaning, until the engine exports them as data and card 2 shows them.
const SOUND_GUIDE_NOTES = [
  "Sound guide: a fight that turns against the heroes gets tension music, not battle music, until the turn.",
  "Sound guide: a constant second ambience layer runs under the whole piece at about −45 dB, always breathing, never flat.",
];

type Playbook = {
  narration: { pace: number; gapScale: number; punchPause: number; characterVocalSounds: boolean; dialogueTools: boolean; conceptPause: number };
  picture: { holdTarget: number; holdMax: number; sceneTransition: string; flashCuts: boolean; shake: boolean; visuals: string };
  sound: { musicCoverage: number; musicUnderDb: number; duckBeforePunch: boolean; vocalCeilingDb: number; drones: boolean; vacuum: boolean; foley: string; musicWeight: string; sfx: string };
};
type Section = { from_para: number; to_para: number | null; genre: string; holdMax: number; transition: null | { from: string; to: string; musicOutBefore: number; silence: number; musicIn: number; paceRampLines: number; vocalSoundsOffAfter: number; picture: string; note?: string } };
type Moment = { at: { para: number; quote: string }; kind: string; section: string; pauseBefore: number; hush?: number; hold: { seconds: number; mood: string }; theme?: boolean; themeFadeSec?: number; musicOutBefore?: boolean; status: string };

// The writer's intended audience in the engine's words: a children's choice is children; otherwise the reading's own.
// After the engine's audience question, the writer's answer decides (the second option: the story's own audience).
export const guardAudience = (writerAudience: unknown, j: SaathiJudgment, answered: { id: string; answer: string; options: string[] }[] = []) => {
  const q = answered.find((a) => a.id === `${ENGINE_Q}audience-differs`);
  if (q && q.options.indexOf(q.answer) === 1) return j.suitable_for;
  return writerAudience === "children" ? "children" : j.suitable_for;
};

// What the engine will do with this story, worked out by the engine's own code (resolveSections, GUARDRAILS,
// TRANSITIONS, MUST_LAND via moodmapFromSaathi), written as plain lines for the plan writer, plus any guardrail that
// stops the order (for example, horror for a children's audience). Nothing here is the website's own rule.
// With the writer's intake (engineIntake), the engine's checkSaathi applies their answers itself (e.g. single_style:
// one style scored, the turns kept unscored for the reviewer).
export function engineDirection(j: SaathiJudgment, story: string, audience: string, intake?: Record<string, unknown>): { lines: string[]; stops: string[] } {
  const paragraphs = storyParagraphs(story);
  const checked = (
    intake
      ? (checkSaathi as (i: unknown, j: unknown, p: string[], o: unknown) => unknown)(intake, j, paragraphs, { labels })
      : fromSaathi(j, paragraphs)
  ) as { genre: { primary: { genre: string }; secondary?: { genre: string }[] } | null };
  if (!checked.genre) return { lines: [], stops: [] };
  const genres = [checked.genre.primary.genre, ...(checked.genre.secondary ?? []).map((s) => s.genre)];
  const stops = (GUARDRAILS as { id: string; stop?: string; when: (o: unknown) => boolean }[])
    .filter((g) => g.stop && g.when({ genres, audience, asked: [] }))
    .map((g) => g.stop!);
  const notes = (GUARDRAILS as { note?: string; when: (o: unknown) => boolean }[])
    .filter((g) => g.note && g.when({ genres, audience, asked: [] }))
    .map((g) => g.note!);

  // the playbook per section, after the guardrails (resolveSections runs inside moodmapFromSaathi)
  const map = (moodmapFromSaathi as (c: unknown, o: Record<string, unknown>) => unknown)(checked, { audience, lang: "en" }) as { director: { sections: Section[]; mustLand: Moment[] } };
  const lines: string[] = [];
  for (const s of map.director.sections) {
    const pb = playbookOf(checked.genre, s.genre, audience);
    const where = `¶${s.from_para}${s.to_para ? `–${s.to_para}` : " to the end"}`;
    if (s.transition) {
      const t = s.transition;
      lines.push(
        `Turn at ¶${s.from_para}, ${t.from} → ${t.to}${t.note ? ` (“${t.note}”)` : ""}: music out ${t.musicOutBefore} s before, ${t.silence} s of silence, new music in over ${t.musicIn} s; pictures ${t.picture}${t.vocalSoundsOffAfter ? `; no comic sounds for ${t.vocalSoundsOffAfter} s` : ""}.`,
      );
    }
    if (pb) {
      lines.push(
        `${where}, ${s.genre}: narration pace ×${pb.narration.pace}, pauses ×${pb.narration.gapScale}${pb.narration.punchPause ? `, ${pb.narration.punchPause} s pause before a punchline` : ""}${pb.narration.characterVocalSounds ? ", human sounds as punchlines" : ", no comic human sounds"}; a picture about every ${pb.picture.holdTarget} s (never over ${pb.picture.holdMax} s), ${pb.picture.sceneTransition} between pictures${pb.picture.shake ? ", camera shakes on cues" : ""}; music under ${Math.round(pb.sound.musicCoverage * 100)}% of the time${pb.sound.duckBeforePunch ? ", out before each punchline" : ""}${pb.sound.drones ? ", low tension beds" : ""}${pb.sound.vacuum ? ", sudden silences" : ""}; sounds ${pb.sound.foley}; the voice always at least 10 dB over the background.`,
      );
    }
  }
  for (const m of map.director.mustLand) {
    lines.push(
      `Must land (${m.kind}) at «${m.at.quote.slice(0, 90)}»: ${m.pauseBefore ? `${m.pauseBefore} s pause before; ` : ""}${m.hush ? `${m.hush} s hush; ` : ""}then ${m.hold.seconds} s held in ${m.hold.mood}${m.theme ? `, the theme fading over ${m.themeFadeSec} s` : ""}${m.musicOutBefore ? "; music out before the line" : ""} (engine: ${m.status}).`,
    );
  }
  for (const n of notes) lines.push(`Guardrail: ${n}.`);
  // Row 8, changed twice on 1 Dec 2026 (engine docs/sound-guide.md); notes for the plan writer until card 2 shows them.
  lines.push(...SOUND_GUIDE_NOTES);
  return { lines, stops };
}

// The section's playbook after the guardrails, from the engine's resolveSections.
function playbookOf(genre: { primary: { genre: string } }, sectionGenre: string, audience: string): Playbook | null {
  const all = (resolve as (g: unknown, o: Record<string, unknown>) => unknown)(genre, { audience, asked: [] }) as { genre: string; playbook: Playbook }[];
  return all.find((s) => s.genre === sectionGenre)?.playbook ?? null;
}
