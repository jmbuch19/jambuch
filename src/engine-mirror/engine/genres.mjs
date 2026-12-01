// Genres for Studio Saathi orders (Jaydeep, 27 Nov 2026): "Our Agents must learn how to read, assess, prove to itself
// and behave for further pipeline according to genres. Studio Saathi services should ask questions about which genres
// the storyline builds on." Design: docs/order-pipeline.md "Genre: read, assess, prove, then behave"; the genre map:
// docs/direction-library.md. Contracts: engine/order/intake.schema.json (the website form's payload) and
// engine/order/genre.schema.json (the agent's Read & Judge output). Prompt: engine/order/prompts/genre-assess.md.
//
//   validateIntake(intake)                   → problems[] (the form payload, before any agent step)
//   gate(intake, genre, scriptParagraphs)    → { ok, stop, questions[], flags[], playbooks[], presets[] }  (no agent steps:
//                                              exact quotes, agreement with the creator, confidence, mixed stories,
//                                              audience guardrails)
//   resolveSections(genre, base?)            → per-section playbook settings, with the transition at each genre change
//   checkClaims(claims, paragraphs, lang)    → { ok, stop, questions[], flags[], sources[] }  (the fact-check before
//                                              narration, for playbooks with structure.factCheck: edutainment)
//
// Every number here is a STARTING point (status "to discuss" in docs/direction-library.md) unless marked proven/agreed;
// a playbook value changes only by a rule written in docs/ (the rule log, docs/order-pipeline.md).

// ── the genre map ─────────────────────────────────────────────────────────────────────────────────────────────────────
// weight: "light" (comic, warm), "heavy" (grief, dread), "neutral". Used for transitions and mixed-story questions.
export const GENRES = {
  drama:             { family: "core",        weight: "neutral", status: "to discuss" },
  comedy:            { family: "core",        weight: "light",   status: "agreed" },   // Bhadrambhadra
  satire:            { family: "core",        weight: "light",   status: "agreed" },   // Bhadrambhadra
  thriller:          { family: "core",        weight: "heavy",   status: "to discuss" },
  mystery:           { family: "core",        weight: "neutral", status: "to discuss" },
  romance:           { family: "core",        weight: "light",   status: "to discuss" },
  action:            { family: "core",        weight: "neutral", status: "partly proven" }, // Ramayana battles
  horror:            { family: "core",        weight: "heavy",   status: "to discuss" },
  fantasy:           { family: "speculative", weight: "neutral", status: "partly proven" },
  scifi:             { family: "speculative", weight: "neutral", status: "to discuss" },
  "magical-realism": { family: "speculative", weight: "neutral", status: "to discuss" },
  dystopian:         { family: "speculative", weight: "heavy",   status: "to discuss" },
  historical:        { family: "cultural",    weight: "neutral", status: "agreed" },   // Bhadrambhadra period rule
  folklore:          { family: "cultural",    weight: "neutral", status: "proven" },   // Ramayana
  "slice-of-life":   { family: "cultural",    weight: "light",   status: "to discuss" },
  tragedy:           { family: "cultural",    weight: "heavy",   status: "partly proven" },
  biographical:      { family: "cultural",    weight: "neutral", status: "to discuss" },
  children:          { family: "other",       weight: "light",   status: "to discuss" },
  poetry:            { family: "other",       weight: "neutral", status: "to discuss" },
  inspirational:     { family: "other",       weight: "neutral", status: "to discuss" },
  devotional:        { family: "cultural",    weight: "neutral", status: "proven" },   // Ramayana
  educational:       { family: "other",       weight: "neutral", status: "trial" },    // Prof. Joshipura, 27 Nov 2026: popular science, essays
  edutainment:       { family: "other",       weight: "neutral", status: "trial" },    // Jaydeep, 28 Nov 2026: explainers that teach and delight; built from the Joshipura render
};
export const AUDIENCES = ["children", "family", "adults"];
export const TONES = ["gentle-smile", "laugh-out-loud", "warm", "sober", "gripping", "eerie", "tender", "uplifting"];

