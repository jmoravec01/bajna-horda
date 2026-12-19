// Title scene (IMPROVEMENT-LIST C2, slice 1): the heroes stand around a small pixel campfire on the title screen.
// The flame is procedural (no sheet to load), 16x20 px, drawn about 12 times a second; reduced motion draws one frame.
// The time of day (night / dusk / day) comes from the local clock and only tints the glow behind the fire.
// flameFrame is pure (tested in node); startCamp is the DOM part and stops itself when the title screen goes away.
import { prefs } from './fx.js';

export const CAMP_W = 16, CAMP_H = 20;
// palette index 0 = empty (transparent), 1..4 = dark red, orange, yellow, white-hot (inner tip)
export const CAMP_PAL = ['', '#7a1d12', '#f2662a', '#ffd23f', '#fff6d0'];

// the flame at time t (ms): an array of CAMP_W*CAMP_H palette indices, row-major from the top
export function flameFrame(t = 0, w = CAMP_W, h = CAMP_H) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const heat = y / (h - 1);                                 // 0 at the top, 1 at the logs
    for (let x = 0; x < w; x++) {
      const wave = 0.32 * Math.sin(x * 1.7 + t * 0.011 + y * 0.6) + 0.2 * Math.sin(x * 3.1 - t * 0.017 - y * 0.4);
      const edge = Math.abs(x - (w - 1) / 2) / ((w - 1) / 2);   // the flame narrows towards its top
      const v = heat * 1.05 + wave - edge * 0.45 * (1 - heat * 0.5);
      out[y * w + x] = v > 0.95 ? 4 : v > 0.7 ? 3 : v > 0.42 ? 2 : v > 0.18 ? 1 : 0;
    }
  }
  return out;
}

// the glow class for a local hour: night 21-04, dusk 17-20, day otherwise
export const timeOfDay = (hour) => (hour >= 21 || hour < 5 ? 'night' : hour >= 17 ? 'dusk' : 'day');

const RM = '(prefers-reduced-motion: reduce)';
const still = () => prefs.reduce || globalThis.matchMedia?.(RM).matches === true;

// paints the flame into the scene's canvas (called from the title screen after it is rendered)
export function startCamp(root, now = () => Date.now(), frozen = false) {
  const cv = root?.querySelector?.('.camp canvas.fire');
  if (!cv) return;
  cv.width = CAMP_W; cv.height = CAMP_H;
  const x = cv.getContext('2d');
  x.imageSmoothingEnabled = false;
  const draw = (t) => {
    const f = flameFrame(t), img = x.createImageData(CAMP_W, CAMP_H), d = img.data;
    for (let i = 0; i < f.length; i++) {
      const c = CAMP_PAL[f[i]];
      if (!c) continue;
      const r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
      d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
    }
    x.clearRect(0, 0, CAMP_W, CAMP_H);
    x.putImageData(img, 0, 0);
  };
  draw(0);
  if (frozen || still()) return;                              // reduced motion (or a frozen scene): the frame stays
  const tick = () => {
    if (!cv.isConnected) return;                              // the title screen is gone: stop
    draw(now());
    setTimeout(tick, 85);
  };
  setTimeout(tick, 85);
}
