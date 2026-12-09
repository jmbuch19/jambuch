// The Director's Brief (Jaydeep, 9 Dec 2026): a film is directed by choosing first. The questions live in
// engine/order/film-brief.json; a filled brief (schema engine/order/film-brief.schema.json) is checked here and turned
// into the film's rules, which the film kit (scripts/film/) reads before it paints, records or cuts anything.
// Pure module (mirrored to the website unchanged): no imports, no node: modules, no globals of the runtime.

export const BRIEF_SCHEMA = "jambuch.film-brief/1";

/** Every question, flat, with its department. */
export function allQuestions(questions) {
  return questions.departments.flatMap((d) => d.questions.map((q) => ({ ...q, dept: d.id })));
}

/** A brief made from the benchmark (the Podger film): every benchmark option picked. */
export function benchmarkBrief(questions, film = "New film") {
  const answers = {};
  for (const q of allQuestions(questions)) {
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

/** Check a filled brief against the questions: returns { errors, warnings, answered, total }. */
export function checkBrief(questions, brief) {
  const errors = [], warnings = [];
  if (!brief || brief.schema !== BRIEF_SCHEMA) errors.push(`schema must be ${BRIEF_SCHEMA}`);
  if (!brief || typeof brief.film !== "string" || !brief.film.trim()) errors.push("film name missing");
  const qs = allQuestions(questions);
  const byId = new Map(qs.map((q) => [q.id, q]));
  const answers = (brief && brief.answers) || {};
  for (const [id, a] of Object.entries(answers)) {
    const q = byId.get(id);
    if (!q) { errors.push(`unknown question ${id}`); continue; }
    const choice = Array.isArray(a.choice) ? a.choice : [];
    if (q.type === "text" && choice.length) errors.push(`${id}: a text question takes words, not choices`);
    if (q.type === "one" && choice.length > 1) errors.push(`${id}: pick one`);
    const ids = new Set((q.options || []).map((o) => o.id));
    for (const c of choice) if (!ids.has(c)) errors.push(`${id}: unknown option ${c}`);
    for (const c of choice) { const opt = (q.options || []).find((o) => o.id === c); if (opt && opt.avoid) warnings.push(`${id}: "${opt.label}" is marked not recommended${opt.hint ? ` (${opt.hint})` : ""}`); }
    if (a.decides && !questions.owners.includes(a.decides)) errors.push(`${id}: unknown owner ${a.decides}`);
  }
  // What a film cannot be made without.
  for (const must of ["logline", "faith", "narr", "aud", "len", "style", "source", "musicRights"]) {
    if (byId.has(must) && !isAnswered(answers[must])) warnings.push(`${must}: not answered yet (needed before production)`);
  }
  const answered = qs.filter((q) => isAnswered(answers[q.id])).length;
  return { errors, warnings, answered, total: qs.length };
}

/** Turn a brief into the film's rules: one line per answered question, in the questions' order, plus the
 *  settings the kit acts on directly. */
export function compileRules(questions, brief) {
  const lines = [], settings = {};
  const answers = (brief && brief.answers) || {};
  for (const d of questions.departments) for (const q of d.questions) {
    const a = answers[q.id];
    if (!isAnswered(a)) continue;
    const labels = (a.choice || []).map((c) => (q.options || []).find((o) => o.id === c)?.label).filter(Boolean);
    const said = [...labels, ...(a.other && a.other.trim() ? [a.other.trim()] : [])].join("; ");
    lines.push({ dept: d.id, id: q.id, rule: `${q.q}: ${said}`, why: a.why || "", decides: a.decides || q.default_owner || "", engine: q.engine });
    settings[q.id] = q.type === "text" ? a.other.trim() : q.type === "one" ? (a.choice[0] ?? a.other) : [...(a.choice || []), ...(a.other ? [a.other] : [])];
  }
  return { film: brief.film, slug: brief.slug || slugOf(brief.film), lines, settings };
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