// ── playbooks: what each genre changes in the pipeline ────────────────────────────────────────────────────────────────
// narration: pace (atempo on the narrator), gapScale (×the play file's gaps), punchPause (s before a punchline),
//            narratorChuckles, characterVocalSounds (sound-guide.md §8), dialogueTools (narration.md §4)
// picture:   holdTarget / holdMax (s a picture stays), sceneTransition, flashCuts (camera.md), shake
//            conceptPause (s held after each new idea, the music rising into it; 0 = none)
// picture:   + visuals ("story" paintings | "explanatory": diagrams and labelled illustrations), textLabels (labels and
//            numbers set as real text over the picture, never painted by the image model)
// sound:     musicCoverage (min share of the running time with music), musicUnderDb, duckBeforePunch,
//            vocalCeilingDb (sound-guide.md §8), drones, vacuum (sudden mutes), foley ("exaggerated" | "real" | "period"),
//            musicWeight ("score" | "light"), sfx ("full" | "illustrative": only sounds that show a word or an idea)
// structure: sections (cut into named sections), sectionTitles (a title card at each), recap (the key ideas again at
//            the close), factCheck (claims listed and checked before any narration is paid: checkClaims), keyIdeasCard
//            (a glossary / key-ideas card), sourcesInDescription (the sources listed in the video description)
const BASE = {
  narration: { pace: 1.0, gapScale: 1.0, punchPause: 0, narratorChuckles: false, characterVocalSounds: false, dialogueTools: false, conceptPause: 0 },
  picture: { holdTarget: 15, holdMax: 25, sceneTransition: "crossfade", flashCuts: true, shake: false, visuals: "story", textLabels: false },
  sound: { musicCoverage: 0.6, musicUnderDb: -20, duckBeforePunch: false, vocalCeilingDb: -3, drones: false, vacuum: false, foley: "real", musicWeight: "score", sfx: "full" },
  structure: { sections: false, sectionTitles: false, recap: false, factCheck: false, keyIdeasCard: false, sourcesInDescription: false },
};
const P = (narration = {}, picture = {}, sound = {}, structure = {}) => ({ narration, picture, sound, structure });
export const PLAYBOOKS = {
  // agreed (Bhadrambhadra ep01 lessons, 27 Nov): narrator 1.15 and gaps ×0.8 approved; a picture every 12–15 s, never >20 s;
  // a continuous score, out before punchlines; restraint: no narrator chuckles.
  comedy:  P({ pace: 1.15, gapScale: 0.8, punchPause: 0.5, characterVocalSounds: true, dialogueTools: true },
             { holdTarget: 13, holdMax: 20, sceneTransition: "page-turn" },
             { musicCoverage: 0.9, musicUnderDb: -22, duckBeforePunch: true, foley: "exaggerated" }),
  satire:  P({ pace: 1.15, gapScale: 0.8, punchPause: 0.5, characterVocalSounds: true, dialogueTools: true },
             { holdTarget: 13, holdMax: 20, sceneTransition: "page-turn" },
             { musicCoverage: 0.9, musicUnderDb: -22, duckBeforePunch: true, foley: "exaggerated" }),
  "slice-of-life": P({ pace: 1.0 }, { holdTarget: 15, holdMax: 25 }, { musicCoverage: 0.6, foley: "real" }),
  drama:   P({ pace: 0.98, gapScale: 1.1 }, { holdTarget: 15, holdMax: 25 }, { musicCoverage: 0.5 }),
  romance: P({ pace: 0.95, gapScale: 1.15 }, { holdTarget: 16, holdMax: 26 }, { musicCoverage: 0.7, musicUnderDb: -21 }),
  thriller:P({ pace: 1.05, gapScale: 0.9 }, { holdTarget: 10, holdMax: 18, sceneTransition: "cut" }, { musicCoverage: 0.8, drones: true, vacuum: true }),
  mystery: P({ pace: 1.0, gapScale: 1.1 }, { holdTarget: 14, holdMax: 22 }, { musicCoverage: 0.6, drones: true }),
  horror:  P({ pace: 0.95, gapScale: 1.2 }, { holdTarget: 14, holdMax: 22, sceneTransition: "cut" }, { musicCoverage: 0.7, drones: true, vacuum: true }),
  action:  P({ pace: 1.05, gapScale: 0.85 }, { holdTarget: 8, holdMax: 15, sceneTransition: "cut", shake: true }, { musicCoverage: 0.85, musicUnderDb: -18 }),
  // proven (Ramayana): slower, holds after grief, sound words, hero shots; long holds are normal here
  folklore:  P({ pace: 1.0, gapScale: 1.0 }, { holdTarget: 18, holdMax: 30 }, { musicCoverage: 0.6, foley: "period" }),
  devotional:P({ pace: 0.97, gapScale: 1.1 }, { holdTarget: 18, holdMax: 32 }, { musicCoverage: 0.6, foley: "period" }),
  tragedy: P({ pace: 0.92, gapScale: 1.3 }, { holdTarget: 18, holdMax: 32 }, { musicCoverage: 0.4, musicUnderDb: -22 }),
  historical:P({}, {}, { foley: "period" }),
  biographical:P({ pace: 0.98 }, { holdTarget: 16, holdMax: 26 }, { musicCoverage: 0.5, foley: "period" }),
  fantasy: P({}, { holdTarget: 14, holdMax: 24 }, { musicCoverage: 0.75 }),
  scifi:   P({}, { holdTarget: 14, holdMax: 24 }, { musicCoverage: 0.7, drones: true }),
  "magical-realism": P({ gapScale: 1.1 }, {}, { musicCoverage: 0.5 }),
  dystopian: P({ pace: 0.97 }, {}, { musicCoverage: 0.6, drones: true }),
  children:P({ pace: 0.95, gapScale: 1.15, characterVocalSounds: true }, { holdTarget: 10, holdMax: 16, sceneTransition: "page-turn" }, { musicCoverage: 0.85, vocalCeilingDb: -6, foley: "exaggerated" }),
  poetry:  P({ pace: 0.92, gapScale: 1.3 }, { holdTarget: 20, holdMax: 35 }, { musicCoverage: 0.8, musicUnderDb: -24 }),
  inspirational: P({ pace: 0.98 }, { holdTarget: 16, holdMax: 28 }, { musicCoverage: 0.7 }),
  // trial (Jaydeep, 27 Nov 2026, Prof. Joshipura's essay on the universe): "Deep music and long pauses and slow fade"
  educational: P({ pace: 1.0, gapScale: 1.5, punchPause: 0 }, { holdTarget: 18, holdMax: 30, sceneTransition: "slow-crossfade", flashCuts: false },
                 { musicCoverage: 0.95, musicUnderDb: -24, foley: "real" }),
  // trial (Jaydeep, 28 Nov 2026: "based on the Prof. Joshipura render, which worked well"). Reference example with its
  // measured settings: docs/edutainment.md. Carried over from Joshipura (approved by ear 27 Nov): the warm, unhurried
  // teacher's voice; a pause after each new idea with the music rising into it (Joshipura: 26 holds of 0.8–4 s, gaps
  // ×1.5); music under the whole talk on a slow side-chain duck; a few soft sounds on their own words under the −3 dB
  // ceiling; every take transcribed and mid-phrase pauses cut. New, not yet tried (Joshipura was audio only and one
  // continuous essay): explanatory pictures with real-text labels, section titles, the recap, the fact-check, the
  // key-ideas card and the sources. Music is light here; Joshipura's deep score suited the universe, and a topic of awe
  // can still ask for it.
  edutainment: P({ pace: 1.0, gapScale: 1.25, conceptPause: 1.8 },
                 { holdTarget: 14, holdMax: 24, sceneTransition: "crossfade", flashCuts: false, visuals: "explanatory", textLabels: true },
                 { musicCoverage: 0.8, musicUnderDb: -26, musicWeight: "light", sfx: "illustrative", foley: "real" },
                 { sections: true, sectionTitles: true, recap: true, factCheck: true, keyIdeasCard: true, sourcesInDescription: true }),
};
const merge = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, { ...a[k], ...(b?.[k] ?? {}) }]));
// A genre's playbook over the base; secondary genres add only what the primary leaves at the base value.
export function playbookFor(primary, secondary = []) {
  let pb = merge(BASE, PLAYBOOKS[primary]);
  for (const g of secondary) {
    const s = merge(BASE, PLAYBOOKS[g]);
    for (const part of Object.keys(pb)) for (const [k, v] of Object.entries(s[part]))
      if (pb[part][k] === BASE[part][k] && v !== BASE[part][k]) pb[part][k] = v;
  }
  return pb;
}

