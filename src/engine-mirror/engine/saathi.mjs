// The website's Saathi reading, taken in by the engine (Jaydeep, 1 Dec 2026: "build 1 and 2"; handoff from the office
// PC, 1 Dec 2026). The website (jambuch.in, branch saathi-reads) reads the story, talks with the writer and sends its
// reading in the order pack as `saathi_judgment`. The engine treats it as DATA: it converts it to its own Read & Judge
// shape (engine/order/genre.schema.json) and proves it again with its own gate (engine/genres.mjs), never trusting the
// website's checks. Then the reading feeds the mood map (card 2, docs/decision-board.md §4).
//
//   fromSaathi(judgment, paragraphs, { order_id })   → { genre, pivots[], mustLand[], decide[], flags[] }
//   checkSaathi(intake, judgment, paragraphs)          → { ...fromSaathi, gate }   (the engine's gate on the converted reading)
//   moodmapFromSaathi(checked, { audience, lang })     → card 2's part from the reading: { questions[], director: { sections,
//                                                        pivots, mustLand } }
//
// Words both sides use (Jaydeep, 1 Dec 2026): audience is children | family | adults; genres are the engine's genre map
// (GENRES), with the common spellings below accepted; a word with no match stops the order (a flag), never a guess.
// Every number in MUST_LAND is a STARTING point ("to discuss"), from the Ramayana practice it cites.

import { GENRES, AUDIENCES, TONES, quoteFound, gate, resolveSections } from "./genres.mjs";

// ── words ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const key = (s) => String(s ?? "").toLowerCase().normalize("NFC").replace(/[_\s]+/g, "-").replace(/[^a-z-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
const GENRE_WORDS = {
  "sci-fi": "scifi", "science-fiction": "scifi", "magic-realism": "magical-realism", "slice-of-life": "slice-of-life",
  "biography": "biographical", "historical-fiction": "historical", "history": "historical", "folk-tale": "folklore",
  "folktale": "folklore", "myth": "folklore", "mythology": "folklore", "mythological": "folklore", "epic": "folklore",
  "devotion": "devotional", "bhakti": "devotional", "humour": "comedy", "humor": "comedy", "comic": "comedy",
  "suspense": "thriller", "grief": "tragedy", "sorrow": "tragedy", "tragic": "tragedy", "romantic": "romance",
  "childrens": "children", "kids": "children", "education": "educational", "inspiring": "inspirational",
  "dystopia": "dystopian", "satirical": "satire", "dramatic": "drama", "poem": "poetry", "verse": "poetry",
};
export function genreWord(s) {
  const k = key(s);
  if (GENRES[k]) return k;
  return GENRE_WORDS[k] ?? null;
}
const TONE_WORDS = {
  "gentle-smile": ["gentle", "light", "wry", "smile", "playful"], "laugh-out-loud": ["laugh", "hilarious", "slapstick", "funny"],
  warm: ["warm", "affectionate", "cosy", "cozy"], sober: ["sober", "serious", "grave", "solemn"],
  gripping: ["gripping", "tense", "taut", "thrilling"], eerie: ["eerie", "uncanny", "creepy", "haunting"],
  tender: ["tender", "gentle-sad", "poignant", "moving", "loving"], uplifting: ["uplifting", "hopeful", "inspiring", "triumphant"],
};
export function toneWords(s) {
  const words = key(s).split("-").filter(Boolean);
  const out = TONES.filter((t) => words.includes(t) || key(s).includes(t) || TONE_WORDS[t].some((w) => key(s).includes(w)));
  return out.slice(0, 3);
}
// The website's moment kinds → the engine's. devotional_climax keeps a note so the mood map scores it as devotion.
const KIND = { punchline: "punchline", reveal: "reveal", death: "death", twist: "twist", climax: "climax", devotional_climax: "climax", other: "other" };

