// LANE A: ground decals + pickup juice + hit feedback + boss intro (juice.js). Pure helpers, no DOM at load time.
// Boss intro: a 1.2 s cinematic when a stage boss spawns — the screen darkens slightly and the boss name
// shows in a banner with the kroj band (banner from fx.js, the band is a DOM element made here). The sim
// camera stays where it is; the banner is shorter than the 1.5 s the arena ring takes to grow, so the
// player is never hidden. Off under prefs.reduce and while the tab is hidden.
// Decal theme per dungeon deco, cap 80, oldest fade out over 8 s.
// Drawn into one cached offscreen layer (world coordinates, redrawn only when a decal is added or camera moves).
// Pickup streaks: short fading line from pickup to hero while it flies.
// Pop ring: small ring at collection point.
// Shockwave ring: expanding ring on level-up and boss spawn (2 frames of lighter screen).
// Hit flash: white silhouette per sprite (WeakMap cache), 80 ms, crit star-burst, stronger sparks on elite/boss.
// Low-HP pulse: red vignette at ~1.2 Hz under 25% HP, off under prefs.reduce.

import { banner } from './fx.js';   // the boss-intro banner reuses the fx.js DOM banner (lane A only calls it)

// boss intro constants
const BOSS_INTRO_MS = 1200;         // the cinematic: shorter than the 1.5 s the arena ring grows (shared/data.js ARENA.grow)
const BOSS_INTRO_DIM = 0.35;        // the darkest the screen gets at the middle of the cinematic (a slight darkening)

const DECO_THEME = {
  grass:  { fill: '#2d5e2b', ring: '#3d7a3a' },   // s1 meadow
  bones:  { fill: '#4a3a4a', ring: '#8a7a9a' },   // s2 crypt, r1 navia
  lava:   { fill: '#562f25', ring: '#e8502a' },   // s3 volcano
  forest: { fill: '#0a1a0a', ring: '#1a3a1a' },   // s4 black forest
  ruins:  { fill: '#1a1a1a', ring: '#3a3a3a' },   // s5 hill fort
  wheat:  { fill: '#2e2914', ring: '#403a1e' },   // s6 rye fields
  storm:  { fill: '#1e2338', ring: '#2e3550' },   // s7 thunder peak
  graves: { fill: '#1a1920', ring: '#2c2a34' },   // s8 forgotten graveyard
  peaks:  { fill: '#2e3c4a', ring: '#4a5a6a' },   // s9 sumava peaks
  peat:   { fill: '#22210f', ring: '#3b3a22' },   // m10 rasel peat bog
  skulls: { fill: '#1c1917', ring: '#2e2a26' },   // m11 sedlec ossuary
  snow:   { fill: '#3a4a58', ring: '#5a6e7e' },   // m12 krakonos blizzard
  castle: { fill: '#1e0c0c', ring: '#3a1a1a' },   // m13 houska hell gate
  rocks:  { fill: '#2c2722', ring: '#453c34' },   // m1 cave
  reeds:  { fill: '#2a3820', ring: '#3a4a2e' },   // m2 swamp
  ice:    { fill: '#627986', ring: '#79909b' },   // m3 glacier
  crystals:{ fill: '#1a0a0a', ring: '#3a2a1a' },  // m4 mine
  lake:   { fill: '#1a303c', ring: '#2a4a5a' },   // m5 rusalka lake
  hunt:   { fill: '#1a1828', ring: '#2c2a3e' },   // r2 wild hunt
};

const NEUTRAL = { fill: '#2a2a2a', ring: '#4a4a4a' };
const MAX_DECALS = 80;
const FADE_MS = 8000;

// pickup juice constants
const STREAK_LIFE = 300;
const POP_LIFE = 250;
const SHOCK_LIFE = 160;
const SHOCK_MAX_R = 180;

// hit feedback constants
const HIT_FLASH_MS = 80;
const CRIT_LIFE = 300;
const LOW_HP_THRESHOLD = 0.25;
const LOW_HP_PULSE_HZ = 1.2;