// ── audience guardrails (checked in the gate; the agent cannot override them) ─────────────────────────────────────────
// Each: when it applies, what it forbids or forces. A creator's explicit ask can lift only those marked askable.
export const GUARDRAILS = [
  { id: "no-horror-for-children", when: (o) => o.audience === "children" && o.genres.includes("horror"), stop: "Horror is not offered for a children's audience. Change the audience to family or adults, or choose another genre." },
  { id: "children-soft-sounds", when: (o) => o.audience === "children", force: { sound: { vocalCeilingDb: -6, vacuum: false }, picture: { shake: false } } },
  { id: "devotional-no-comic-sounds", askable: true, when: (o) => o.genres.includes("devotional") && !o.asked?.includes("comic-sounds"), force: { narration: { characterVocalSounds: false, narratorChuckles: false } } },
  { id: "never-narrator-chuckles", when: () => true, force: { narration: { narratorChuckles: false } } }, // narration.md §5
  { id: "ceiling-never-above-3db", when: () => true, clamp: { sound: { vocalCeilingDb: -3 } } }, // sound-guide.md §8
  { id: "family-safe-tragedy", when: (o) => o.audience !== "adults" && o.genres.some((g) => ["horror", "thriller", "tragedy"].includes(g)), note: "family-safe: no gore, no blood; dread by sound and suggestion" },
];

