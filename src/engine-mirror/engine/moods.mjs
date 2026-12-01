// 20 Nov 2026: performed narration (the user's rule for the remaining Ramayana chapters).
// One preset per mood: the English audio tags, stability and speed sent with each
// segment, and the silence put AFTER a segment of that mood when segments are joined.
// The narrator voice never changes. Lower stability = more performance, more risk to
// the Gujarati, so it is used only for the big moods.
export const MOODS = {
  NORMAL:     { tag: "[storytelling]",                 stability: 0.5,  speed: 1.0,  gapAfter: 0.3 },
  FAST:       { tag: "[urgent, fast-paced, breathless]", stability: 0.4, speed: 1.1,  gapAfter: 0.3 },
  WHISPER:    { tag: "[whispers]",                     stability: 0.4,  speed: 0.95, gapAfter: 0.5 },
  SORROW:     { tag: "[sad, slow, heavy]",             stability: 0.4,  speed: 0.88, gapAfter: 0.8 },
  AGONY:      { tag: "[crying, broken voice]",         stability: 0.4,  speed: 0.85, gapAfter: 2.0 },
  TRIUMPH:    { tag: "[excited, triumphant, loud]",    stability: 0.4,  speed: 1.05, gapAfter: 0.6 },
  REFLECTIVE: { tag: "[warm, thoughtful]",             stability: 0.5,  speed: 0.92, gapAfter: 0.6 },
  // Jaydeep, 28 Nov 2026: "when you narrate some profound history piece, you must carry with heavy slow baritone voice
  // and let bg swell after it and sfx should play a part also" (docs/narration.md). The swell and the sound are the
  // direction's holds and cues after the line.
  PROFOUND:   { tag: "[deep, slow, grave, resonant]",  stability: 0.5,  speed: 0.85, gapAfter: 1.0 },
};
// Extra silence rules when joining (seconds): before a revelation 0.8–1.2, after a death or
// great grief 1.5–2.5. Set per segment in the mood map ("pause" before / "hold" after).
