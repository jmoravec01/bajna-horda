// The result screen's numbers (client only, pure): the count-up easing of coins and kills, and the 'new best' test.
// main.js reads these; the tests call them directly.

// a run's time is a new personal best when the run cleared, the run counts for records (not a custom or debug run),
// there is a record of this dungeon, and this run's time is not slower than it (the profile is saved before the result)
export function isNewBest({ time, cleared, best, record }) {
  return !!record && !!cleared && best != null && time <= best;
}

// ease-out cubic over p in [0, 1] (clamped): fast at first, settling on the final value
export function easeOutCubic(p) {
  const x = Math.min(1, Math.max(0, p));
  return 1 - Math.pow(1 - x, 3);
}

// the displayed whole number at `elapsed` ms of a count-up to `to` over `dur` ms (never past `to`, 0 before the start)
export function countAt(to, elapsed, dur = 900) {
  const target = Math.max(0, Math.round(to));
  if (!(dur > 0) || elapsed >= dur) return target;
  return Math.round(target * easeOutCubic(Math.max(0, elapsed) / dur));
}

// the toasts for freshly unlocked achievements: up to two say their names, more become one summary so they do not cover the result screen
export function achToastTexts(ids, list, label, name) {
  const a = ids.map((id) => list.find((x) => x.id === id)).filter(Boolean);
  return a.length > 2 ? [`🏆 ${label}: ${a.length}× · +${a.reduce((s, x) => s + x.coins, 0)}`] : a.map((x) => `🏆 ${label}: ${name(x)} · +${x.coins}`);
}