// ── 1. the order form payload ──────────────────────────────────────────────────────────────────────────────────────────
// Mirrors engine/order/intake.schema.json (the website validates with that file; this repeats the rules that matter
// here, so a hand-made or old payload is caught too).
export function validateIntake(x) {
  const p = [];
  const g = x?.genres;
  if (!g) return ["missing genres"];
  if (g.not_sure !== true) {
    if (!GENRES[g.primary]) p.push(`genres.primary "${g.primary}" is not in the genre map`);
    for (const s of g.secondary ?? []) if (!GENRES[s]) p.push(`genres.secondary "${s}" is not in the genre map`);
    if ((g.secondary ?? []).length > 2) p.push("at most two secondary genres");
    if ((g.secondary ?? []).includes(g.primary)) p.push("a secondary genre repeats the primary");
  }
  if (x.tone && x.tone.not_sure !== true && !(x.tone.values ?? []).every((t) => TONES.includes(t))) p.push("tone: unknown value");
  if (x.audience && x.audience.not_sure !== true && !AUDIENCES.includes(x.audience.value)) p.push("audience: children | family | adults");
  if (!["gu", "hi", "en"].includes(x.language)) p.push("language: gu | hi | en");
  for (const m of x.must_land ?? []) if (!m.text?.trim()) p.push("must_land: each moment needs its text");
  return p;
}

