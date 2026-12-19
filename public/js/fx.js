// LANE B of POLISH-PLAN.md: client-only effects (shake, particles, ground cracks, flash). No imports and
// no DOM at load time, so node can test the pure parts; prefers-reduced-motion kills shake, flash and
// darkening, particles and banners still show.
const RM = '(prefers-reduced-motion: reduce)';
import { CB_MODES } from './cb.js';
// client-only player prefs (set from main.js out of localStorage): shake scale 0..2, forced reduced motion,
// colour-blind bullet palette, haptics, auto-pause when the tab loses focus
import { DEFAULT_KEYS, DEFAULT_PAD, sanitizeKeys, sanitizePad, STICK_DEADZONE, clampDz } from './controls.js';
import { defaultHaptic } from './haptics.js';
import { FPS_CAPS, FPS_DEFAULT } from './frame-cap.js';
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const prefs = { ui: 1, shake: 1, dz: STICK_DEADZONE, reduce: false, cb: false, cbt: 'okabe', gfx: COARSE ? 'std' : 'hd', part: 'full', fps: FPS_DEFAULT, rscale: '1x', haptic: defaultHaptic(COARSE), lowHp: true, autoPause: true, dmg: true, wtrail: true, cdShow: false, offscreen: true, folk: true, hc: false, minimap: !COARSE, vsfx: 0.5, vmus: 1, vmaster: 1, hideMute: true, keys: { ...DEFAULT_KEYS }, pad: { ...DEFAULT_PAD } };
// stored prefs from localStorage → a clean prefs patch: shake clamped to 0..1 (0-100 %), booleans only,
// ui and gfx limited to their known values; anything else is dropped so the defaults stay in force
export function loadPrefs(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const num = Number(raw.shake);
  if (Number.isFinite(num)) out.shake = Math.min(1, Math.max(0, num));
  if (raw.dz !== undefined && raw.dz !== null && Number.isFinite(Number(raw.dz))) out.dz = clampDz(raw.dz);   // stick dead zone 4-30 %
  for (const k of ['vsfx', 'vmus', 'vmaster']) if (Number.isFinite(Number(raw[k])) && raw[k] !== null) out[k] = Math.min(1, Math.max(0, Number(raw[k])));
  for (const k of ['reduce', 'cb', 'haptic', 'autoPause', 'lowHp', 'dmg', 'cdShow', 'offscreen', 'minimap', 'folk', 'hc', 'hideMute', 'wtrail']) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  if ([1, 1.25, 1.5].includes(Number(raw.ui))) out.ui = Number(raw.ui);
  if (['low', 'std', 'hd'].includes(raw.gfx)) out.gfx = raw.gfx;
  if (FPS_CAPS.includes(raw.fps)) out.fps = raw.fps;   // frame-rate cap (frame-cap.js): unlimited or 30
  if (PARTS.includes(raw.part)) out.part = raw.part;   // square particle quality (Settings > Colours and graphics)
  if (CB_MODES.includes(raw.cbt)) out.cbt = raw.cbt;   // colour-blind palette type (cb.js); the on/off flag is cb above
  if (['auto', '1x', '2x'].includes(raw.rscale)) out.rscale = raw.rscale;   // render scale (render-scale.js resolves it)
  if (raw.keys && typeof raw.keys === 'object') out.keys = sanitizeKeys(raw.keys);   // key and pad bindings: controls.js checks each one
  if (raw.pad && typeof raw.pad === 'object') out.pad = sanitizePad(raw.pad);
  return out;
}
const reduced = () => prefs.reduce || globalThis.matchMedia?.(RM).matches === true;
const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const prng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------- shake: amplitude decays linearly to 0 over ms, a random direction every frame ----------
let shA = 0, shD = 0, shT = 0;
export function decay(amp, ms, dt) { return dt <= 0 ? amp : dt >= ms ? 0 : amp * (1 - dt / ms); }
export function shake(amp, ms) { shA = amp; shD = ms; shT = clock(); }
export function shakeOffset(now) {
  if (reduced() || !shD) return [0, 0];
  const a = decay(shA, shD, now - shT) * prefs.shake;
  if (a <= 0) { shD = 0; return [0, 0]; }
  const ang = Math.random() * 6.2832;
  return [Math.round(Math.cos(ang) * a), Math.round(Math.sin(ang) * a)];
}

