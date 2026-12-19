// Boss-death hitstop: the picture holds for a moment when a stage boss dies (game.js 'd' event).
// Render only: the sim, the juice clock and the HUD keep running. Off under reduced motion.
// Pure logic: node can test it.
export const HITSTOP_MS = 90;

// true while the frozen picture should stay on screen (skip the redraw)
// now: frame time, at: when the boss died (performance.now clock), reduce: prefs.reduce
export function hitStopHeld(now, at, reduce = false) {
  if (reduce || !at) return false;
  const dt = now - at;
  return dt >= 0 && dt < HITSTOP_MS;
}
