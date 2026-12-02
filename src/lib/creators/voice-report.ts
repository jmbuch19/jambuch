// Saathi's report on a director's voice (owner, 4 Dec 2026): from every take Saathi checked, how steady, clear and
// well-paced it was, what was sent back and why, and whether it improved from the first scenes to the last. Pure.

export type TakeRow = {
  scene: number;
  take: number;
  status: string;
  created_at: string;
  result: { seconds?: number; lufs?: number | null; noise?: number | null; codes?: string[]; pace?: number | null; language_probability?: number | null };
};

const REASON: Record<string, string> = {
  quiet: "too quiet",
  loud: "too loud",
  peaks: "words that crackled",
  noise: "noise in the room",
  fast: "too fast",
  language: "the wrong language",
  words: "words not from the story",
  short: "a recording cut short",
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sd = (xs: number[]) => {
  const m = mean(xs);
  return m === null || xs.length < 2 ? null : Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
};

export function voiceReport(rows: TakeRow[]) {
  const checked = rows.filter((t) => t.status === "good" || t.status === "retake" || t.status === "kept").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const scenes = [...new Set(checked.map((t) => t.scene))];
  const firstTime = scenes.filter((s) => checked.find((t) => t.scene === s && t.take === 1)?.status === "good").length;
  const minutes = Math.round(checked.reduce((a, t) => a + (t.result.seconds ?? 0), 0) / 6) / 10;
  const good = checked.filter((t) => t.status === "good");
  const lufs = good.map((t) => t.result.lufs).filter((x): x is number => typeof x === "number");
  const steadiness = sd(lufs);
  const pace = mean(good.map((t) => t.result.pace).filter((x): x is number => typeof x === "number"));
  const clarity = mean(checked.map((t) => t.result.language_probability).filter((x): x is number => typeof x === "number"));
  const reasons = new Map<string, number>();
  for (const t of checked) for (const c of t.result.codes ?? []) reasons.set(c, (reasons.get(c) ?? 0) + 1);
  // Improvement: the share of takes sent back, in the first half of the recording against the second.
  const half = Math.floor(checked.length / 2);
  const backRate = (xs: TakeRow[]) => (xs.length ? xs.filter((t) => t.status === "retake").length / xs.length : null);
  const early = backRate(checked.slice(0, half));
  const late = backRate(checked.slice(half));

  const lines: string[] = [];
  if (!checked.length) return { takes: 0, scenes: 0, minutes: 0, firstTimePct: null, lines: ["Saathi hasn’t checked any takes yet."], reasons: [] as { why: string; n: number }[] };
  lines.push(`${checked.length} takes across ${scenes.length} scene${scenes.length === 1 ? "" : "s"}, ${minutes} minutes in all.`);
  lines.push(`${firstTime} of ${scenes.length} scenes were good on the first take${firstTime === scenes.length ? ": excellent." : "."}`);
  if (steadiness !== null) {
    lines.push(
      steadiness < 1.5
        ? "Your level was very steady from scene to scene: listeners won't need to touch the volume."
        : steadiness < 3
          ? "Your level was mostly steady; a few scenes were a little louder or softer than the rest."
          : "Your level changed quite a bit between scenes. Keeping the phone at the same distance each time will help.",
    );
  }
  if (pace !== null) {
    lines.push(
      pace > 1.15
        ? "Your pace was on the quick side. Letting sentences breathe would help listeners see each picture."
        : pace < 0.75
          ? "Your pace was unhurried: lovely for drama; elsewhere a little quicker keeps listeners with you."
          : "Your pace sat well within our narration range.",
    );
  }
  if (clarity !== null) lines.push(clarity >= 0.85 ? "Your words were clear throughout." : clarity >= 0.6 ? "Your words were mostly clear; a few endings were soft." : "Some words were hard to make out; slowing down at the ends of sentences helps.");
  if (early !== null && late !== null && half >= 3) {
    if (late < early) lines.push(`You improved as you went: ${Math.round(early * 100)}% of takes needed another go at the start, ${Math.round(late * 100)}% by the end.`);
    else if (late === 0 && early === 0) lines.push("Not one take needed another go.");
  }
  return {
    takes: checked.length,
    scenes: scenes.length,
    minutes,
    firstTimePct: scenes.length ? Math.round((firstTime / scenes.length) * 100) : null,
    lines,
    reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ why: REASON[c] ?? c, n })),
  };
}
