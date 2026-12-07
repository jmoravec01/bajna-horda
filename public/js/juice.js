// LANE A: ground decals + pickup juice (juice.js). Pure helpers, no DOM at load time.
// Decal theme per dungeon deco, cap 80, oldest fade out over 8 s.
// Drawn into one cached offscreen layer (world coordinates, redrawn only when a decal is added or camera moves).
// Pickup streaks: short fading line from pickup to hero while it flies.
// Pop ring: small ring at collection point.
// Shockwave ring: expanding ring on level-up and boss spawn (2 frames of lighter screen).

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
  peat:   { fill: '#22210f', ring: '#3b3a22' },   // s10 rasel peat bog
  skulls: { fill: '#1c1917', ring: '#2e2a26' },   // s11 sedlec ossuary
  snow:   { fill: '#3a4a58', ring: '#5a6e7e' },   // s12 krakonos blizzard
  castle: { fill: '#1e0c0c', ring: '#3a1a1a' },   // s13 houska hell gate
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
const STREAK_LIFE = 300;     // ms the streak line is visible
const POP_LIFE = 250;        // ms the pop ring lasts
const SHOCK_LIFE = 160;      // ms the shockwave ring expands (2 frames @ 60fps = ~33ms, but visible longer)
const SHOCK_MAX_R = 180;     // max radius of shockwave

let decals = [];
let offscreen = null;
let offscreenSize = 0;
let lastCam = [0, 0];
let dirty = true;

// pickup juice state
let streaks = [];      // { x, y, hx, hy, t0, col }
let pops = [];         // { x, y, t0, col }
let shocks = [];       // { x, y, t0, big }  big=true for boss spawn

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
  // cap at 20 streaks
  if (streaks.length > 20) streaks.shift();
}

function addPop(x, y, col) {
  const now = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  pops.push({ x, y, t0: now, col });
  if (pops.length > 20) pops.shift();
}

function addShock(x, y, big = false) {
  const now = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  shocks.push({ x, y, t0: now, big });
  if (shocks.length > 10) shocks.shift();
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

function rebuildOffscreen(ctx, deco, camX, camY, W, H) {
  const cv = ensureOffscreen(ctx, W, H);
  const x = cv.getContext('2d');
  x.clearRect(0, 0, cv.width, cv.height);
  const half = cv.width >> 1;
  const now = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  for (const d of decals) {
    const a = fadeAlpha(now - d.t0);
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

function drawDecals(ctx, camX, camY, W, H, deco) {
  if (dirty || camX !== lastCam[0] || camY !== lastCam[1]) {
    rebuildOffscreen(ctx, deco, camX, camY, W, H);
  }
  const cv = offscreen;
  if (!cv) return;
  const half = cv.width >> 1;
  ctx.drawImage(cv, -half + camX, -half + camY);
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

function drawShocks(ctx, camX, camY, now) {
  for (const sh of shocks) {
    const age = now - sh.t0;
    const prog = shockProgress(age);
    if (prog >= 1) continue;
    const r = Math.round(prog * SHOCK_MAX_R);
    const px = sh.x - camX, py = sh.y - camY;
    const alpha = sh.big ? 0.35 * (1 - prog) : 0.25 * (1 - prog);
    ring(ctx, px, py, r, '#fff', alpha);
    // 2 frames of lighter screen: a quick full-screen flash
    if (prog < 0.15) {
      ctx.globalAlpha = sh.big ? 0.12 : 0.08;
      ctx.fillStyle = '#fff';
      ctx.fillRect(-camX, -camY, ctx.canvas.width, ctx.canvas.height);
      ctx.globalAlpha = 1;
    }
  }
}

function drawJuice(ctx, camX, camY, W, H, now) {
  drawStreaks(ctx, camX, camY, now);
  drawPops(ctx, camX, camY, now);
  drawShocks(ctx, camX, camY, now);
}

function pruneJuice(now) {
  // mutate in place so exported references stay valid
  let i = streaks.length;
  while (i--) if (now - streaks[i].t0 >= STREAK_LIFE) streaks.splice(i, 1);
  i = pops.length;
  while (i--) if (now - pops[i].t0 >= POP_LIFE) pops.splice(i, 1);
  i = shocks.length;
  while (i--) if (now - shocks[i].t0 >= SHOCK_LIFE) shocks.splice(i, 1);
}

function clearDecals() {
  decals.length = 0;
  dirty = true;
}

function clearJuice() {
  streaks.length = 0;
  pops.length = 0;
  shocks.length = 0;
}

// export arrays as getters so tests see current contents
export const getStreaks = () => streaks;
export const getPops = () => pops;
export const getShocks = () => shocks;

export {
  themeFor, capDecals, fadeAlpha,
  addKillDecal, addBossDecal, drawDecals, clearDecals,
  MAX_DECALS, FADE_MS, decals,
  addStreak, addPop, addShock,
  drawJuice, pruneJuice, clearJuice,
  STREAK_LIFE, POP_LIFE, SHOCK_LIFE, SHOCK_MAX_R,
};