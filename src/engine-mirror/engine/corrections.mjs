// Corrections to a delivered piece (Jaydeep, 11 Dec 2026). The author or client fills a form on jambuch.in; it
// arrives as a jambuch.correction/1 list (schema engine/order/correction.schema.json), checked here, and the engine's
// worklist (scripts/corrections.mjs) turns it into the project's notes/corrections table that the rebuild follows.
// Rounds: two by the form (the second only for what was still missed); the third only by email, with attachments.
// Pure module (mirrored to the website unchanged): no imports, no node: modules, no globals of the runtime.

export const CORRECTION_SCHEMA = "jambuch.correction/1";
export const FORM_ROUNDS = 2; // rounds 1 and 2 by the form; after that, email only
export const MAX_ITEMS = 60;
export const KINDS = {
  spoken: { en: "A spoken word or line", gu: "બોલાયેલો શબ્દ કે વાક્ય", hi: "बोला गया शब्द या वाक्य" },
  text: { en: "Text on screen (title, caption, label)", gu: "સ્ક્રીન પરનું લખાણ (શીર્ષક, કૅપ્શન)", hi: "स्क्रीन पर लिखा (शीर्षक, कैप्शन)" },
  picture: { en: "A picture or photo", gu: "ચિત્ર કે ફોટો", hi: "चित्र या फ़ोटो" },
  diagram: { en: "A diagram or chart", gu: "આકૃતિ", hi: "आरेख" },
  sound: { en: "Music or sound", gu: "સંગીત કે અવાજ", hi: "संगीत या आवाज़" },
  length: { en: "Length or pace (the whole piece)", gu: "લંબાઈ કે ગતિ (આખી રચના)", hi: "लंबाई या गति (पूरी रचना)" },
  other: { en: "Something else", gu: "બીજું કંઈ", hi: "कुछ और" },
};

/** "19:22" or "1:02:05" → seconds, or null if it is not a time. */
export function toSeconds(at) {
  const m = /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/.exec(String(at ?? "").trim());
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

/** Which round a new list would be, given how many lists the piece already has: { round, by: "form" | "email" }. */
export function nextRound(previous) {
  const round = (previous | 0) + 1;
  return { round, by: round <= FORM_ROUNDS ? "form" : "email" };
}

/** Check a list. `opts.length` (seconds) catches times past the end; `opts.previous` (rounds already received)
 *  checks the round. Returns { errors, warnings, items }. */
export function checkCorrection(list, opts = {}) {
  const errors = [], warnings = [];
  const L = list && typeof list === "object" ? list : {};
  if (L.schema !== CORRECTION_SCHEMA) errors.push(`schema must be ${CORRECTION_SCHEMA}`);
  if (!/^[a-z0-9][a-z0-9-]{1,79}$/.test(String(L.project ?? ""))) errors.push("project is missing or not a slug");
  if (!Number.isInteger(L.round) || L.round < 1) errors.push("round must be 1 or more");
  else if (L.round > FORM_ROUNDS) errors.push(`round ${L.round} comes by email, not the form`);
  if (opts.previous != null && Number.isInteger(L.round) && L.round !== nextRound(opts.previous).round) errors.push(`this piece is on round ${nextRound(opts.previous).round}, not ${L.round}`);
  const email = String(L.contact?.email ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) errors.push("contact email is missing or not an address");
  const items = Array.isArray(L.items) ? L.items : [];
  if (!items.length) errors.push("there are no corrections");
  if (items.length > MAX_ITEMS) errors.push(`at most ${MAX_ITEMS} corrections in one round`);
  const seen = new Set();
  items.forEach((it, i) => {
    const where = `item ${i + 1}`;
    if (!it || typeof it !== "object") return errors.push(`${where} is empty`);
    if (!Number.isInteger(it.n) || it.n < 1 || seen.has(it.n)) errors.push(`${where}: its number is missing or repeated`);
    seen.add(it.n);
    if (!Object.hasOwn(KINDS, it.kind)) errors.push(`${where}: kind "${it.kind}" is not known`);
    const want = String(it.want ?? "").trim();
    if (!want) errors.push(`${where}: say what it should be`);
    if (want.length > 1000 || String(it.now ?? "").length > 1000) errors.push(`${where}: at most 1000 letters per box`);
    const timed = it.kind !== "length" && it.kind !== "other";
    const s = it.at == null || it.at === "" ? null : toSeconds(it.at);
    if (it.at != null && it.at !== "" && s == null) errors.push(`${where}: "${it.at}" is not a time like 19:22`);
    else if (timed && s == null) errors.push(`${where}: give the time (like 19:22)`);
    else if (s != null && opts.length && s > opts.length + 1) errors.push(`${where}: ${it.at} is past the end of the piece`);
    if (it.ref != null && it.ref !== "" && !/^https:\/\/[^\s]+$/.test(String(it.ref))) errors.push(`${where}: the link must start with https://`);
    if (it.again != null && L.round === 1) errors.push(`${where}: "still not right" is only for round 2`);
    if (!String(it.now ?? "").trim() && timed) warnings.push(`${where}: what is there now is not said`);
  });
  if (String(L.general ?? "").length > 4000) errors.push("general notes: at most 4000 letters");
  const sorted = [...items].filter((it) => it && typeof it === "object").sort((a, b) => (toSeconds(a.at) ?? 1e9) - (toSeconds(b.at) ?? 1e9));
  return { errors, warnings, items: sorted };
}
