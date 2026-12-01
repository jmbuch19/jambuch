// The sound-word lexicon (રવાનુકારી શબ્દો), parsed from docs/sound-guide.md "### LEXICON MAPPING RULES" (the one
// source; new words are appended there). Pure: no file or Node imports, so the website can mirror it.
// The JSON copy the website reads, engine/order/soundwords.json, is written by `node scripts/export-lexicon.mjs`;
// engine/mirror.test.mjs fails if it differs from the guide.
export function parseLexicon(guideText) {
  const guide = String(guideText).replace(/\r/g, "");
  const at = guide.indexOf("### LEXICON MAPPING RULES");
  if (at < 0) return [];
  return guide.slice(at).split("\n").filter((l) => /^\| /.test(l) && !/^\| Word|^\|---/.test(l)).map((l) => {
    const [word, stems, sound, lib, place, gap, fade] = l.split("|").slice(1, -1).map((x) => x.trim());
    return { word, stems: stems.split(",").map((s) => s.trim()).filter(Boolean), sound, lib, place, gap: Number(gap), fade };
  });
}
