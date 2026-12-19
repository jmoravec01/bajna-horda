// Hitstop: the picture holds for a moment when a stage boss dies (90 ms) or an elite / mini-boss dies (50 ms).
// game.js 'd' event: v[3] === 2 boss, v[3] === 1 elite or mini-boss. Render only: the sim, the juice clock
// and the HUD keep running. Off under reduced motion. Pure logic: node can test it.
export const HITSTOP_MS = 90;
export const ELITE_HITSTOP_MS = 50;

// true while the frozen picture should stay on screen (skip the redraw)
// now: frame time, at: when the death happened (performance.now clock), reduce: prefs.reduce,
// ms: hold length (default HITSTOP_MS, the boss hold)
export function hitStopHeld(now, at, reduce = false, ms = HITSTOP_MS) {
  if (reduce || !at) return false;
  const dt = now - at;
  return dt >= 0 && dt < ms;
}