let decals = [];
let offscreen = null;
let offscreenSize = 0;
let lastCam = [0, 0];
let dirty = true;

let streaks = [];
let pops = [];
let dmgs = [];           // floating damage numbers
const DMG_LIFE = 700;
let shocks = [];

let critBursts = [];
let lowHpActive = false;
let lowHpHpRatio = 1;

// the running boss intro: when it started (0 = none). No camera easing is stored: the sim camera stays.
let bossIntroT0 = 0;

// Hit flashes per enemy id: the sim flags a hit for a couple of ticks, the client holds the white
// silhouette for HIT_FLASH_MS from the last flagged frame (off under prefs.reduce)
const hitFlashes = new Map();
const MAX_HIT_FLASHES = 24;

// White silhouette cache: sprite canvas -> white silhouette canvas
const silhouetteCache = new WeakMap();

function nowMs() {
  return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
}

function themeFor(deco) {
  return DECO_THEME[deco] || NEUTRAL;
}

function capDecals() {
  if (decals.length > MAX_DECALS) decals.splice(0, decals.length - MAX_DECALS);
}

function addDecal(x, y, deco, big = false) {
  const t = themeFor(deco);
  const now = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  decals.push({ x, y, t, big, t0: now });
  capDecals();
  dirty = true;
}

function addKillDecal(x, y, deco) {
  addDecal(x, y, deco, false);
}

function addBossDecal(x, y, deco) {
  addDecal(x, y, deco, true);
}

// --- pickup juice ---

function addStreak(x, y, hx, hy, col) {
  const now = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  streaks.push({ x, y, hx, hy, t0: now, col });
  if (streaks.length > 20) streaks.shift();
}

function addPop(x, y, col) {
  const now = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  pops.push({ x, y, t0: now, col });
  if (pops.length > 20) pops.shift();
}

// a damage number over an enemy: white = plain, orange = the weapon's type bonus, gold + bigger = critical, red = both
function addDmg(x, y, d, fl = 0, now = nowMs()) {
  if (!(d > 0)) return;
  dmgs.push({ x: x + (Math.random() - 0.5) * 8, y: y - 6, sx: x, sy: y, t0: now, last: now, d, fl });
  if (dmgs.length > 24) dmgs.shift();
}

