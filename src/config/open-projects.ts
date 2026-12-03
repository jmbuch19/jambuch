// Open projects: every promise and limit in ONE place (owner's decisions, 2–4 Dec 2026). The terms page, the
// welcome screen, Saathi's plan and the checks all read from here, so they can never disagree. Changing a promise
// here changes what directors are told: raise OPEN_TERMS_VERSION in src/lib/creators/open-projects.ts as well.

export const OPEN_RULES = {
  startDays: 14, // to send a first part, or the project goes back to the board
  finishMonths: 3, // the whole story, at the director's own pace
  episodeLockHours: 24, // after an episode is sent, the next one opens this much later
  sessionHours: "1–2", // what one episode usually takes, in plain words
  takesPerScene: 3,
  changeRoundsPerEpisode: 1,
  repaintsPerProject: 3, // pictures repainted at the director's request
  // Pictures: option A (owner, 4 Dec 2026): the episodes are made with voice, music, sound and a cover; the scene
  // pictures for the whole story are painted once at the end, reusing the approved character paintings.
  picturesAtTheEnd: true,
};

export const OPEN_REWARDS = {
  voucherInr: 500, // off the director's own story in our paid studio, after their project is published
  clips: 3, // 30-second clips with their name, for WhatsApp and Instagram
  earlyAccessHours: 24, // first pick of new projects for directors who have finished one
};

// 15% of the YouTube income of every version that uses the director's work (the first video and any later full,
// illustrated, AI-clip or film version), for 3 years from its publishing, paid each quarter once it reaches ₹500.
// Subject to TDS; a PAN is needed (without one the law asks for a higher deduction).
export const INCOME_SHARE = {
  percent: 15,
  years: 3,
  payout: "quarter" as const,
  minPayoutInr: 500,
  // TDS on professional fees to a resident individual, FY 2026-27 (owner, 3 Dec 2026): none while this financial
  // year's payments to the person stay at or under ₹50,000; once they exceed it, 10% on the entire year's amount
  // (earlier quarters' TDS is caught up in the quarter that crosses). Without a PAN: 20% on every payment.
  // Confirmed by the CA, 3 Dec 2026 (rate, threshold, catch-up and the no-PAN rate).
  tdsPercentWithPan: 10 as number | null,
  tdsThresholdPerYearInr: 50_000,
  tdsPercentWithoutPan: 20,
};

// The credits Open projects may use each month, out of the ElevenLabs plan (owner, 4 Dec 2026: guard the daily and
// monthly limits). Each project sets aside its estimate (the home PC's presets.credit_estimate) when it is picked;
// when a month is full, the project is made the next month, and the director is told which month.
export const OPEN_POOL = {
  monthlyCredits: 100_000, // about 4 projects a month under option A
  defaultEstimate: 25_000, // when the home PC hasn't sent an estimate
  overrunPercent: 15, // a project may use this much over its estimate before the owner is asked
};

// Fair shares between people (suggested 4 Dec 2026; change here).
export const OPEN_PERSON = {
  newProjectsPerMonth: 1, // free projects a person may pick in a calendar month (India time)
  lapsesBeforePause: 2, // claims picked and never started, within lapseWindowDays…
  lapseWindowDays: 90,
  pauseDays: 60, // …mean a pause before picking again
  checksPerDay: 20, // recordings Saathi checks for one person in a day
};
