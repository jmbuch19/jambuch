// The Director's Brief (Jaydeep, 9 Dec 2026): a film is directed by choosing first. The questions live in
// engine/order/film-brief.json; a filled brief (schema engine/order/film-brief.schema.json) is checked here and turned
// into the film's rules, which the film kit (scripts/film/) reads before it paints, records or cuts anything.
// Pure module (mirrored to the website unchanged): no imports, no node: modules, no globals of the runtime.

export const BRIEF_SCHEMA = "jambuch.film-brief/1";

/** Every question, flat, with its department. */
export function allQuestions(questions) {
  return questions.departments.flatMap((d) => d.questions.map((q) => ({ ...q, dept: d.id })));
}

/** Is a question or option shown for these answers? `when: { genre: [...] }` shows it only once the brief's genre
 *  matches one of them (genre first, Jaydeep 9 Dec 2026); anything without `when` is always shown. */
export function isShown(item, answers) {
  const w = item && item.when;
  if (!w) return true;
  return Object.entries(w).every(([qid, ids]) => {
    const a = answers && answers[qid];
    return !!a && Array.isArray(a.choice) && a.choice.some((c) => ids.includes(c));
  });
}

/** The questions to ask for these answers, each with only its options that apply. */
export function visibleQuestions(questions, answers = {}) {
  return allQuestions(questions).filter((q) => isShown(q, answers)).map((q) => (q.options ? { ...q, options: q.options.filter((o) => isShown(o, answers)) } : q)).filter((q) => q.type === "text" || q.options.length >= 2 || (q.options.length === 1 && q.type === "many"));
}

/** A brief made from the benchmark (the Podger film): every benchmark option picked. */
export function benchmarkBrief(questions, film = "New film") {
  const answers = {};
  const g = allQuestions(questions).find((q) => q.id === "genre");
  if (g) answers.genre = { choice: g.options.filter((o) => o.benchmark).map((o) => o.id), other: "", why: "", decides: g.default_owner || "" };
  for (const q of visibleQuestions(questions, answers)) {
    if (q.type === "text") continue;
    const pick = (q.options || []).filter((o) => o.benchmark).map((o) => o.id);
    if (pick.length) answers[q.id] = { choice: q.type === "one" ? pick.slice(0, 1) : pick, other: "", why: "", decides: q.default_owner || "" };
  }
  return { schema: BRIEF_SCHEMA, film, slug: slugOf(film), answers };
}

export function slugOf(name) {
  return String(name).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "film";
}

/** Is a question answered? */
export function isAnswered(a) {
  return !!a && ((Array.isArray(a.choice) && a.choice.length > 0) || (typeof a.other === "string" && a.other.trim() !== ""));
}

/** Is a question settled: answered, or marked not needed for this film (`skip`, 11 Dec 2026)? A required question
 *  (`required: true` in the questions) is never settled by a skip. */
export function isSettled(a, q) {
  return isAnswered(a) || (!!a && a.skip === true && !(q && q.required));
}

/** Check a filled brief against the questions: returns { errors, warnings, answered, total }. */
export function checkBrief(questions, brief) {
  const errors = [], warnings = [];
  if (!brief || brief.schema !== BRIEF_SCHEMA) errors.push(`schema must be ${BRIEF_SCHEMA}`);
  if (!brief || typeof brief.film !== "string" || !brief.film.trim()) errors.push("film name missing");
  const answers = (brief && brief.answers) || {};
  const qs = visibleQuestions(questions, answers);
  const byId = new Map(allQuestions(questions).map((q) => [q.id, q]));
  const shown = new Set(qs.map((q) => q.id));
  if (byId.has("genre") && !isAnswered(answers.genre)) warnings.push("genre: not answered yet (the questions depend on it)");
  for (const [id, a] of Object.entries(answers)) {
    const q = byId.get(id);
    if (!q) { errors.push(`unknown question ${id}`); continue; }
    if (!shown.has(id)) { if (isAnswered(a)) warnings.push(`${id}: not asked for this genre; ignored`); continue; }
    if (a.skip === true && q.required) errors.push(`${id}: needed for every film; it cannot be marked not needed`);
    const choice = Array.isArray(a.choice) ? a.choice : [];
    if (q.type === "text" && choice.length) errors.push(`${id}: a text question takes words, not choices`);
    if (q.type === "one" && choice.length > 1) errors.push(`${id}: pick one`);
    const ids = new Set((q.options || []).map((o) => o.id));
    for (const c of choice) if (!ids.has(c)) errors.push(`${id}: unknown option ${c}`);
    for (const c of choice) { const opt = (q.options || []).find((o) => o.id === c); if (opt && !isShown(opt, answers)) warnings.push(`${id}: "${opt.label}" does not fit this genre`); if (opt && opt.avoid) warnings.push(`${id}: "${opt.label}" is marked not recommended${opt.hint ? ` (${opt.hint})` : ""}`); }
    if (a.decides && !questions.owners.includes(a.decides)) errors.push(`${id}: unknown owner ${a.decides}`);
  }
  // What a film cannot be made without.
  for (const q of qs) if (q.required && !isAnswered(answers[q.id])) warnings.push(`${q.id}: not answered yet (needed before production)`);
  const answered = qs.filter((q) => isSettled(answers[q.id], q)).length;
  return { errors, warnings, answered, total: qs.length };
}