// Stacking: a hit on the same spot (within 12 px) as a live number, at most 150 ms after the previous hit
// on it, adds to that number instead of starting a new one. The number keeps its colour bits (crit/type/
// element are OR-ed in) and stops merging after STACK_MAX_AGE so a long stream does not stay one number.
// Returns true when the hit was merged (no new number is needed).
const STACK_WINDOW = 150, STACK_RADIUS = 12, STACK_MAX_AGE = 900, STACK_BUMP_MS = 120;
function mergeDmg(x, y, d, fl = 0, now = nowMs()) {
  if (!(d > 0)) return false;
  for (let i = dmgs.length - 1; i >= 0; i--) {
    const p = dmgs[i];
    if (now - p.t0 >= STACK_MAX_AGE || now - p.last > STACK_WINDOW) continue;
    if (Math.abs(p.sx - x) > STACK_RADIUS || Math.abs(p.sy - y) > STACK_RADIUS) continue;
    p.d += d; p.fl |= fl; p.last = now; p.bump = now;
    return true;
  }
  return false;
}
// scale bump of a number that just grew: 1 + 0.3 at the merge, back to 1 over STACK_BUMP_MS.
// Off under reduced motion and gfx low (the number still grows, it just does not pulse).
function dmgBumpScale(p, now, prefs) {
  if (!p.bump || (prefs && (prefs.reduce || prefs.gfx === 'low'))) return 1;
  const k = Math.max(0, 1 - (now - p.bump) / STACK_BUMP_MS);
  return 1 + 0.3 * k;
}
const dmgText = (d) => d >= 10000 ? Math.round(d / 1000) + 'k' : d >= 1000 ? (d / 1000).toFixed(1) + 'k' : String(d);
function drawDmgs(ctx, camX, camY, now, prefs) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of dmgs) {
    const age = now - p.t0, k = age / DMG_LIFE;
    if (k >= 1) continue;
    const crit = p.fl & 2, bonus = p.fl & 1, px0 = crit ? 11 : (p.fl & 28) || bonus ? 9 : 8, px = Math.round(px0 * dmgBumpScale(p, now, prefs));
    const x = Math.round(p.x - camX), y = Math.round(p.y - camY - k * 16 - (k < 0.15 ? k * 20 : 3));
    ctx.font = `${px}px Jersey, 'Courier New', monospace`;
    ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    const s = dmgText(p.d);
    ctx.fillStyle = '#000'; ctx.fillText(s, x + 1, y + 1);
    const fl = p.fl;
    ctx.fillStyle = crit && bonus ? '#ff5a3c' : crit ? '#ffd23f' : fl & 8 ? '#7fe3ff' : fl & 4 ? '#e0324a' : fl & 16 ? '#7fe36a' : bonus ? '#ff9a3c' : '#ffffff'; ctx.fillText(s, x, y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

function addShock(x, y, big = false) {
  const now = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  shocks.push({ x, y, t0: now, big });
  if (shocks.length > 10) shocks.shift();
}

// --- hit feedback ---

// Get or create a white silhouette for a sprite canvas.
// Uses getImageData/putImageData on a small offscreen canvas.
function getWhiteSilhouette(spr) {
  if (!spr) return null;
  let sil = silhouetteCache.get(spr);
  if (sil) return sil;
  const w = spr.width, h = spr.height;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.drawImage(spr, 0, 0);
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] > 0) { d[i - 3] = 255; d[i - 2] = 255; d[i - 1] = 255; d[i] = 255; }
  }
  ctx.putImageData(im, 0, 0);
  silhouetteCache.set(spr, cv);
  return cv;
}

function addCritBurst(x, y, scale = 1) {
  critBursts.push({ x, y, t0: nowMs(), scale });
  if (critBursts.length > 10) critBursts.shift();
}

// One call per enemy per frame: note the sim flash flag (isHit), return the alpha to draw the white
// silhouette with (0 = no flash). kind: 1 normal, 2 elite, 3 boss (stronger spark scale).
function hitFlashState(id, isHit, kind = 1, now = nowMs(), reduce = false) {
  if (reduce) { hitFlashes.delete(id); return null; }
  if (isHit) {
    const h = hitFlashes.get(id);
    if (!h || h.kind < kind) hitFlashes.set(id, { t0: now, kind });
    else h.t0 = now;
    if (hitFlashes.size > MAX_HIT_FLASHES) hitFlashes.delete(hitFlashes.keys().next().value);
  }
  const h = hitFlashes.get(id);
  if (!h) return null;
  const a = hitFlashAlpha(now - h.t0);
  if (a <= 0) { hitFlashes.delete(id); return null; }
  return { a, kind: h.kind, age: now - h.t0 };
}

function hitFlashKind(id) {
  const h = hitFlashes.get(id);
  return h ? h.kind : 0;
}

// Spark pixels flying off an elite or boss hit, scaled by kind (2 elite, 3 boss)
function drawHitSparks(ctx, cx, cy, w, h, kind, age, alpha) {
  const n = kind >= 3 ? 8 : 5;
  const dist = (kind >= 3 ? Math.max(w, h) >> 1 : Math.max(w, h) >> 2) + Math.round(age * 0.12);
  const step = kind >= 3 ? 2 : 1;
  ctx.globalAlpha = alpha * 0.9;
  ctx.fillStyle = kind >= 3 ? '#ffd23f' : '#fff';
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * 6.2832 + age * 0.03;
    ctx.fillRect(Math.round(cx + Math.cos(ang) * dist), Math.round(cy + Math.sin(ang) * dist) - (h >> 1), step, step);
  }
  ctx.globalAlpha = 1;
}

function setLowHp(active, hpRatio = 1) {
  lowHpActive = active;
  lowHpHpRatio = hpRatio;
}

