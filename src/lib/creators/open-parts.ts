// Open projects: the writer's four ways to make a project theirs, and the credit line they earn (owner, 2 Dec 2026).
// Pure, shared by the server and the browser (src/lib/creators/open-projects.ts holds the rest).

export type Part = "voice" | "telling" | "language" | "direction";
export const PARTS: { id: Part; title: string; what: string; help: string; credit: string }[] = [
  {
    id: "voice",
    title: "Your voice",
    what: "Narrate it yourself, at home, on your phone or computer.",
    help: "a script marked with pauses, the pronunciation list, and a check of every take.",
    credit: "Voiced",
  },
  {
    id: "telling",
    title: "Your telling",
    what: "Shorten it, retell it for children, or bring its words closer to today.",
    help: "checks it stays true to the story, and suggests where to cut.",
    credit: "Adapted",
  },
  {
    id: "language",
    title: "Your language",
    what: "Translate it into Hindi, Gujarati or English, as a second version.",
    help: "checks names, meaning and anything left out.",
    credit: "Translated",
  },
  {
    id: "direction",
    title: "Your direction",
    what: "Choose the voices, music, sounds and the look of the pictures.",
    help: "starts from our presets and explains every suggestion.",
    credit: "Directed",
  },
];
export const isPart = (x: string): x is Part => PARTS.some((p) => p.id === x);

// "Voiced and directed by Asha"; "Voiced, adapted and directed by Asha". The author is always credited first.
export function creditLine(parts: string[], name: string) {
  const words = PARTS.filter((p) => parts.includes(p.id)).map((p) => p.credit);
  if (!words.length) return `Presented by ${name}`;
  const list = words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words.at(-1)!}`;
  return `${list.charAt(0)}${list.slice(1).toLowerCase()} by ${name}`;
}