// ---------- particles: square sprites flying out, gravity, fade; the list keeps the newest 200 ----------
const MAX_PARTICLES = 200;
const countP = (list) => { let n = 0; for (const f of list) if (f.k === 'p') n++; return n; };
// particle quality: 'full' = today's count, 'less' = half (at least 1), 'off' = none. Pure, node-testable.
export const PARTS = ['full', 'less', 'off'];
export function partCount(n, part) {
  if (part === 'off') return 0;
  return part === 'less' ? Math.max(1, Math.round(n / 2)) : n;
}
export function burst(list, x, y, o = {}) {
  const n = partCount(o.n || 8, prefs.part), col = o.col || '#fff', speed = o.speed || 40, life = o.life || 400, grav = o.grav || 0, size = o.size || 1;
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
const raf = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16));   // node has no rAF: the effects still have to run headless
let flashEl = null;
function ensureFlash() {
  if (flashEl) return flashEl;
  if (typeof document === 'undefined' || !document.body) return null;
  flashEl = document.createElement('div');
  flashEl.id = 'fxflash';
  flashEl.setAttribute('style', 'position:fixed;inset:0;pointer-events:none;opacity:0;');
  const host = document.querySelector('.play') || document.body;
  const hud = host.querySelector ? host.querySelector('.hud') : null;
  hud ? hud.before(flashEl) : host.append(flashEl);
  return flashEl;
}
export function flash(ms, col) {
  const el = ensureFlash(); if (!el || reduced()) return;
  el.style.transition = 'none'; el.style.animation = 'none';
  el.style.background = col;
  el.style.opacity = '1';
  raf(() => { el.style.transition = 'opacity ' + ms + 'ms linear'; el.style.opacity = '0'; });
}
// the same layer washed to black and back over ms (the CSS keyframes do the ramp, no JS timers)
export function darken(ms) {
  const el = ensureFlash(); if (!el || reduced()) return;
  el.style.transition = 'none'; el.style.animation = 'none'; void el.offsetWidth;   // restart the animation
  el.style.background = '#000';
  el.style.animation = 'fxdark ' + ms + 'ms ease-in-out';
}

// ---------- boss banners: a few DOM lines over the play field, gone when the animation ends ----------
export function banner(lines, ms, cls = '') {
  if (typeof document === 'undefined' || !document.body) return null;
  const host = document.querySelector('.play') || document.body;
  const el = document.createElement('div');
  el.className = 'bossintro' + (cls ? ' ' + cls : '');
  for (const [txt, big] of lines) { const l = document.createElement(big ? 'b' : 'small'); l.textContent = txt; el.append(l); }
  el.style.animationDuration = ms + 'ms';
  host.append(el);
  setTimeout(() => el.remove(), ms + 200);
  return el;
}

const CONFETTI_COL = ['#ff5a3a', '#ff8a2a', '#4aa8e8', '#6ad04a', '#ffd23f'];   // the five bullet colours, mirrored so fx.js needs no render.js import

// ---------- the boss lands: shake, dust, a crack in the ground, the dimming and the name banner ----------
export function introFx(list, x, y, k, n, name, tr) {
  const t0 = clock();
  shake(7, 1600);
  crack(list, x, y, t0);
  burst(list, x, y, { n: 28, col: '#8a7a6a', speed: 30, life: 900, grav: -60, size: 2 });   // dust rising
  darken(1800);
  return banner([[tr('boss') + ' ' + k + '/' + n, 0], [name || '', 1]], 2200);
}
// an ordinary kill pops a few grey bits, an elite a gold spray
export function killFx(list, x, y, elite) { burst(list, x, y, { n: elite ? 14 : 5, col: elite ? '#ffd23f' : '#ddd', speed: 40, life: 350, grav: 120 }); }
// the boss dies: a white flash, a shake, three rings, a mix of its colours and the gold fountain
export function bossDeathFx(list, x, y, final) {
  const t0 = clock();
  flash(140, '#fff');
  shake(9, 700);
  for (let i = 0; i < 3; i++) list.push({ k: 'r', x, y, r: 70, col: ['#fff', '#ffd23f', '#ff8a2a'][i], t: t0 + i * 120, d: 600 });
  for (const col of ['#fff', '#ffd23f', '#ff8a2a']) burst(list, x, y, { n: 16, col, speed: 90, grav: 160, life: 1100, size: 2 });
  burst(list, x, y, { n: 14, col: '#ffd23f', speed: 60, grav: 260, life: 1400, size: 2 });   // the gold fountain
  if (final) for (const col of CONFETTI_COL) burst(list, x, y, { n: 12, col, speed: 20, grav: 120, life: 2500, size: 2 });   // the dungeon is cleared
}