function hitFlashAlpha(age) {
  if (age >= HIT_FLASH_MS) return 0;
  return 1 - age / HIT_FLASH_MS;
}

function critAlpha(age) {
  if (age >= CRIT_LIFE) return 0;
  return 1 - age / CRIT_LIFE;
}

function streakAlpha(age) {
  if (age >= STREAK_LIFE) return 0;
  return 1 - age / STREAK_LIFE;
}

function popAlpha(age) {
  if (age >= POP_LIFE) return 0;
  return 1 - age / POP_LIFE;
}

function shockProgress(age) {
  if (age >= SHOCK_LIFE) return 1;
  return age / SHOCK_LIFE;
}

let lastBake = 0;   // fade alpha is baked, so refresh a still camera every 250 ms
function fadeAlpha(age) {
  if (age >= FADE_MS) return 0;
  return 1 - age / FADE_MS;
}

function ensureOffscreen(ctx, W, H) {
  const need = Math.max(W, H) * 2;
  if (!offscreen || offscreenSize < need) {
    offscreen = document.createElement('canvas');
    offscreen.width = offscreen.height = need;
    offscreenSize = need;
    dirty = true;
  }
  return offscreen;
}

function rebuildOffscreen(ctx, deco, camX, camY, W, H, now) {
  const cv = ensureOffscreen(ctx, W, H);
  const x = cv.getContext('2d');
  const half = cv.width >> 1;
  x.clearRect(half, half, W, H);   // only the part that is copied: the layer is far bigger than the view
  const t = now ?? (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  for (const d of decals) {
    const a = fadeAlpha(t - d.t0);
    if (a <= 0) continue;
    const px = half + d.x - camX;
    const py = half + d.y - camY;
    if (d.big) {
      x.globalAlpha = a * 0.6;
      x.fillStyle = d.t.ring;
      for (let r = 18; r <= 28; r += 2) {
        ring(x, px, py, r, d.t.ring, a * 0.6);
      }
    } else {
      x.globalAlpha = a;
      x.fillStyle = d.t.fill;
      disc(x, px, py, 4, d.t.fill, a);
      x.globalAlpha = a * 0.7;
      ring(x, px, py, 6, d.t.ring, a * 0.7);
    }
    x.globalAlpha = 1;
  }
  dirty = false;
  lastBake = t;
  lastCam[0] = camX;
  lastCam[1] = camY;
}

function disc(ctx, cx, cy, r, col, alpha = 1) {
  ctx.fillStyle = col; ctx.globalAlpha = alpha;
  for (let j = -r; j <= r; j++) {
    const hw = Math.floor(Math.sqrt(r * r - j * j));
    ctx.fillRect(cx - hw, cy + j, hw * 2 + 1, 1);
  }
  ctx.globalAlpha = 1;
}

function ring(ctx, cx, cy, r, col, alpha = 1) {
  ctx.fillStyle = col; ctx.globalAlpha = alpha;
  const n = Math.max(12, Math.round(r * 5));
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.2832;
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
  }
  ctx.globalAlpha = 1;
}

// Bresenham line for streak drawing (compatible with canvas stub)
function drawLine(ctx, x0, y0, x1, y1, col, alpha) {
  ctx.fillStyle = col; ctx.globalAlpha = alpha;
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (let n = 0; n < 500; n++) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
  ctx.globalAlpha = 1;
}

function drawDecals(ctx, camX, camY, W, H, deco, now) {
  // nothing on screen: no rebuild and no screen-sized copy of an empty canvas
  if (!decals.some((d) => d.x > camX - 30 && d.x < camX + W + 30 && d.y > camY - 30 && d.y < camY + H + 30)) { dirty = true; return; }
  if (dirty || camX !== lastCam[0] || camY !== lastCam[1] || now - lastBake > 250) {
    rebuildOffscreen(ctx, deco, camX, camY, W, H, now);
  }
  const cv = offscreen;
  if (!cv) return;
  const half = cv.width >> 1;
  ctx.drawImage(cv, half, half, W, H, 0, 0, W, H);
}

