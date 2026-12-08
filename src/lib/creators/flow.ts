import "server-only";
import { adminClient } from "@/lib/supabase-admin";
import { isAdminEmail } from "@/lib/admin";
import type { Usage } from "./claude";
import type { Character, Draft, Episode } from "./files";
import { BY_ID, LEVEL_LIMITS, LEVEL_PRESETS, STYLE_LABELS, COLOUR_LABELS, narrationMinutes, type Answers, type Ctx, type Lang, t } from "./questions";
import { inputFrom, isDirected, mergePricing, quote, secondLanguageOf, storedPricing, type ClaudePrices, type PricingSettings, type Quote } from "./pricing";
import { usdInr } from "@/lib/fx";
import { onlyVocabulary } from "./vocabulary";
import { TERMS_VERSION } from "./terms";
import { CARD_BY_ID } from "./genre-cards";

// Server side of the question flow (docs/CREATORS_QUESTION_FLOW.md): settings, the
// per-draft Claude budget, the plain summaries Claude reads, the quote, the style tags
// and the order pack.

export type FlowSettings = {
  claude_cap_usd: number;
  voice_notes: boolean;
  max_plan_rounds: number;
  max_followup_rounds: number; // before 1 Dec 2026: rounds of up to 5 questions (unused now)
  max_saathi_questions: number; // Saathi asks one question at a time, at most this many (owner, 1 Dec 2026)
  // Below this, Saathi asks the writer about genre or tone, and the reviewer sees "low". The same
  // cut-off as the engine's MIN_CONFIDENCE in engine/genres.mjs (agreed 1 Dec 2026).
  saathi_min_confidence: number;
  examples: Record<string, string>;
  payments_enabled: boolean; // off until the before-launch list (brief §2) is done
  // Owner's decision, 25 Nov 2026: the reviewer checks the first 10 orders and every Premium
  // order; then 1 in 5 is audited. Review hours leave the price only after 10 clean orders and a month of audits.
  review: { first_orders_reviewed: number; premium_always: boolean; audit_every: number };
  // Delivery estimates in days, read by both the quote and the FAQ (owner's decision, 26 Nov
  // 2026): per service and level, plus days for each extra episode.
  delivery_days: {
    studio: Record<"basic" | "standard" | "premium", number>;
    directed: Record<"basic" | "standard" | "premium", number>;
    extra_episode: { studio: number; directed: number };
  };
  // "The FAQ only promises what is live" (26 Nov 2026): each feature's answer appears only when
  // its switch is on. voice_notes (above) is the voice-note switch.
  features: {
    level_examples: boolean; // the same short story at all three levels on our page
    voice_previews: boolean; // writers choose character voices from previews
    studio_saathi: boolean; // the assistant on the page
    deletion_certificates: boolean; // a certificate sent after deletion
    series_storage: boolean; // paid storage for continuing stories
    directed_approvals: boolean; // directors' mood plan, voiced excerpts, picture sheet (2 rounds each)
    gst: boolean; // GST charged and GST invoices (once the GSTIN is active)
  };
};
export const FLOW_DEFAULTS: FlowSettings = {
  claude_cap_usd: 2,
  voice_notes: false,
  max_plan_rounds: 3,
  max_followup_rounds: 2,
  max_saathi_questions: 5,
  saathi_min_confidence: 0.6,
  examples: {},
  payments_enabled: false,
  review: { first_orders_reviewed: 10, premium_always: true, audit_every: 5 },
  delivery_days: {
    studio: { basic: 5, standard: 10, premium: 21 },
    directed: { basic: 7, standard: 14, premium: 28 },
    extra_episode: { studio: 3, directed: 5 },
  },
  features: {
    level_examples: false,
    voice_previews: false,
    studio_saathi: false,
    deletion_certificates: false,
    series_storage: false,
    directed_approvals: false,
    gst: false,
  },
};

