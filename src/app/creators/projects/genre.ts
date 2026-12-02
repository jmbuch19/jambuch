import { GENRE_CARDS } from "@/lib/creators/genre-cards";

// A project's genre card (its colour and name), as on the genre cards at the start of Creator's Space.
export const genreOf = (id: string) => GENRE_CARDS.find((g) => g.id === id) ?? GENRE_CARDS.at(-1)!;
export const cardStyle = (genre: string) => {
  const g = genreOf(genre);
  return { "--gc": g.colour[0], "--gc-tint": g.colour[1] } as React.CSSProperties;
};
export const LANG_NAME: Record<string, string> = { gu: "ગુજરાતી", hi: "हिन्दी", en: "English" };