// ── 1. convert ────────────────────────────────────────────────────────────────────────────────────────────────────────
// A quote is found by text search (the website sends no paragraph numbers); the paragraph is 1-based as in genre.json.
const locate = (quote, paragraphs) => {
  const f = quoteFound(quote ?? "", paragraphs);
  return f.ok ? { para: f.para + 1 } : { why: f.why };
};
const evidence = (list, paragraphs, flags, what) => (list ?? []).flatMap((q) => {
  const at = locate(q.quote, paragraphs);
  if (!at.para) { flags.push({ id: "quote-not-in-script", what, quote: String(q.quote ?? "").slice(0, 60), why: at.why, needs: "website" }); return []; }
  return [{ quote: q.quote, para: at.para, ...(q.why ? { shows: String(q.why).slice(0, 200) } : {}) }];
});

export function fromSaathi(j, paragraphs, { order_id = "unknown" } = {}) {
  const flags = [];
  if (!j || typeof j !== "object") return { genre: null, pivots: [], mustLand: [], decide: [], flags: [{ id: "no-saathi-judgment", needs: "agent", note: "an older order: the engine's own reader judges it" }] };
  const word = (s, what) => {
    const g = genreWord(s);
    if (!g) flags.push({ id: "genre-word-unknown", what, word: String(s ?? ""), needs: "website", note: "not in the shared genre list" });
    return g;
  };
  // primary: the website's overall quotes prove the primary genre
  const primary = word(j.primary_genre, "primary_genre");
  // secondary: a plain name has no quotes of its own, and the engine never takes a genre unproven (genre.schema: 2–4
  // quotes each). The website may send { genre, quotes: [{quote, why}], counter_quotes? } to prove one.
  const secondary = (j.secondary_genres ?? []).flatMap((s) => {
    const name = typeof s === "string" ? s : s?.genre;
    const g = word(name, "secondary_genres");
    if (!g) return [];
    const ev = typeof s === "object" ? evidence(s.quotes, paragraphs, flags, `secondary ${g}`) : [];
    if (ev.length < 2) flags.push({ id: "secondary-needs-quotes", genre: g, needs: "website", note: "a secondary genre needs 2–4 exact quotes of its own" });
    return [{ genre: g, confidence: Number(s?.confidence ?? j.confidence ?? 0), evidence: ev.slice(0, 4),
      against: typeof s === "object" ? evidence(s.counter_quotes, paragraphs, flags, `secondary ${g} against`).slice(0, 3) : [] }];
  });
  const audience = AUDIENCES.includes(j.suitable_for) ? j.suitable_for : null;
  if (!audience) flags.push({ id: "audience-word-unknown", word: String(j.suitable_for ?? ""), needs: "website", note: `audience is ${AUDIENCES.join(" | ")}` });
  const tone = toneWords(j.tone);
  if (j.tone && !tone.length) flags.push({ id: "tone-not-mapped", word: String(j.tone), needs: "none", note: "kept as words for the reviewer only" });

  // pivots → sections: the story opens in the first pivot's "from" genre (else the primary); each pivot starts a
  // section at the paragraph its quote is in. The exact quote is kept, so the turn lands at the line, not the paragraph.
  const pivots = [];
  for (const p of j.tonal_pivots ?? []) {
    const at = locate(p.quote, paragraphs);
    const from = word(p.from, "tonal_pivots.from"), to = word(p.to, "tonal_pivots.to");
    if (!at.para) { flags.push({ id: "quote-not-in-script", what: "tonal pivot", quote: String(p.quote ?? "").slice(0, 60), why: at.why, needs: "website" }); continue; }
    if (from && to) pivots.push({ para: at.para, quote: p.quote, from, to });
  }
  pivots.sort((a, b) => a.para - b.para);
  const sections = [{ from_para: 1, genre: pivots[0]?.from ?? primary }];
  for (const p of pivots) {
    const last = sections.at(-1);
    if (p.para === last.from_para) last.genre = p.to;            // a turn in the opening paragraph: the section is the new genre
    else if (p.to !== last.genre) sections.push({ from_para: p.para, genre: p.to, why: `turns at «${p.quote.slice(0, 80)}»`.slice(0, 200) });
  }

  const mustLand = (j.must_land_moments ?? []).flatMap((m) => {
    const at = locate(m.quote, paragraphs);
    if (!at.para) { flags.push({ id: "quote-not-in-script", what: "must-land moment", quote: String(m.quote ?? "").slice(0, 60), why: at.why, needs: "website" }); return []; }
    const kind = KIND[m.kind] ?? "other";
    return [{ kind, para: at.para, quote: m.quote, ...(m.kind === "devotional_climax" ? { devotional: true } : {}) }];
  });
  const decide = (j.for_you_decide ?? []).filter((d) => d?.choice && d?.proposal).map((d, i) => ({ id: `saathi-${i + 1}`, ...d }));

  const genre = primary ? {
    schema_version: 1, order_id,
    primary: { genre: primary, confidence: Number(j.confidence ?? 0),
      evidence: evidence(j.supporting_quotes, paragraphs, flags, "supporting").slice(0, 4),
      against: evidence(j.counter_quotes, paragraphs, flags, "counter").slice(0, 3) },
    secondary, tone, audience,
    era_place: { era: String(j.period_place ?? ""), place: "", evidence: [] },
    sections: sections.filter((s) => s.genre),
    must_land: mustLand.map(({ kind, para, quote }) => ({ kind, para, quote })),
    reasoning: "from the website's Saathi reading (saathi_judgment)",
  } : null;
  return { genre, pivots, mustLand, decide, flags };
}

