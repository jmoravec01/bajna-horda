// LANE B of POLISH-PLAN.md: client-only effects (shake, particles, ground cracks, flash). No imports and
// no DOM at load time, so node can test the pure parts; prefers-reduced-motion kills shake, flash and
// darkening, particles and banners still show.
const RM = '(prefers-reduced-motion: reduce)';
const reduced = () => globalThis.matchMedia?.(RM).matches === true;
const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const prng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------- shake: amplitude decays linearly to 0 over ms, a random direction every frame ----------
let shA = 0, shD = 0, shT = 0;
export function decay(amp, ms, dt) { return dt <= 0 ? amp : dt >= ms ? 0 : amp * (1 - dt / ms); }
export function shake(amp, ms) { shA = amp; shD = ms; shT = clock(); }
export function shakeOffset(now) {
  if (reduced() || !shD) return [0, 0];
  const a = decay(shA, shD, now - shT);
  if (a <= 0) { shD = 0; return [0, 0]; }
  const ang = Math.random() * 6.2832;
  return [Math.round(Math.cos(ang) * a), Math.round(Math.sin(ang) * a)];
}

// ---------- particles: square sprites flying out, gravity, fade; the list keeps the newest 200 ----------
const MAX_PARTICLES = 200;
const countP = (list) => { let n = 0; for (const f of list) if (f.k === 'p') n++; return n; };
export function burst(list, x, y, o = {}) {
  const n = o.n || 8, col = o.col || '#fff', speed = o.speed || 40, life = o.life || 400, grav = o.grav || 0, size = o.size || 1;
  const t = clock();
  for (let i = 0; i < n; i++) {
    if (countP(list) >= MAX_PARTICLES) list.splice(list.findIndex((f) => f.k === 'p'), 1);   // at the cap the oldest goes
    const a = Math.random() * 6.2832, sp = speed * (0.4 + Math.random() * 0.6);
    list.push({ k: 'p', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t, d: life, col, g: grav, s: size });
  }
}
export function drawParticle(ctx, f, now, sx, sy) {
  const tt = (now - f.t) / 1000;
  if (tt < 0 || tt >= f.d / 1000) return;
  const x = Math.round(sx(f.x + f.vx * tt)), y = Math.round(sy(f.y + f.vy * tt + 0.5 * f.g * tt * tt));
  ctx.globalAlpha = Math.max(0, 1 - tt / (f.d / 1000));
  ctx.fillStyle = f.col || '#fff';
  ctx.fillRect(x, y, f.s || 1, f.s || 1);
  ctx.globalAlpha = 1;
}

// ---------- ground cracks: 8 jagged lines 18..60 px out, deterministic from the seed ----------
export function crackLines(seed) {
  const rnd = prng(seed), out = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.2832 + (rnd() - 0.5) * 0.4, len = 18 + rnd() * 42;
    const pts = [[0, 0]];
    let x = 0, y = 0, left = len;
    while (left > 4) {
      const step = Math.min(left, 5 + rnd() * 9), ja = a + (rnd() - 0.5) * 0.6;
      x += Math.cos(ja) * step; y += Math.sin(ja) * step; left -= step;
      pts.push([Math.round(x), Math.round(y)]);
    }
    pts.push([Math.round(Math.cos(a) * len), Math.round(Math.sin(a) * len)]);   // the tip sits exactly len out
    out.push(pts);
  }
  return out;
}
export function crack(list, x, y, now, seed = (Math.random() * 2 ** 31) | 0) { list.push({ k: 'crack', x, y, t: now, d: 4500, seed }); }
export function drawCrack(ctx, f, now, sx, sy) {
  const e = now - f.t;
  if (e < 0 || e >= f.d) return;
  ctx.globalAlpha = e < 300 ? e / 300 : e > f.d - 1000 ? (f.d - e) / 1000 : 1;   // fades in, then out over the last second
  ctx.fillStyle = '#120a0a';
  for (const ln of crackLines(f.seed)) for (let i = 1; i < ln.length; i++) {
    const [x0, y0] = ln[i - 1], [x1, y1] = ln[i], steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= steps; k++) ctx.fillRect(sx(f.x + x0 + ((x1 - x0) * k) / steps), sy(f.y + y0 + ((y1 - y0) * k) / steps), 1, 1);
  }
  ctx.globalAlpha = 1;
}

// ---------- flash: one full-screen div, created on first use, above the canvas and below the HUD ----------
let flashEl = null;
export function flash(ms, col) {
  if (reduced() || typeof document === 'undefined' || !document.body) return;
  if (!flashEl) {
    flashEl = document.createElement('div');
    flashEl.id = 'fxflash';
    flashEl.setAttribute('style', 'position:fixed;inset:0;pointer-events:none;opacity:0;');
    const host = document.querySelector('.play') || document.body;
    const hud = host.querySelector('.hud');
    hud ? hud.before(flashEl) : host.append(flashEl);
  }
  flashEl.style.transition = 'none';
  flashEl.style.background = col;
  flashEl.style.opacity = '1';
  requestAnimationFrame(() => { flashEl.style.transition = 'opacity ' + ms + 'ms linear'; flashEl.style.opacity = '0'; });
}