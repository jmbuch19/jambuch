// The engine's own words for Saathi's reading (owner, 1 Dec 2026: "the website will send the engine's
// own lists"). Copied exactly from jambuch-audio-pilot engine/order/genre.schema.json (commit 5c75399,
// 1 Dec 2026). The engine re-checks every reading in its own code, so these must stay identical: if
// the engine's lists change, change them here in the same week (the home PC tells the office PC).

export const ENGINE_GENRES = [
  "drama",
  "comedy",
  "satire",
  "thriller",
  "mystery",
  "romance",
  "action",
  "horror",
  "fantasy",
  "scifi",
  "magical-realism",
  "dystopian",
  "historical",
  "folklore",
  "slice-of-life",
  "tragedy",
  "biographical",
  "children",
  "poetry",
  "inspirational",
  "devotional",
  "educational",
  "edutainment",
] as const;

export const ENGINE_TONES = ["gentle-smile", "laugh-out-loud", "warm", "sober", "gripping", "eerie", "tender", "uplifting"] as const;

// Who the story suits (its content), not who the writer says will listen (the questionnaire's
// children / young / adults / elders, which stays as it is).
export const ENGINE_AUDIENCES = ["children", "family", "adults"] as const;

export const ENGINE_MOMENTS = ["punchline", "reveal", "death", "twist", "climax", "other"] as const;

export type EngineGenre = (typeof ENGINE_GENRES)[number];
export type EngineTone = (typeof ENGINE_TONES)[number];
export type EngineAudience = (typeof ENGINE_AUDIENCES)[number];
export type EngineMoment = (typeof ENGINE_MOMENTS)[number];