// ── 2–3. the gate: the agent's Read & Judge output, proved by code ────────────────────────────────────────────────────
const MIN_CONFIDENCE = 0.6;
const norm = (s) => s.normalize("NFC").replace(/[‌‍]/g, "").replace(/[“”«»"'‘’]/g, "").replace(/\s+/g, " ").trim();
export function quoteFound(quote, paragraphs, para) {
  const q = norm(quote);
  if (q.length < 12) return { ok: false, why: "too short to prove anything (under 12 characters)" };
  const where = Number.isInteger(para) ? [para] : paragraphs.map((_, i) => i);
  for (const i of where) if (paragraphs[i] && norm(paragraphs[i]).includes(q)) return { ok: true, para: i };
  const anywhere = paragraphs.findIndex((t) => norm(t).includes(q));
  return anywhere >= 0 ? { ok: false, why: `found in ¶${anywhere + 1}, not ¶${para + 1} as cited` } : { ok: false, why: "not in the script word for word" };
}

// labels: engine/order/labels.json, passed in by the caller (this module stays pure for the website's mirror), so the
// questions name genres and audiences in the writer's language («કરુણ», «બાળકો»), never by their ids (office PC, 1 Dec).
// The writer's answers the intake can hold (1 Dec 2026): mixed_ok (score the turn), single_style (one style, the turns
// are not scored: no question), audience.confirmed (keep the writer's audience; the guardrails soften what needs it).
export function gate(intake, genre, paragraphs, { labels } = {}) {
  const flags = [], questions = [];
  const lang = intake.language ?? "en";
  const ask = (id, v) => askIn(lang, id, v, labels);
  const secs = (genre.sections ?? []).slice().sort((a, b) => a.from_para - b.from_para);
  // a. the agent's own claims must hold: every quote word for word, in the paragraph it cites
  const claims = [genre.primary, ...(genre.secondary ?? [])];
  for (const c of claims) {
    if (!GENRES[c.genre]) { flags.push({ id: "unknown-genre", genre: c.genre, needs: "agent" }); continue; }
    if ((c.evidence ?? []).length < 2) flags.push({ id: "too-little-evidence", genre: c.genre, needs: "agent" });
    for (const e of [...(c.evidence ?? []), ...(c.against ?? [])]) {
      const f = quoteFound(e.quote, paragraphs, e.para != null ? e.para - 1 : undefined);
      if (!f.ok) flags.push({ id: "quote-not-in-script", genre: c.genre, quote: e.quote.slice(0, 60), why: f.why, needs: "agent" });
    }
  }
  for (const s of genre.sections ?? []) {
    if (!GENRES[s.genre]) flags.push({ id: "unknown-section-genre", section: s.from_para, genre: s.genre, needs: "agent" });
    if (s.from_para < 1 || s.from_para > paragraphs.length) flags.push({ id: "section-out-of-range", section: s.from_para, needs: "agent" });
  }
  // b. agreement with the creator, confidence, mixed stories: never a guess, one clear question each
  const creator = intake.genres?.not_sure ? null : intake.genres;
  const agentAll = claims.map((c) => c.genre);
  if (creator) {
    if (creator.primary !== genre.primary.genre)
      questions.push(ask("primary-differs", { theirs: creator.primary, ours: genre.primary.genre, why: genre.primary.evidence?.[0]?.quote }));
    for (const s of creator.secondary ?? []) if (!agentAll.includes(s)) flags.push({ id: "creator-genre-not-seen", genre: s, needs: "agent", note: "find it in the script or ask" });
  }
  if ((genre.primary.confidence ?? 0) < MIN_CONFIDENCE) questions.push(ask("low-confidence", { ours: genre.primary.genre }));
  const weights = new Set(secs.map((s) => GENRES[s.genre]?.weight).filter((w) => w && w !== "neutral"));
  if (weights.size > 1 && !intake.mixed_ok && !intake.single_style) {
    const turn = secs.find((s, i, a) => i > 0 && GENRES[s.genre]?.weight !== GENRES[a[i - 1].genre]?.weight && GENRES[s.genre]?.weight !== "neutral");
    questions.push(ask("mixed", { ours: secs[0]?.genre ?? genre.primary.genre, turn: turn?.genre, at: turn?.from_para }));
  }
  if (intake.audience && !intake.audience.not_sure && !intake.audience.confirmed && genre.audience && genre.audience !== intake.audience.value)
    questions.push(ask("audience-differs", { theirs: intake.audience.value, ours: genre.audience }));
  // c. guardrails over the agreed genres (the creator's primary when given, else the agent's)
  const agreed = { genres: [creator?.primary ?? genre.primary.genre, ...(creator?.secondary ?? genre.secondary?.map((c) => c.genre) ?? []), ...(intake.single_style ? [] : secs.map((s) => s.genre))],
    audience: intake.audience?.not_sure ? genre.audience : intake.audience?.value ?? genre.audience, asked: intake.asked ?? [] };
  const forced = [];
  let stop = false;
  for (const r of GUARDRAILS) if (r.when(agreed)) {
    if (r.stop) { stop = true; questions.push({ id: r.id, text: r.stop }); }
    if (r.force || r.clamp) forced.push(r);
    if (r.note) flags.push({ id: r.id, note: r.note, needs: "none" });
  }
  const blocking = flags.filter((f) => f.needs === "agent").length > 0;
  stop = stop || questions.length > 0;
  return {
    ok: !stop && !blocking, stop, questions, flags,
    playbooks: [...new Set(agreed.genres)].filter((g) => GENRES[g]),
    guardrails: forced.map((r) => r.id),
    presets: presetsFor(agreed.genres),
    factCheck: agreed.genres.some((g) => PLAYBOOKS[g]?.structure?.factCheck === true), // then checkClaims() before any voicing
  };
}
const PRESETS = { // docs/asset-library.md, "Storytelling presets"
  comedy: ["comic-narrator", "comic-dialogue", "comic-vocal-sounds", "radio-play", "flash-cuts", "page-turn", "cast-card", "continuous-score"],
  satire: ["comic-narrator", "comic-dialogue", "comic-vocal-sounds", "radio-play", "flash-cuts", "page-turn", "cast-card", "continuous-score"],
  historical: ["strict-period", "nameplates", "peopled-frames"],
  folklore: ["sound-words", "recap", "hero-shots"], devotional: ["sound-words", "recap", "hero-shots"],
  edutainment: ["fact-check", "section-titles", "labelled-diagrams", "concept-pauses", "recap", "key-ideas-card", "sources-in-description"],
};
export const presetsFor = (genres) => [...new Set(genres.flatMap((g) => PRESETS[g] ?? []).concat(["character-sheets", "flash-cuts"]))];

// The questions, in the creator's language (short; the website shows them as-is).
const Q = {
  "primary-differs": {
    en: (v) => `You chose ${v.theirs}; the story reads to us as ${v.ours}${v.why ? ` (e.g. «${v.why.slice(0, 80)}»)` : ""}. Which should lead the telling?`,
    gu: (v) => `આપે ${v.theirs} પસંદ કર્યું; અમને વાર્તા ${v.ours} લાગે છે${v.why ? ` (દા.ત. «${v.why.slice(0, 80)}»)` : ""}. રજૂઆત કયા પ્રકારે કરીએ?`,
    hi: (v) => `आपने ${v.theirs} चुना; हमें कहानी ${v.ours} लगती है${v.why ? ` (जैसे «${v.why.slice(0, 80)}»)` : ""}. प्रस्तुति किस प्रकार हो?`,
  },
  "low-confidence": {
    en: (v) => `We are not sure of the story's genre (perhaps ${v.ours}). Which is it built on?`,
    gu: (v) => `વાર્તાનો પ્રકાર અમને સ્પષ્ટ નથી (કદાચ ${v.ours}). કયા પ્રકાર પર રચાઈ છે?`,
    hi: (v) => `कहानी की विधा हमें स्पष्ट नहीं (शायद ${v.ours}). यह किस विधा पर आधारित है?`,
  },
  mixed: {
    en: (v) => `Your story reads as ${v.ours}, turning to ${v.turn} from paragraph ${v.at}. Shall that part be scored as ${v.turn}?`,
    gu: (v) => `આપની વાર્તા ${v.ours} છે, અને ફકરા ${v.at}થી ${v.turn} તરફ વળે છે. એ ભાગ ${v.turn} પ્રમાણે રજૂ કરીએ?`,
    hi: (v) => `आपकी कहानी ${v.ours} है, जो अनुच्छेद ${v.at} से ${v.turn} की ओर मुड़ती है. क्या वह भाग ${v.turn} के अनुसार हो?`,
  },
  "audience-differs": {
    en: (v) => `You chose ${v.theirs} as the audience; parts of the story suit ${v.ours}. Keep ${v.theirs} (we soften those parts) or change it?`,
    gu: (v) => `આપે શ્રોતા ${v.theirs} પસંદ કર્યા; વાર્તાના કેટલાક ભાગ ${v.ours} માટે છે. ${v.theirs} રાખીએ (એ ભાગ હળવા કરીને) કે બદલીએ?`,
    hi: (v) => `आपने श्रोता ${v.theirs} चुने; कहानी के कुछ भाग ${v.ours} के लिए हैं. ${v.theirs} रखें (उन भागों को हल्का करके) या बदलें?`,
  },
};
// The text names genres and audiences by their labels in the writer's language; values keep the ids (for the answers).
const AUDIENCE_KEYS = { "audience-differs": ["theirs", "ours"] };
function askIn(lang, id, v, labels) {
  const name = (k, x) => {
    if (x == null) return x;
    const l = (AUDIENCE_KEYS[id] ?? []).includes(k) ? labels?.audiences?.[x]?.[lang] : labels?.genres?.[x]?.[lang]?.[0];
    return l ? (lang === "en" ? l.toLowerCase() : l) : x;
  };
  const shown = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ["theirs", "ours", "turn"].includes(k) ? name(k, x) : x]));
  return { id, text: (Q[id][lang] ?? Q[id].en)(shown), values: v };
}