// --- pickup juice drawing ---

function drawStreaks(ctx, camX, camY, now) {
  for (const s of streaks) {
    const age = now - s.t0;
    const a = streakAlpha(age);
    if (a <= 0) continue;
    const x0 = s.x - camX, y0 = s.y - camY;
    const x1 = s.hx - camX, y1 = s.hy - camY;
    drawLine(ctx, x0, y0, x1, y1, s.col, a);
  }
}

function drawPops(ctx, camX, camY, now) {
  for (const p of pops) {
    const age = now - p.t0;
    const a = popAlpha(age);
    if (a <= 0) continue;
    const prog = age / POP_LIFE;
    const r = Math.round(4 + prog * 12);
    const px = p.x - camX, py = p.y - camY;
    ring(ctx, px, py, r, p.col, a);
  }
}

function drawShocks(ctx, camX, camY, now, W, H) {
  for (const sh of shocks) {
    const age = now - sh.t0;
    const prog = shockProgress(age);
    if (prog >= 1) continue;
    const r = Math.round(prog * SHOCK_MAX_R);
    const px = sh.x - camX, py = sh.y - camY;
    const alpha = sh.big ? 0.35 * (1 - prog) : 0.25 * (1 - prog);
    ring(ctx, px, py, r, '#fff', alpha);
    if (prog < 0.15) {                                       // 2 frames of lighter screen (screen space)
      ctx.globalAlpha = sh.big ? 0.12 : 0.08;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }
}

// --- hit feedback drawing ---

function drawCritBursts(ctx, camX, camY, now, prefs) {
  if (prefs && prefs.reduce) return;                       // crit star-burst off under reduce
  for (const cb of critBursts) {
    const age = now - cb.t0;
    const a = critAlpha(age);
    if (a <= 0) continue;
    const px = Math.round(cb.x - camX), py = Math.round(cb.y - camY);
    const prog = age / CRIT_LIFE;
    const maxR = Math.round(20 * (cb.scale || 1) * prog);   // stronger spark scale on elite and boss hits
    ctx.globalAlpha = a;
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * 6.2832 - Math.PI / 2;
      for (let k = 0; k <= maxR; k += 2) {
        const lx = Math.round(px + Math.cos(ang) * k);
        const ly = Math.round(py + Math.sin(ang) * k);
        ctx.fillRect(lx, ly, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
}

// Low-HP pulse: red vignette at the screen edges, pulsing at LOW_HP_PULSE_HZ, off under reduce
// (screen space: render.js calls this with an identity transform)
function drawLowHpPulse(ctx, W, H, now, prefs) {
  if (!lowHpActive || (prefs && prefs.reduce)) return;
  const hpRatio = lowHpHpRatio;
  if (hpRatio >= LOW_HP_THRESHOLD) return;
  const pulse = (Math.sin(now / 1000 * LOW_HP_PULSE_HZ * 6.2832) + 1) * 0.5;
  const alpha = pulse * (1 - hpRatio / LOW_HP_THRESHOLD) * 0.5;
  if (alpha <= 0) return;
  const bw = Math.max(6, Math.round(W / 8)), bh = Math.max(6, Math.round(H / 8));
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#ff3030';
  ctx.fillRect(0, 0, W, bh);
  ctx.fillRect(0, H - bh, W, bh);
  ctx.fillRect(0, 0, bw, H);
  ctx.fillRect(W - bw, 0, bw, H);
  ctx.globalAlpha = 1;
}

// --- boss intro (A4): the 1.2 s cinematic when a stage boss spawns ---

// The kroj band above the boss name: the same cross-stitch band the framed panels and the result title
// wear (style.css --kroj), as a DOM element made here with the styles inline (lane A may not edit style.css).
function krojBand() {
  const d = document.createElement('div');
  d.className = 'kroj-band';
  d.style.height = '8px';
  d.style.width = '60%';
  d.style.maxWidth = '220px';
  d.style.backgroundImage = 'var(--kroj)';
  d.style.backgroundRepeat = 'repeat-x';
  d.style.backgroundPosition = '0 0';
  d.style.backgroundSize = '16px 8px';
  d.style.imageRendering = 'pixelated';
  return d;
}

// The banner: the boss name over the play field with the kroj band on top, up for BOSS_INTRO_MS. The
// .bossintro class parks it at 24% from the top, well above the player the camera keeps centred, and it is
// gone before the arena ring finishes growing. Skipped under reduced motion. Returns the banner element.
export function bossIntro(name, sub = '', reduce = false, now = nowMs(), reuse = null) {
  if (reduce) { bossIntroT0 = 0; return null; }               // reduced motion: no cinematic at all
  bossIntroT0 = now;
  if (reuse) {                                                 // introFx already shows the name banner: only add the kroj band to it
    if (typeof reuse === 'object') reuse.prepend ? reuse.prepend(krojBand()) : reuse.append(krojBand());
    return reuse;
  }
  const lines = sub ? [[sub, 0], [name, 1]] : [[name, 1]];
  const el = banner(lines, BOSS_INTRO_MS);
  if (el) { el.prepend ? el.prepend(krojBand()) : el.append(krojBand()); }
  return el;
}

// The darkening over the cinematic: 0 at the edges, BOSS_INTRO_DIM in the middle, gone at BOSS_INTRO_MS.
function bossIntroDim(now) {
  if (!bossIntroT0 || now < bossIntroT0) return 0;
  const age = now - bossIntroT0;
  if (age >= BOSS_INTRO_MS) return 0;
  return Math.sin((age / BOSS_INTRO_MS) * Math.PI) * BOSS_INTRO_DIM;
}

// One full-screen wash of black per frame while the cinematic runs (screen space, like the low-HP strips).
// Off under reduce and while the tab is hidden.
export function drawBossIntro(ctx, W, H, now, prefs) {
  if (prefs && prefs.reduce) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  const a = bossIntroDim(now);
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

export function clearBossIntro() { bossIntroT0 = 0; }

export const bossIntroActive = () => bossIntroT0 > 0;

// Proc marks: a bleed, stun or heal hit (sim 'h' flags 4, 8, 16) gets a small pixel mark next to the hit.
// One mark per hit, priority bleed > stun > heal; the same kind at most once per PROC_GAP ms (bleed fires
// on every tick of a hit). Colours match the damage number's proc colour. No outlines.
const PROC_LIFE = { 4: 350, 8: 500, 16: 450 };
const PROC_COL = { 4: '#e0324a', 8: '#7fe3ff', 16: '#7fe36a' };
const PROC_GAP = 120;
const MAX_PROCS = 12;
let procs = [];
const lastProcAt = {};

function addProc(x, y, fl, now = nowMs()) {
  const kind = [4, 8, 16].find((b) => fl & b);
  if (!kind) return;
  if (now - (lastProcAt[kind] ?? -Infinity) < PROC_GAP) return;
  lastProcAt[kind] = now;
  procs.push({ x, y, kind, t0: now });
  if (procs.length > MAX_PROCS) procs.shift();
}

// the 2x2 pixel blocks of one proc at life fraction k (0..1), as [dx, dy] offsets from the spot
function procDots(kind, k) {
  if (kind === 4) return [[-4, -2 + k * 12], [3, 1 + k * 10]];                   // two drops falling
  if (kind === 8) {                                                               // three stars orbiting above
    const a = k * Math.PI * 4;
    return [0, 1, 2].map((i) => [Math.round(Math.cos(a + i * 2.094) * 9), Math.round(Math.sin(a + i * 2.094) * 4) - 14]);
  }
  const y = -14 * k;                                                              // a plus rising
  return [[0, y], [-2, y], [2, y], [0, y - 2], [0, y + 2]];
}

function getProcs() { return procs; }

function drawProcs(ctx, camX, camY, now) {
  for (const p of procs) {
    const k = (now - p.t0) / PROC_LIFE[p.kind];
    if (k >= 1 || k < 0) continue;
    ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    ctx.fillStyle = PROC_COL[p.kind];
    const bx = Math.round(p.x - camX), by = Math.round(p.y - camY);
    for (const [dx, dy] of procDots(p.kind, k)) ctx.fillRect(Math.round(bx + dx), Math.round(by + dy), 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawJuice(ctx, camX, camY, W, H, now, prefs) {
  if (prefs && (prefs.reduce || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) return;
  drawStreaks(ctx, camX, camY, now);
  drawPops(ctx, camX, camY, now);
  drawShocks(ctx, camX, camY, now, W, H);
  if (!prefs || prefs.dmg !== false) drawDmgs(ctx, camX, camY, now, prefs);
  drawProcs(ctx, camX, camY, now);
}

function drawHitFeedback(ctx, camX, camY, W, H, now, prefs) {
  drawCritBursts(ctx, camX, camY, now, prefs);
  drawLowHpPulse(ctx, W, H, now, prefs);
}

function pruneJuice(now) {
  let i = streaks.length;
  while (i--) if (now - streaks[i].t0 >= STREAK_LIFE) streaks.splice(i, 1);
  i = pops.length;
  while (i--) if (now - pops[i].t0 >= POP_LIFE) pops.splice(i, 1);
  i = shocks.length;
  while (i--) if (now - shocks[i].t0 >= SHOCK_LIFE) shocks.splice(i, 1);
  i = dmgs.length;
  while (i--) if (now - dmgs[i].t0 >= DMG_LIFE) dmgs.splice(i, 1);
  i = procs.length;
  while (i--) if (now - procs[i].t0 >= PROC_LIFE[procs[i].kind]) procs.splice(i, 1);
  i = critBursts.length;
  while (i--) if (now - critBursts[i].t0 >= CRIT_LIFE) critBursts.splice(i, 1);
  for (const [id, h] of hitFlashes) if (now - h.t0 >= HIT_FLASH_MS) hitFlashes.delete(id);
  if (bossIntroT0 && now - bossIntroT0 >= BOSS_INTRO_MS) bossIntroT0 = 0;
}

function clearDecals() {
  decals.length = 0;
  dirty = true;
}

function clearJuice() {
  streaks.length = 0;
  pops.length = 0;
  dmgs.length = 0;
  procs.length = 0;
  for (const k in lastProcAt) delete lastProcAt[k];
  shocks.length = 0;
  critBursts.length = 0;
  hitFlashes.clear();
  bossIntroT0 = 0;
}

function clearHitFeedback() {
  critBursts.length = 0;
  hitFlashes.clear();
}

// export arrays as getters so tests see current contents
export const getStreaks = () => streaks;
export const getPops = () => pops;
export const getDmgs = () => dmgs;
export const getShocks = () => shocks;
export const getCritBursts = () => critBursts;

export {
  themeFor, capDecals, fadeAlpha,
  addKillDecal, addBossDecal, drawDecals, clearDecals,
  MAX_DECALS, FADE_MS, decals,
  addStreak, addPop, addShock, addDmg, mergeDmg, dmgBumpScale, STACK_WINDOW, STACK_MAX_AGE,
  addProc, drawProcs, procDots, PROC_LIFE, PROC_GAP, MAX_PROCS, getProcs,
  drawJuice, pruneJuice, clearJuice,
  STREAK_LIFE, POP_LIFE, SHOCK_LIFE, SHOCK_MAX_R,
  // hit feedback
  getWhiteSilhouette, silhouetteCache,
  addCritBurst, setLowHp,
  hitFlashState, hitFlashKind, drawHitSparks, MAX_HIT_FLASHES,
  drawHitFeedback, clearHitFeedback,
  HIT_FLASH_MS, CRIT_LIFE, LOW_HP_THRESHOLD, LOW_HP_PULSE_HZ,
  hitFlashAlpha, critAlpha,
  // boss intro
  bossIntroDim, BOSS_INTRO_MS, BOSS_INTRO_DIM,
};