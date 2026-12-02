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
  // TODO(owner): confirm with the CA the TDS section and rate for these payments. Until then nothing is paid out.
  tdsPercentWithPan: null as number | null,
  tdsPercentWithoutPan: 20, // Income-tax Act s.206AA: 20% (or the section's rate, if higher) when no PAN is given
};
