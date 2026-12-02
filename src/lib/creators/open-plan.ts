// Saathi's plan for an Open project (owner, 4 Dec 2026): the story episode by episode, each one a session of an hour
// or two, the next opening 24 hours after the last is sent, the whole within 3 months. Pure, shared by the server
// (which enforces it) and the page (which shows it). Rules: src/config/open-projects.ts.

import { OPEN_RULES } from "@/config/open-projects";

// From the home PC's presets: episodes as lists of scene numbers (its mood-map segments, 1-based). No episodes given:
// the whole story is one episode of all its scenes (scenes = null: any scene number).
export type EpisodeDef = { title?: string; scenes: number[] | null; minutes?: number | null };
export type EpisodePlan = {
  n: number;
  title: string;
  scenes: number[] | null;
  minutes: number | null;
  state: "sent" | "open" | "locked" | "waiting"; // waiting: the one before isn't sent yet
  sentAt: string | null;
  opensAt: string | null; // when a locked episode opens
};
export type Plan = { episodes: EpisodePlan[]; finishBy: string; days: number; sessionHours: string; allSent: boolean };

const HOUR = 3600_000;

export function episodeDefs(presets: { episodes?: { title?: string; scenes?: number[]; minutes?: number }[]; segments?: unknown[] } | null | undefined, minutes: number | null): EpisodeDef[] {
  const eps = Array.isArray(presets?.episodes) ? presets!.episodes! : [];
  const clean = eps
    .map((e) => ({ title: typeof e.title === "string" ? e.title : undefined, scenes: Array.isArray(e.scenes) ? e.scenes.map(Number).filter((x) => Number.isInteger(x) && x >= 1 && x <= 60) : null, minutes: typeof e.minutes === "number" ? e.minutes : null }))
    .filter((e) => e.scenes === null || e.scenes.length);
  if (clean.length) return clean;
  const segs = Array.isArray(presets?.segments) ? presets!.segments!.length : 0;
  return [{ scenes: segs ? Array.from({ length: segs }, (_, i) => i + 1) : null, minutes }];
}

export function makePlan(defs: EpisodeDef[], claimedAt: string, sent: Record<string, string>, now = Date.now()): Plan {
  const episodes: EpisodePlan[] = defs.map((d, i) => ({
    n: i + 1,
    title: d.title || (defs.length === 1 ? "The whole story" : `Episode ${i + 1}`),
    scenes: d.scenes,
    minutes: d.minutes ?? null,
    state: "waiting",
    sentAt: sent[String(i + 1)] ?? null,
    opensAt: null,
  }));
  for (const e of episodes) {
    if (e.sentAt) {
      e.state = "sent";
      continue;
    }
    const before = episodes[e.n - 2];
    if (!before) e.state = "open";
    else if (before.sentAt) {
      const opens = Date.parse(before.sentAt) + OPEN_RULES.episodeLockHours * HOUR;
      e.state = now >= opens ? "open" : "locked";
      e.opensAt = new Date(opens).toISOString();
    }
  }
  const finish = new Date(claimedAt);
  finish.setMonth(finish.getMonth() + OPEN_RULES.finishMonths);
  return { episodes, finishBy: finish.toISOString(), days: episodes.length, sessionHours: OPEN_RULES.sessionHours, allSent: episodes.every((e) => e.state === "sent") };
}

// The episode a scene belongs to (null scenes: the episode takes any scene).
export const episodeOfScene = (plan: Plan, scene: number) => plan.episodes.find((e) => (e.scenes ? e.scenes.includes(scene) : true)) ?? null;