/** Turn a brief into the film's directives: compact, declarative, ids not prose.
 *  { film, slug, genre, settings: { qid: optionId | [optionIds] | "text" }, by: { dept: [qid...] },
 *    notes: { qid: { why?, decides? } } (only where given), skipped: [qid...] (marked not needed) }.
 *  The kit reads `settings`; nothing here is prose to obey. */
export function compileRules(questions, brief) {
  const settings = {}, by = {}, notes = {}, skipped = [];
  const answers = (brief && brief.answers) || {};
  for (const q of visibleQuestions(questions, answers)) {
    const a = answers[q.id];
    if (!isAnswered(a)) { if (isSettled(a, q)) skipped.push(q.id); continue; }
    const ok = new Set((q.options || []).map((o) => o.id));
    const choice = (a.choice || []).filter((c) => ok.has(c));
    const other = a.other && a.other.trim() ? a.other.trim() : "";
    settings[q.id] = q.type === "text" ? other : q.type === "one" ? (choice[0] ?? other) : other ? [...choice, other] : choice;
    (by[q.dept] = by[q.dept] || []).push(q.id);
    const n = {};
    if (a.why) n.why = a.why;
    if (a.decides && a.decides !== q.default_owner) n.decides = a.decides;
    if (Object.keys(n).length) notes[q.id] = n;
  }
  return { film: brief.film, slug: brief.slug || slugOf(brief.film), genre: settings.genre || [], settings, by, notes, skipped };
}

/** Scene sheet checks the kit runs before anything is paid for (presence, talking shots, clock, coverage).
 *  scene: { id, time, present:[ids], shots:[{id, kind:"wide"|"talk"|"action"|"insert"|"still"|"react", people:[ids],
 *  speaker?, line?, picture?, clock?: bool }] } */
export function preflightScene(scene, rules = { settings: {} }) {
  const errors = [], warnings = [];
  const present = new Set(scene.present || []);
  const s = rules.settings || {};
  for (const shot of scene.shots || []) {
    for (const p of shot.people || []) if (!present.has(p)) errors.push(`${shot.id}: ${p} is not in the room in ${scene.id}`);
    if (shot.kind === "talk") {
      if (!shot.speaker) errors.push(`${shot.id}: a talking shot needs a speaker`);
      if (s.talk !== "two-shots-allowed" && (shot.people || []).some((p) => p !== shot.speaker)) errors.push(`${shot.id}: the speaker must be alone in frame (others: ${(shot.people || []).filter((p) => p !== shot.speaker).join(", ")})`);
    }
    if (shot.clock && !scene.time) errors.push(`${shot.id}: the clock shows, but the scene has no time`);
    if (shot.kind === "action" && (shot.seconds || 5) > 5) warnings.push(`${shot.id}: action clips over 5 s break bodies`);
  }
  const speakers = new Set((scene.shots || []).filter((x) => x.kind === "talk").map((x) => x.speaker));
  for (const l of scene.lines || []) if (!speakers.has(l.who) && !l.offscreen) warnings.push(`${scene.id}: ${l.who} speaks but has no talking shot (mark offscreen if heard only)`);
  if (!(scene.shots || []).some((x) => x.kind === "wide")) warnings.push(`${scene.id}: no wide shot`);
  return { errors, warnings };
}