// ── 3b. the fact-check (edutainment; any playbook with structure.factCheck) ──────────────────────────────────────────
// Before any narration is paid, the reader lists every checkable claim (a date, a number, a name, a cause, a
// discovery) with the author's exact words, its verdict and, for a sound claim, where it is confirmed:
//   [{ para, quote, claim, verdict: "sound" | "doubtful" | "wrong", why?, source?: { title, url? } }]
// The code proves the list: each quote word for word in the paragraph cited, a source for every sound claim, and one
// question to the author, in their language, for every doubtful or wrong one. The author decides; the words stay
// theirs (never corrected silently: Joshipura's «૧૯મી સદી» for Kepler was kept as printed and flagged). The sources of
// the sound claims go into the video description (structure.sourcesInDescription).
const CQ = {
  en: (c) => `¶${c.para}: «${c.quote.slice(0, 90)}» — ${c.verdict === "wrong" ? "this looks wrong" : "we could not confirm this"}${c.why ? ` (${c.why})` : ""}. Keep it as written, or change it?`,
  gu: (c) => `ફકરો ${c.para}: «${c.quote.slice(0, 90)}» — ${c.verdict === "wrong" ? "આ હકીકત ખોટી લાગે છે" : "આ હકીકતની ખાતરી અમે કરી શક્યા નથી"}${c.why ? ` (${c.why})` : ""}. જેમ લખ્યું છે તેમ રાખીએ કે સુધારીએ?`,
  hi: (c) => `अनुच्छेद ${c.para}: «${c.quote.slice(0, 90)}» — ${c.verdict === "wrong" ? "यह तथ्य गलत लगता है" : "इस तथ्य की पुष्टि हम नहीं कर सके"}${c.why ? ` (${c.why})` : ""}. जैसा लिखा है वैसा रखें या बदलें?`,
};
export function checkClaims(claims, paragraphs, lang = "en", { answered = [] } = {}) {
  const flags = [], questions = [], sources = [];
  if (!Array.isArray(claims)) return { ok: false, stop: true, questions, flags: [{ id: "no-claims-list", needs: "agent" }], sources };
  claims.forEach((c, i) => {
    const id = `claim-${i + 1}`;
    if (!["sound", "doubtful", "wrong"].includes(c.verdict)) flags.push({ id: "bad-verdict", claim: id, needs: "agent" });
    const f = quoteFound(c.quote ?? "", paragraphs, Number.isInteger(c.para) ? c.para - 1 : undefined);
    if (!f.ok) flags.push({ id: "claim-quote-not-in-script", claim: id, quote: (c.quote ?? "").slice(0, 60), why: f.why, needs: "agent" });
    if (c.verdict === "sound") {
      if (!c.source?.title) flags.push({ id: "sound-claim-without-source", claim: id, needs: "agent" });
      else if (!sources.some((x) => x.title === c.source.title)) sources.push(c.source);
    }
    if ((c.verdict === "doubtful" || c.verdict === "wrong") && !answered.includes(id)) questions.push({ id, text: (CQ[lang] ?? CQ.en)(c), claim: c });
  });
  const blocking = flags.some((f) => f.needs === "agent");
  return { ok: !blocking && questions.length === 0, stop: questions.length > 0, questions, flags, sources };
}
// The description's sources block (structure.sourcesInDescription).
export const sourcesBlock = (sources, lang = "en") => sources.length
  ? `${{ gu: "સ્રોત", hi: "स्रोत" }[lang] ?? "Sources"}:\n${sources.map((x) => `• ${x.title}${x.url ? ` — ${x.url}` : ""}`).join("\n")}` : "";