export const STORY_MAX = 120_000; // six episodes; longer stories go to Varta Vishva Directors by email
export const STORY_MIN = 200;
export const EPISODE_CHARS = 20_000;

async function setting(key: string) {
  const { data } = await adminClient().from("settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}

export async function flowSettings(): Promise<FlowSettings> {
  const v = ((await setting("creators.flow")) as Partial<FlowSettings> | null) ?? {};
  const d = (v.delivery_days ?? {}) as Partial<FlowSettings["delivery_days"]>;
  return {
    ...FLOW_DEFAULTS,
    ...v,
    review: { ...FLOW_DEFAULTS.review, ...(v.review ?? {}) },
    delivery_days: {
      studio: { ...FLOW_DEFAULTS.delivery_days.studio, ...(d.studio ?? {}) },
      directed: { ...FLOW_DEFAULTS.delivery_days.directed, ...(d.directed ?? {}) },
      extra_episode: { ...FLOW_DEFAULTS.delivery_days.extra_episode, ...(d.extra_episode ?? {}) },
    },
    features: { ...FLOW_DEFAULTS.features, ...(v.features ?? {}) },
  };
}
// The pricing settings with today's USD→INR rate (src/lib/fx.ts) filled in.
export async function pricingSettings(): Promise<PricingSettings> {
  const [stored, fx] = await Promise.all([setting("creators.pricing"), usdInr()]);
  return mergePricing(stored, fx);
}
// What admin edits: the stored settings only, without the day's rate.
export async function storedPricingSettings() {
  return storedPricing(await setting("creators.pricing"));
}
export async function claudePrices(): Promise<ClaudePrices | null> {
  return (await setting("creators.claude_prices")) as ClaudePrices | null;
}

// ---------------------------------------------------------------- Claude budget per draft

export type CostLog = { usd: number; calls: { step: string; model: string; input: number; output: number; usd: number; at: string }[] };

export function usd(u: Usage, prices: ClaudePrices | null) {
  const m = prices?.models?.[u.model];
  // Unknown price: count it at Opus input/output so the cap still bites.
  const input = m?.input ?? 5;
  const output = m?.output ?? 25;
  // Cache writes cost 1.25× input; reads at most 0.1× (0.05× on Opus 5.5: counted high, so the cap bites).
  return (u.input * input + (u.cacheWrite ?? 0) * input * 1.25 + (u.cacheRead ?? 0) * input * 0.1 + u.output * output) / 1_000_000;
}

// Collects the usage of one step's calls, then writes it to the row.
export function meterFor(step: string, prices: ClaudePrices | null) {
  const calls: CostLog["calls"] = [];
  return {
    meter: (u: Usage) => calls.push({ step, model: u.model, input: u.input, output: u.output, usd: usd(u, prices), at: new Date().toISOString() }),
    async save(requestId: string, previous: CostLog | null) {
      if (!calls.length) return previous ?? { usd: 0, calls: [] };
      const log: CostLog = {
        usd: (previous?.usd ?? 0) + calls.reduce((a, c) => a + c.usd, 0),
        calls: [...(previous?.calls ?? []), ...calls].slice(-100),
      };
      await adminClient().from("creator_requests").update({ claude_cost: log }).eq("id", requestId);
      return log;
    },
  };
}

export const overCap = (log: CostLog | null, s: FlowSettings) => (log?.usd ?? 0) >= s.claude_cap_usd;

// ---------------------------------------------------------------- what Claude reads

const lab = (id: string, v: string | string[] | undefined, lang: Lang = "en") => {
  const q = BY_ID[id];
  if (!q || v === undefined) return "";
  // "__decide": the writer asked Saathi to choose (Saathi's reading proposes it, with its reason, in for_you_decide).
  const one = (x: string) => (x === "__decide" ? "You decide (Saathi chooses from the story and says why)" : t(q.options?.find((o) => o.id === x)?.label, lang) || x);
  return Array.isArray(v) ? v.map(one).join(", ") : one(v);
};

// The writer's choices as plain English lines (choices only, never free text).
export function choicesText(a: Answers, ctx: Ctx) {
  const level = String(a.level ?? "standard");
  const preset = LEVEL_PRESETS[level] ?? {};
  const v = (k: string) => (a[k] ?? preset[k]) as string | string[] | undefined;
  const lines = [
    `Story language: ${ctx.storyLang ?? a.lang}; about ${Math.round(narrationMinutes(ctx.storyChars, ctx.storyLang))} minutes to narrate (${ctx.storyChars} characters)`,
    a.genre ? `Genre card: ${CARD_BY_ID[String(a.genre)]?.title.en ?? a.genre}${CARD_BY_ID[String(a.genre)]?.engine ? ` (engine genre: ${CARD_BY_ID[String(a.genre)]?.engine})` : " (Saathi decides from the reading)"}` : "",
    `Wants: ${lab("make", v("make"))}`,
    `Origin: ${lab("origin", v("origin"))}`,
    `For: ${lab("purpose", v("purpose")) || "not said"}`,
    a.monetise ? `Monetised on YouTube: ${lab("monetise", v("monetise"))}` : "",
    a.age_group ? `Children's age group: ${lab("age_group", v("age_group"))}` : "",
    `Audience: ${lab("audience", v("audience"))}${a.audience === "elders" ? " (larger captions, slower narration)" : ""}`,
    `Finish level: ${level}; service: ${isDirected(a) ? "Varta Vishva Directors" : "Studio-made"}`,
    `Visual: ${a.make === "audio" ? "audio only" : lab("visual", v("visual"))}${Number(v("shorts")) ? `; ${v("shorts")} Shorts` : ""}`,
    `Sound: ${lab("sound", v("sound"))}`,
    `Voices: ${lab("voices", v("voices"))}${(v("voice_addons") as string[] | undefined)?.length ? `; add-ons: ${lab("voice_addons", v("voice_addons"))}` : ""}`,
    `Delivery: ${lab("delivery", v("delivery"))}`,
    `Second language: ${secondLanguageOf(a, ctx.storyLang) ? lab("second_language", v("second_language")) : "none"}`,
    `Text: ${a.text_mode === "shape" ? `may be shortened; target ${a.target_minutes === "story" ? "as the story needs" : `${a.target_minutes} minutes`}` : "narrate exactly as written"}${
      a.length_check ? ` (length choice: ${a.length_check})` : ""
    }`,
    `Feel: ${lab("feel", v("feel")) || "you decide"}`,
    a.look_style ? `Look: ${t(STYLE_LABELS[String(a.look_style)], "en")}, ${t(COLOUR_LABELS[String(a.look_colour)], "en") || "colour: you decide"}` : isVideoA(a) ? "Look: you decide" : "",
    (a.music_wish as string[] | undefined)?.length ? `Music: ${lab("music_wish", v("music_wish"))}` : "",
    (a.sfx_wish as string[] | undefined)?.length ? `Sounds: ${lab("sfx_wish", v("sfx_wish"))}` : "",
    (a.avoid as string[] | undefined)?.length ? `Avoid: ${lab("avoid", v("avoid"))}` : "",
    `Level limits: up to ${LEVEL_LIMITS[level]?.characters ?? 3} character voices`,
  ];
  return lines.filter(Boolean).join("\n");
}
const isVideoA = (a: Answers) => a.make !== "audio" && a.visual !== "audio_only";

// Free-text answers (already cleaned by the firewall), labelled by question.
export function notesText(d: Draft) {
  return Object.entries(d.text)
    .filter(([, v]) => v.trim())
    .map(([k, v]) => `${t(BY_ID[k]?.label, "en") || k}: ${v}`)
    .join("\n");
}

export function charactersText(cs: Character[]) {
  return cs
    .map(
      (c) =>
        `${c.name} (${c.role}${c.age ? `, ${c.age}` : ""})${c.look ? `: ${c.look}` : ""}${c.voice ? `; voice: ${c.voice}` : ""}${
          c.real_person === "alive_no_permission" ? "; REAL LIVING PERSON WITHOUT PERMISSION: narration only, never shown" : c.real_person !== "no" ? `; real person (${c.real_person})` : ""
        }${c.sacred === "symbols_only" ? "; show only symbols (feet, hands, light, objects), never the face" : c.sacred === "show_face" ? "; may be shown" : ""}`,
    )
    .join("\n");
}

export function followupsText(d: Draft) {
  return d.followups
    .flatMap((r) => r.questions.map((q) => `Q: ${q.question}\nA: ${r.answers[q.id] === "__decide" ? "You decide" : r.answers[q.id] || "(skipped)"}`))
    .join("\n\n");
}

// Saathi's reading of the story, for the plan (owner, 1 Dec 2026). Quotes were checked against the story.
export function judgmentText(d: Draft) {
  const j = d.judgment;
  if (!j) return "";
  const r = readingWords(j);
  return [
    `Genre: ${j.primary_genre}${r.secondary.length ? ` (also ${r.secondary.join(", ")})` : ""} · tone: ${r.tone} · when and where: ${j.period_place ?? ""} · suitable for: ${r.audience} · confidence ${j.confidence.toFixed(2)}`,
    ...j.supporting_quotes.map((q) => `Proof: “${q.quote}” — ${q.why ?? ""}`),
    ...j.counter_quotes.map((q) => `Against: “${q.quote}” — ${q.why ?? ""}`),
    ...j.tonal_pivots.map((p) => `Turns from ${p.from} to ${p.to} at: “${p.quote}”`),
    ...j.must_land_moments.map((m) => `Must land (${m.kind}): “${m.quote}”`),
    ...j.for_you_decide.map((x) => `Writer left “${x.choice}” to us: ${x.proposal}. Why: ${x.why ?? ""}`),
  ].join("\n");
}

// The reading's words for people, from the engine's shape and from readings saved earlier on 1 Dec 2026
// (audience field, tone list, secondary genres as plain names).
export function readingWords(j: NonNullable<Draft["judgment"]>) {
  const old = j as unknown as { audience?: string; tone?: string | string[]; secondary_genres?: (string | { genre: string })[] };
  return {
    secondary: (old.secondary_genres ?? []).map((s) => (typeof s === "string" ? s : s.genre)),
    tone: [old.tone ?? ""].flat().join(", "),
    audience: j.suitable_for ?? old.audience ?? "adults",
  };
}

// ---------------------------------------------------------------- quote

export function characterVoices(a: Answers, d: Draft) {
  const level = String(a.level ?? "standard");
  const voices = a.voices ?? LEVEL_PRESETS[level]?.voices;
  if (voices !== "characters") return 0;
  const limit = Math.max(LEVEL_LIMITS[level]?.characters ?? 3, 1);
  const n = d.characters.filter((c) => c.real_person !== "alive_no_permission").length || 2;
  return Math.min(n, limit);
}

export function episodeChars(chars: number, eps: Episode[]) {
  if (eps.length < 2) return [chars];
  const starts = [...eps.map((e) => e.start)].sort((x, y) => x - y);
  return starts.map((s, i) => (starts[i + 1] ?? chars) - s);
}

// A launch-priced story holds its place from plan approval until it is delivered or stopped.
const LAUNCH_HELD = ["sample_due", "submitted", "ordered"];
const usedLaunch = (q: unknown) => !!(q as Quote | null)?.episodes?.some((e) => e.launch);

// Why this writer can't have the launch price now: one launch story at a time per writer, and
// the month's launch places (India time). The request itself never counts against itself.
export async function launchBlock(s: PricingSettings, holder?: { userId: string; requestId: string }) {
  if (!holder) return null;
  const db = adminClient();
  // The admin's own orders are tests (owner, 1 Dec 2026): they never hold a launch place, and are never blocked.
  const { data: mine } = await db.from("creator_requests").select("id, quote, email").eq("user_id", holder.userId).in("state", LAUNCH_HELD).neq("id", holder.requestId);
  if ((mine ?? []).some((r) => isAdminEmail(r.email))) return null;
  if ((mine ?? []).filter((r) => usedLaunch(r.quote)).length >= Math.max(1, s.launch.per_writer ?? 1)) return "one_at_a_time" as const;
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600_000).toISOString();
  const { data: month } = await db.from("creator_requests").select("id, quote, email").gte("plan_approved_at", monthStart).neq("id", holder.requestId);
  if ((month ?? []).filter((r) => usedLaunch(r.quote) && !isAdminEmail(r.email)).length >= (s.launch.monthly_cap ?? 20)) return "month_full" as const;
  return null;
}

export async function makeQuote(a: Answers, d: Draft, chars: number, storyLang: string | null, holder?: { userId: string; requestId: string }): Promise<Quote> {
  const [s, cp] = await Promise.all([pricingSettings(), claudePrices()]);
  // Writer chose "shorten" in the length check: price the target length, not the full text.
  let priced = chars;
  if (a.text_mode === "shape" && a.length_check === "shorten" && Number(a.target_minutes)) {
    priced = Math.min(chars, Math.round(Number(a.target_minutes) * (s.chars_per_minute[storyLang ?? "gu"] ?? 700)));
  }
  const input = { ...inputFrom(a, priced, storyLang, characterVoices(a, d)), launchBlocked: await launchBlock(s, holder) };
  return quote(input, priced === chars ? episodeChars(chars, d.episodes) : [priced], s, cp);
}

// Capacity for Varta Vishva Directors: see directedStart() in team.ts.

// ---------------------------------------------------------------- style tags

// Every choice that has a vocabulary meaning becomes a tag. Free text goes through
// styleTags() (Claude) separately; both are checked by onlyVocabulary().
export function choiceTags(a: Answers, d: Draft): string[] {
  const list: string[] = [];
  for (const m of (a.feel as string[] | undefined) ?? []) if (m !== "__decide") list.push(`mood:${m}`); // Saathi's choice comes from its reading
  if (a.look_style) list.push(`style:${a.look_style}`);
  if (a.look_colour) list.push(`colour:${a.look_colour}`);
  for (const x of [...((a.music_wish as string[] | undefined) ?? []), ...((a.sfx_wish as string[] | undefined) ?? []), ...((a.avoid as string[] | undefined) ?? [])]) if (x !== "__decide") list.push(x); // Saathi's choice comes from its reading, not a tag
  if (a.sound === "narration") list.push("music:none");
  if (a.audience === "elders") list.push("pace:slow");
  if (a.audience === "children" || a.age_group === "under8") list.push("avoid:no-scary-sounds", "avoid:no-violence-shown");
  if (d.characters.some((c) => c.sacred === "symbols_only")) list.push("avoid:no-deity-face");
  return onlyVocabulary(list);
}

// ---------------------------------------------------------------- order pack (§12)

export type PackRow = {
  id: string;
  language: string;
  answers: Answers;
  style_tags: string[];
  quote: Quote | null;
  plan_version: number;
};

// Tags and ids only for anything a generator will see; free text (look, ending card,
// follow-up answers) is carried as quoted data for the Claude shot-list step only.
export function orderPack(r: PackRow, d: Draft, consents: { terms_version: string; data_consent_version: string; own_voice: boolean }) {
  const a = r.answers;
  const level = String(a.level ?? "standard");
  const preset = LEVEL_PRESETS[level] ?? {};
  const v = (k: string) => String(a[k] ?? preset[k] ?? "");
  const tags = r.style_tags;
  const pick = (group: string) => tags.filter((x) => x.startsWith(`${group}:`)).map((x) => x.slice(group.length + 1));
  const children = a.age_group ? String(a.age_group) : null;
  return {
    order_id: r.id,
    engine_version: "engine-v1.0",
    made_at: new Date().toISOString(),
    language: r.language,
    second_language: secondLanguageOf(a, r.language),
    story_r2_key: `creators/${r.id}/story.txt`,
    origin: { type: v("origin"), credits_block: d.text.credit_name || "" },
    purpose: (a.purpose as string[] | undefined) ?? [],
    monetise: a.monetise === "yes",
    broadcast_use: a.big_screen === "yes",
    audience: { group: v("audience") || "adults", elders_mode: a.audience === "elders", children_age: children },
    level,
    service: isDirected(a) ? "directed" : "self_serve",
    format: { visual: a.make === "audio" ? "audio_only" : v("visual"), shorts: Number(v("shorts")) || 0 },
    sound: v("sound"),
    voices: {
      mode: v("voices") === "characters" ? "narrator_plus_characters" : "narrator",
      narrator_voice_id: null,
      exclusive_voice: ((a.voice_addons as string[] | undefined) ?? []).includes("exclusive_voice"),
      own_voice: ((a.voice_addons as string[] | undefined) ?? []).includes("own_voice"),
      characters: d.characters.map((c) => ({
        name: c.name,
        role: c.role,
        age: c.age,
        look: c.look,
        voice_type: c.voice,
        voice_id: null,
        likeness: c.real_person === "alive_no_permission" ? "narration_only" : c.sacred === "symbols_only" ? "symbols_only" : "allowed",
      })),
    },
    delivery_style: v("delivery"),
    text: {
      mode: a.text_mode === "shape" ? "shape" : "exact",
      target_minutes: a.text_mode === "shape" && Number(a.target_minutes) ? Number(a.target_minutes) : null,
      length_choice: a.length_check ?? null,
      episodes: d.episodes,
    },
    mood_tags: pick("mood"),
    look: { style: a.look_style ?? null, colour: a.look_colour ?? null, setting_quoted: d.text.setting || d.setting_suggested || "" },
    music_tags: pick("music"),
    sfx_tags: pick("sound"),
    voice_tags: pick("voice"),
    pace_tags: pick("pace"),
    avoid: pick("avoid"),
    symbols_only_for: d.characters.filter((c) => c.sacred === "symbols_only").map((c) => c.name),
    ending_card_quoted: [d.text.dedication, d.text.ending].filter(Boolean).join(" · "),
    reference_images: d.pictures,
    pronunciation: d.pronunciation.map((p) => ({ ...p, audio_r2_key: null })),
    followup_answers_quoted: d.followups.flatMap((rd) => rd.questions.map((q) => ({ q: q.question, a: rd.answers[q.id] ?? "" }))),
    // Saathi's reading (1 Dec 2026): genre, tone, audience, turns and must-land moments, each with
    // an exact quote checked against the story; the engine's production cards start from this.
    saathi_judgment: d.judgment ?? null,
    approved_plan_r2_key: r.plan_version ? `creators/${r.id}/plan-${r.plan_version}.md` : null,
    approved_script_r2_key: null,
    budget: {
      quote_inr: r.quote?.total ?? 0,
      tool_cap_inr: Math.round((r.quote?.episodes ?? []).reduce((s, e) => s + e.breakdown.inr.tool_cost, 0) * 1.2),
      claude_cap_usd: Math.round((r.quote?.episodes ?? []).reduce((s, e) => s + e.breakdown.claude_usd, 0) * 1.2 * 100) / 100,
    },
    variation_seed: Math.floor(Math.random() * 1_000_000),
    flagged_by_firewall: d.flagged,
    consents: { terms_version: consents.terms_version || TERMS_VERSION, data_consent_version: consents.data_consent_version || TERMS_VERSION, own_voice_consent: consents.own_voice },
  };
}