// ── 1b. prove it with the engine's own gate ───────────────────────────────────────────────────────────────────────────
// The order stops on any flag that needs the website (an unknown word, a quote not in the story, an unproven genre),
// as well as on everything the gate stops for. The confidence the website sent is kept for the reviewer.
export const LOW_CONFIDENCE_NOTE = 0.78; // the website shows "low" under this (handoff, 1 Dec 2026); the gate asks under 0.6
// labels: engine/order/labels.json (the caller passes it; questions then name genres and audiences in the writer's
// language). intake.single_style: the writer chose one style, so the turns are not scored (the reading keeps them for
// the reviewer in `pivots`, marked unscored).
export function checkSaathi(intake, j, paragraphs, { labels } = {}) {
  const c = fromSaathi(j, paragraphs, { order_id: intake?.order_id });
  if (c.genre && intake?.single_style) {
    const one = intake.genres?.not_sure ? c.genre.primary.genre : intake.genres?.primary ?? c.genre.primary.genre;
    c.genre.sections = [{ from_para: 1, genre: one }];
    c.pivots = c.pivots.map((p) => ({ ...p, scored: false }));
  }
  if (!c.genre) return { ...c, gate: { ok: false, stop: true, questions: [], flags: [] }, ok: false };
  const g = gate(intake, c.genre, paragraphs, { labels });
  const flags = [...c.flags, ...g.flags];
  if (c.genre.primary.confidence < LOW_CONFIDENCE_NOTE) flags.push({ id: "saathi-confidence-low", confidence: c.genre.primary.confidence, needs: "none" });
  const blocking = flags.some((f) => f.needs === "website" || f.needs === "agent");
  return { ...c, flags, gate: g, ok: g.ok && !blocking, stop: g.stop || blocking };
}

// ── 2. the mood map: pivots → sections with their crossing, must-land moments → a pause before and a hold after ──────
// Where the numbers come from (Ramayana chapters, and sound-guide.md §8 for comedy): a punchline gets the playbook's
// punchPause before it and 0.5 s of room tone after (§8, deadpan); a death gets a hush, then the sorrow (ch70: the
// generals' deaths, 1.5 s hush; ch70 ¶15.4, 8 s sorrow); a climax its heroic hold (ch70 ¶12.6, 10 s; ¶31.5, 12 s); a
// devotional climax the calm and the theme, which fades over 6–8 s (sound-guide, 28 Nov); a reveal or a twist a beat
// before and a held tension after (ch70 ¶10.4, 4 s). Scaled by the section's gapScale.
export const MUST_LAND = {
  punchline: { before: "punchPause", after: 0.5, mood: "room-tone", status: "agreed", note: "music out before the line; 0.5 s room tone after, then a straight line" },
  reveal:    { before: 1.0, after: 4, mood: "tension", status: "to discuss" },
  twist:     { before: 1.0, after: 4, mood: "tension", status: "to discuss" },
  death:     { before: 0, hush: 1.5, after: 8, mood: "sorrow", status: "to discuss" },
  climax:    { before: 0, after: 10, mood: "heroic", status: "to discuss" },
  "devotional-climax": { before: 0, after: 8, mood: "calm", theme: true, themeFadeSec: 8, status: "to discuss" },
  other:     { before: 0.5, after: 3, mood: "section", status: "to discuss" },
};
const r1 = (x) => Math.round(x * 10) / 10;
const SECTION_MOOD = { light: "warm", heavy: "sorrow", neutral: "calm" };