// ── 4. dynamic playbook switching ─────────────────────────────────────────────────────────────────────────────────────
// genre.sections: [{ from_para, genre, intensity? }] in story order. Each section gets its own settings (its genre over
// the story's primary), and at every change a TRANSITION says how the sound, the pace and the pictures cross over.
// The rule for a turn to heavy (comedy → grief): the comedy stops AT the line, never fades under it: comic sounds and
// dialogue tools off at once, the bed out 2 s before the turn, a held silence, then the new music in slowly; holds
// lengthen and the page turns slowly. A turn back to light lets the warmth return gradually.
export const TRANSITIONS = {
  "light>heavy":   { musicOutBefore: 2.0, silence: 1.5, musicIn: 4.0, paceRampLines: 0, vocalSoundsOffAfter: 0, picture: "slow-crossfade", note: "the joke stops at the line" },
  "heavy>light":   { musicOutBefore: 0.5, silence: 0.8, musicIn: 2.5, paceRampLines: 3, vocalSoundsOffAfter: 30, picture: "crossfade", note: "warmth returns over a few lines; no gag for 30 s" },
  "light>neutral": { musicOutBefore: 1.0, silence: 0.6, musicIn: 2.0, paceRampLines: 2, vocalSoundsOffAfter: 0, picture: "page-turn" },
  "neutral>heavy": { musicOutBefore: 1.5, silence: 1.2, musicIn: 3.5, paceRampLines: 0, vocalSoundsOffAfter: 0, picture: "slow-crossfade" },
  "heavy>neutral": { musicOutBefore: 0.5, silence: 0.8, musicIn: 2.5, paceRampLines: 2, vocalSoundsOffAfter: 15, picture: "crossfade" },
  "neutral>light": { musicOutBefore: 0.5, silence: 0.4, musicIn: 1.5, paceRampLines: 1, vocalSoundsOffAfter: 0, picture: "page-turn" },
  same:            { musicOutBefore: 0.5, silence: 0.3, musicIn: 1.5, paceRampLines: 1, vocalSoundsOffAfter: 0, picture: "crossfade" },
};
export function resolveSections(genre, { audience, asked = [] } = {}) {
  const primary = genre.primary.genre, secondary = (genre.secondary ?? []).map((c) => c.genre);
  const secs = (genre.sections?.length ? genre.sections : [{ from_para: 1, genre: primary }]).slice().sort((a, b) => a.from_para - b.from_para);
  const out = [];
  secs.forEach((s, i) => {
    // the section's own genre leads; the story's primary/secondary fill in what it leaves at the base
    // a heavy section never borrows from a light genre (no gag inside grief: caught by the test, 27 Nov 2026)
    const heavy = GENRES[s.genre]?.weight === "heavy";
    let pb = playbookFor(s.genre, [primary, ...secondary].filter((g) => g !== s.genre && !(heavy && GENRES[g]?.weight === "light")));
    if (heavy) pb = merge(pb, { narration: { characterVocalSounds: false, dialogueTools: false }, sound: { duckBeforePunch: false } });
    for (const r of GUARDRAILS) if (r.when({ genres: [s.genre, primary, ...secondary], audience, asked })) {
      if (r.force) pb = merge(pb, r.force);
      if (r.clamp) for (const [part, kv] of Object.entries(r.clamp)) for (const [k, v] of Object.entries(kv)) pb[part][k] = Math.min(pb[part][k], v);
    }
    let transition = null;
    if (i > 0) {
      const a = GENRES[secs[i - 1].genre]?.weight, b = GENRES[s.genre]?.weight;
      transition = { from: secs[i - 1].genre, to: s.genre, ...(TRANSITIONS[a === b ? "same" : `${a}>${b}`] ?? TRANSITIONS.same) };
    }
    out.push({ from_para: s.from_para, to_para: secs[i + 1] ? secs[i + 1].from_para - 1 : null, genre: s.genre, intensity: s.intensity ?? 1, playbook: pb, transition });
  });
  return out;
}

// The checks that read the genre (order.mjs's measured checks ask the section's playbook, e.g. a picture held over
// holdMax is a flag in comedy and normal in a devotional passage).
export function checkHolds(sections, pictures) {
  const flags = [];
  for (const p of pictures) {
    const s = sections.filter((x) => x.from_para <= p.para).at(-1) ?? sections[0];
    if (p.hold > s.playbook.picture.holdMax) flags.push({ id: "picture-held-too-long", key: p.key, hold: p.hold, max: s.playbook.picture.holdMax, genre: s.genre });
  }
  return flags;
}
