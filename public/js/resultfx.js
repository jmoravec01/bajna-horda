// The result screen's effects (client only, no data beyond the result object). A win gets confetti and an achievement-style
// burst (the level-up sheet, baked without text) over the card for about three seconds. A loss gets no particles: the
// screen only settles into a dimmer, desaturated look over 1.6 s. Both are off under reduced motion (the pixel gate).
import { Pool, loadPixelFx, fxAllowed, fxPool } from './pixelfx.js';

const CONFETTI_MS = 1600, CONFETTI_GAP = 110, SPAN = 3200;

// what to show on a win, as a plan: [{ at (ms from the start), key, x, y }] in the canvas's half-scale pixels; a loss has none
export function resultPlan(cleared, w, h, rnd = Math.random) {
  if (!cleared) return [];
  const items = [{ at: 0, key: 'level-up', x: w / 2, y: h * 0.3 }];
  for (let at = 0; at < CONFETTI_MS; at += CONFETTI_GAP) items.push({ at, key: 'confetti', x: rnd() * w, y: rnd() * h * 0.5 });
  return items;
}

// root: the result screen's element; the effects go on top of it, pointer events pass through
export function resultFx(root, cleared) {
  if (!root || !fxAllowed()) return;
  if (!cleared) {
    root.style.transition = 'filter 1.6s ease';
    requestAnimationFrame(() => { root.style.filter = 'saturate(0.5) brightness(0.8)'; });
    return;
  }
  const cv = document.createElement('canvas');
  cv.className = 'resultfx';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated;z-index:5';
  if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
  cv.width = Math.max(1, Math.ceil(root.clientWidth / 2)); cv.height = Math.max(1, Math.ceil(root.clientHeight / 2));
  root.append(cv);
  const ctx = cv.getContext('2d');
  loadPixelFx().then(() => {
    const plan = resultPlan(true, cv.width, cv.height), pool = new Pool({ defs: fxPool.defs, sheets: fxPool.sheets });
    const t0 = performance.now();
    let next = 0;
    const frame = (now) => {
      if (!cv.isConnected) return;
      const age = now - t0;
      while (next < plan.length && plan[next].at <= age) { const it = plan[next++]; pool.spawn(it.key, it.x, it.y, now); }
      ctx.clearRect(0, 0, cv.width, cv.height);
      pool.draw(ctx, now, (x) => x, (y) => y);
      if (age < SPAN || pool.list.length) requestAnimationFrame(frame); else cv.remove();
    };
    requestAnimationFrame(frame);
  }).catch(() => cv.remove());
}
