// LANE A: ground decals (juice.js). Pure helpers, no DOM at load time.
// Decal theme per dungeon deco, cap 80, oldest fade out over 8 s.
// Drawn into one cached offscreen layer (world coordinates, redrawn only when a decal is added or camera moves).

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

let decals = [];
let offscreen = null;
let offscreenSize = 0;
let lastCam = [0, 0];
let dirty = true;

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

function drawDecals(ctx, camX, camY, W, H, deco) {
  if (dirty || camX !== lastCam[0] || camY !== lastCam[1]) {
    rebuildOffscreen(ctx, deco, camX, camY, W, H);
  }
  const cv = offscreen;
  if (!cv) return;
  const half = cv.width >> 1;
  ctx.drawImage(cv, -half + camX, -half + camY);
}

function clearDecals() {
  decals.length = 0;
  dirty = true;
}

export { themeFor, capDecals, fadeAlpha, addKillDecal, addBossDecal, drawDecals, clearDecals, MAX_DECALS, FADE_MS, decals };