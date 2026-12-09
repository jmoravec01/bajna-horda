// Menu background: a pixel night scene (sky bands, moon, three pine ridges) with twinkling stars and falling snow, on a fixed canvas behind the UI.
// Idle during a run or in a hidden tab; static (no snow, no twinkle) with reduced motion or low graphics.
import { prefs } from './fx.js';
const cv = document.createElement('canvas');
cv.id = 'snow'; document.body.prepend(cv);
const x = cv.getContext('2d');
const S = 4;                                                     // screen pixels per art pixel
let flakes = [], stars = [], scene = null, sw = 0, sh = 0, last = 0, still = false;

function rng(seed) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; }

function build(W, H) {                                           // sky + moon + ridges, drawn once at low resolution then scaled up without smoothing
  const w = Math.ceil(W / S), h = Math.ceil(H / S), r = rng(7);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const lerp = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - k) + parseInt(b.substr(i, 2), 16) * k).toString(16).padStart(2, '0')).join('');
  const N = 16;                                                  // 16 colour bands from deep night to a violet horizon glow
  for (let i = 0; i < N; i++) { g.fillStyle = lerp('#0c0818', '#52305f', i / (N - 1)); g.fillRect(0, Math.floor(h * i / N), w, Math.ceil(h / N) + 1); }
  stars = [];
  for (let i = 0; i < Math.round(w * h / 260); i++) stars.push({ x: Math.floor(r() * w), y: Math.floor(r() * h * 0.6), ph: r() * 6.28, b: r() < 0.15 });
  const mx = Math.floor(w * 0.84), my = Math.floor(h * 0.1), mr = Math.max(5, Math.floor(Math.min(w, h) * 0.07));
  g.fillStyle = '#3a2a5e'; g.beginPath(); g.arc(mx, my, mr + 3, 0, 6.3); g.fill();               // halo
  g.fillStyle = '#4a356e'; g.beginPath(); g.arc(mx, my, mr + 1, 0, 6.3); g.fill();
  g.fillStyle = '#f1e6c8'; g.beginPath(); g.arc(mx, my, mr, 0, 6.3); g.fill();
  g.fillStyle = '#d9cba6'; for (const [dx, dy, d] of [[-2, -1, 2], [1, 2, 2], [2, -2, 1]]) g.fillRect(mx + dx, my + dy, d, d);   // craters
  const ridge = (base, hmin, hmax, col, light) => {              // one row of pines on a rolling ground line
    const gy = px => base + Math.round(Math.sin(px / 23 + base) * 2);
    for (let px = 0; px < w; px++) { g.fillStyle = col; g.fillRect(px, gy(px), 1, h - gy(px)); }
    for (let px = -3; px < w + 3;) {
      const th = hmin + Math.floor(r() * (hmax - hmin)), tw = Math.max(3, Math.floor(th * 0.42)), y0 = gy(px);
      for (let k = 0; k < th; k++) {                             // triangle of widening rows
        const rw = 1 + Math.floor(k * tw / th) * 2;
        g.fillStyle = col; g.fillRect(px - (rw >> 1), y0 - th + k, rw, 1);
        if (k % 3 === 1) { g.fillStyle = light; g.fillRect(px - (rw >> 1), y0 - th + k, 1, 1); }   // faint moon-lit left edge
      }
      px += Math.max(3, Math.floor(tw * (0.7 + r() * 0.5)));
    }
  };
  ridge(Math.floor(h * 0.62), 8, 16, '#1a112e', '#2a1f4a');
  ridge(Math.floor(h * 0.74), 10, 22, '#110a21', '#1c1436');
  ridge(Math.floor(h * 0.88), 14, 30, '#09050f', '#120c22');
  scene = c; sw = W; sh = H;
}

const spawn = (W, H, top) => ({ x: Math.random() * W, y: top ? -8 : Math.random() * H, r: 1 + Math.random() * 2.2, v: 14 + Math.random() * 26, ph: Math.random() * 6.28, a: 0.35 + Math.random() * 0.5 });

function frame(now) {
  requestAnimationFrame(frame);
  const off = document.querySelector('.play') || document.hidden;
  if (off) { if (last) { x.clearRect(0, 0, cv.width, cv.height); last = 0; still = false; } return; }
  const calm = prefs.gfx === 'low' || prefs.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = innerWidth, H = innerHeight;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; scene = null; still = false; }
  if (calm && still) return;                                    // static picture already on screen
  if (!scene || sw !== W || sh !== H) build(W, H);
  const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
  x.imageSmoothingEnabled = false;
  x.drawImage(scene, 0, 0, scene.width * S, scene.height * S);
  const t = now / 1000;
  for (const s of stars) {
    x.globalAlpha = calm ? 0.7 : 0.45 + 0.45 * Math.sin(t * 1.3 + s.ph); x.fillStyle = s.b ? '#fff6d8' : '#cfc3ee';
    x.fillRect(s.x * S, s.y * S, s.b ? S : S - 1, s.b ? S : S - 1);
  }
  if (calm) { x.globalAlpha = 1; still = true; return; }
  const n = Math.round(Math.min(90, W * H / 9000));
  while (flakes.length < n) flakes.push(spawn(W, H, false));
  flakes.length = n;
  for (const f of flakes) {
    f.y += f.v * dt; f.ph += dt; f.x += Math.sin(f.ph) * 12 * dt;
    if (f.y > H + 8) Object.assign(f, spawn(W, H, true));
    x.globalAlpha = f.a; x.fillStyle = '#fff';
    const s = Math.round(f.r);                                   // square pixel flakes; the bigger ones get a cross
    x.fillRect(Math.round(f.x), Math.round(f.y), s, s);
    if (s >= 3) { x.fillRect(Math.round(f.x) - 1, Math.round(f.y) + 1, 5, 1); x.fillRect(Math.round(f.x) + 1, Math.round(f.y) - 1, 1, 5); }
  }
  x.globalAlpha = 1;
}
requestAnimationFrame(frame);
