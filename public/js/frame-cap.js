// Frame-rate cap (Settings > Display): 'max' draws every frame, '30' draws about 30 a second. Client only,
// no imports and no DOM, so node can test it. The sim keeps running every frame; only the draw is skipped.
export const FPS_CAPS = ['max', '30'];
export const FPS_DEFAULT = 'max';
const FRAME_30 = 1000 / 30;
const SLACK = 4;   // ms: 60 Hz rAF gaps jitter by a little, so a 33 ms step must not drop every other frame

// is a draw due at `now`, given the time of the last draw (undefined before the first one)?
export function frameDue(now, last, cap) {
  if (cap !== '30') return true;
  if (!Number.isFinite(last)) return true;
  return now - last >= FRAME_30 - SLACK;
}
