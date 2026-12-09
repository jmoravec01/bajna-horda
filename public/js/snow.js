// Menu background: slow snowflakes on a fixed canvas behind the UI. Idle during a run, in a hidden tab or with reduced motion / low graphics.
import { prefs } from './fx.js';
const cv = document.createElement('canvas');
cv.id = 'snow'; document.body.prepend(cv);
const x = cv.getContext('2d');
let flakes = [], last = 0;
const spawn = (W, H, top) => ({ x: Math.random() * W, y: top ? -8 : Math.random() * H, r: 1 + Math.random() * 2.2, v: 14 + Math.random() * 26, ph: Math.random() * 6.28, a: 0.35 + Math.random() * 0.5 });
function frame(now) {
  requestAnimationFrame(frame);
  const off = document.querySelector('.play') || document.hidden || prefs.gfx === 'low' || prefs.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (off) { if (last) { x.clearRect(0, 0, cv.width, cv.height); last = 0; } return; }
  const W = (cv.width = innerWidth), H = (cv.height = innerHeight), dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
  const n = Math.round(Math.min(90, W * H / 9000));
  while (flakes.length < n) flakes.push(spawn(W, H, false));
  flakes.length = n;
  for (const f of flakes) {
    f.y += f.v * dt; f.ph += dt; f.x += Math.sin(f.ph) * 12 * dt;
    if (f.y > H + 8) Object.assign(f, spawn(W, H, true));
    x.globalAlpha = f.a; x.fillStyle = '#fff';
    const s = Math.round(f.r);                                   // square pixel flakes, to match the art; the bigger ones get a cross
    x.fillRect(Math.round(f.x), Math.round(f.y), s, s);
    if (s >= 3) { x.fillRect(Math.round(f.x) - 1, Math.round(f.y) + 1, 5, 1); x.fillRect(Math.round(f.x) + 1, Math.round(f.y) - 1, 1, 5); }
  }
}
requestAnimationFrame(frame);