const PAUSE_Q = {
  en: (n) => `We will leave a moment of quiet around the ${n} moment${n === 1 ? "" : "s"} you most want to land, so each one is felt. Keep these pauses?`,
  gu: (n) => `આપની વાર્તાની ${n} મુખ્ય ક્ષણ${n === 1 ? "" : "ો"} સાંભળનારના મનમાં ઊતરે, એ માટે ત્યાં થોડી શાંતિ રાખીશું. આ વિરામ રાખીએ?`,
  hi: (n) => `आपकी कहानी के ${n} मुख्य क्षण सुनने वाले के मन में उतरें, इसलिए वहाँ थोड़ी शांति रखेंगे. ये विराम रखें?`,
};
const PAUSE_OPTS = {
  en: ["Yes, keep them", "Shorter pauses", "No pauses"],
  gu: ["હા, રાખો", "ટૂંકા વિરામ", "વિરામ નહીં"],
  hi: ["हाँ, रखें", "छोटे विराम", "विराम नहीं"],
};
const OTHER = { en: "Something else (tell us)", gu: "બીજું કંઈ (અમને કહો)", hi: "कुछ और (हमें बताएँ)" };

export function moodmapFromSaathi(checked, { audience, asked = [], lang = "en" } = {}) {
  if (!checked?.genre) return { questions: [], director: { sections: [], pivots: [], mustLand: [] } };
  const sections = resolveSections(checked.genre, { audience: audience ?? checked.genre.audience, asked });
  const sectionAt = (para) => sections.filter((s) => s.from_para <= para).at(-1) ?? sections[0];
  const devotional = (m) => m.devotional || sectionAt(m.para).genre === "devotional";

  const mustLand = checked.mustLand.map((m) => {
    const s = sectionAt(m.para), pb = s.playbook;
    const rule = MUST_LAND[m.kind === "climax" && devotional(m) ? "devotional-climax" : m.kind] ?? MUST_LAND.other;
    const scale = pb.narration.gapScale ?? 1;
    const before = rule.before === "punchPause" ? pb.narration.punchPause : rule.before;
    const mood = rule.mood === "section" ? SECTION_MOOD[GENRES[s.genre]?.weight] ?? "calm" : rule.mood;
    return {
      at: { para: m.para, quote: m.quote }, kind: m.kind, section: s.genre,
      pauseBefore: r1(before * (rule.before === "punchPause" ? 1 : scale)),
      ...(rule.hush ? { hush: rule.hush } : {}),
      hold: { seconds: rule.mood === "room-tone" ? rule.after : r1(rule.after * scale), mood },
      ...(rule.theme ? { theme: true, themeFadeSec: rule.themeFadeSec } : {}),
      ...(pb.sound.duckBeforePunch && m.kind === "punchline" ? { musicOutBefore: true } : {}),
      status: rule.status,
    };
  });
  // each pivot carries the crossing the engine uses at that genre change (TRANSITIONS in genres.mjs)
  const pivots = checked.pivots.filter((p) => p.scored !== false).map((p) => ({ ...p, transition: sections.find((s) => s.from_para === p.para)?.transition ?? null }));

  const questions = [];
  if (mustLand.length) questions.push({ id: "must-land-pauses", text: (PAUSE_Q[lang] ?? PAUSE_Q.en)(mustLand.length),
    options: PAUSE_OPTS[lang] ?? PAUSE_OPTS.en, recommended: 0, required: true,
    moments: mustLand.map((m) => m.at.quote) });
  // the website's proposals where the writer said "not sure": each becomes one question, its proposal first
  for (const d of checked.decide) questions.push({ id: d.id, text: d.choice, why: d.why ?? null,
    options: [d.proposal, OTHER[lang] ?? OTHER.en], recommended: 0, required: true });

  return { questions, director: { sections: sections.map(({ playbook, ...s }) => ({ ...s, holdMax: playbook.picture.holdMax })), pivots, mustLand } };
}
