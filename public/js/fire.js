// Fire-class effects from the CC0 Animated Fires pack (public/fx/fireball.png, burn-flame.png, ice-ball.png, poison-ball.png, baked by
// tools/bake-itch-fx.mjs, credit in public/fx/CREDITS.txt): a fireball streak on fire-class shots and enemy fire bullets, a small flame
// on burning enemies, and the same streak palette-swapped to cyan (frost) and green (poison) for frost and poison shots.
// The sheets come from the pixelfx manifest loader (fxPool). Low graphics keep the old look (no sheet); reduced motion shows frame 0.
import { prefs } from './fx.js';
import { fxPool, frameAt } from './pixelfx.js';

const RM = '(prefers-reduced-motion: reduce)';
export const FIRE_BULLET_COL = 1;                  // the sim's bullet colour id for fire (shared/data.js: 1 = fire)
export const ICE_BULLET_COL = 2;                   // 2 = ice (shared/data.js bullet colours, the sim's enemy bullets)
export const POISON_BULLET_COL = 3;                // 3 = poison
export const FIRE_WEAPON_IDS = new Set(['duch']);  // hero weapons drawn as fireballs: the homing fire souls
export const ICE_WEAPON_IDS = new Set(['led']);    // hero weapons drawn as ice balls: the ice shards (a slowing proj)
export const POISON_WEAPON_IDS = new Set();        // no hero projectile is poison yet (jed is a poison cloud, a zone, not a shot)

// the query object is kept (its .matches stays live): asking anew for every shot and flame cost more than drawing them
let mmFn, mmQ;
const reducedQuery = () => { if (mmFn !== globalThis.matchMedia) { mmFn = globalThis.matchMedia; mmQ = mmFn?.call(globalThis, RM); } return mmQ; };
export const still = () => prefs.reduce || reducedQuery()?.matches === true;
// a sheet is on when the graphics setting is not low and the manifest loaded it
export const fxOn = (key) => prefs.gfx !== 'low' && !!fxPool.sheets[key];
// the fire sheets (the fireball streak and the burning flame) are on together
export const fireOn = () => fxOn('fireball') && fxOn('burn-flame');
// the sheet an enemy bullet of this colour id flies as, or null for the old sprite
export const bulletSheet = (col) => col === FIRE_BULLET_COL ? 'fireball' : col === ICE_BULLET_COL ? 'ice-ball' : col === POISON_BULLET_COL ? 'poison-ball' : null;
// the sheet a hero weapon's shot flies as (by weapon id), or null for the old sprite
export const shotSheet = (weaponId) => FIRE_WEAPON_IDS.has(weaponId) ? 'fireball' : ICE_WEAPON_IDS.has(weaponId) ? 'ice-ball' : POISON_WEAPON_IDS.has(weaponId) ? 'poison-ball' : null;

// the frame of a fire sheet at `now` (ms): it runs with the clock; reduced motion holds frame 0
export function fireFrame(key, now) {
  const d = fxPool.defs[key];
  if (!d) return 0;
  return still() ? 0 : frameAt(d, now / 1000);
}

// the direction of a moving bullet from its last seen position (the snapshot has no angle); 0 until it has moved
const trail = new Map();
export function trailAngle(id, x, y) {
  const p = trail.get(id);
  let ang = p ? p.ang : 0;
  if (p && (p.x !== x || p.y !== y)) ang = Math.atan2(y - p.y, x - p.x);
  if (trail.size > 400) trail.clear();
  trail.set(id, { x, y, ang });
  return ang;
}

// draw one frame of a fire sheet centred on (x, y) canvas px, rotated by ang, scaled by sc (an integer keeps the pixels crisp)
export function drawFire(ctx, key, x, y, ang, sc, now) {
  const d = fxPool.defs[key], img = fxPool.sheets[key];
  if (!d || !img) return false;
  const f = fireFrame(key, now), X = Math.round(x), Y = Math.round(y);
  ctx.save();
  ctx.translate(X, Y);
  if (ang) ctx.rotate(ang);
  ctx.drawImage(img, (f % d.cols) * d.w, Math.floor(f / d.cols) * d.h, d.w, d.h, -d.ax * sc, -d.ay * sc, d.w * sc, d.h * sc);
  ctx.restore();
  return true;
}

// the small flame over a burning enemy: (x, y) is where its base sits (the top of the enemy sprite), drawn at twice the sheet size
export const drawBurnFlame = (ctx, x, y, now) => drawFire(ctx, 'burn-flame', x, y, 0, 2, now);

// ---------- torches and braziers in the dark biomes ----------
// The dungeons that get wall-free torches on the floor: Krypta (s2), Hradiště (s5), Houska (s13). Client only; the sim has no part in them.
export const TORCH_DUNGEONS = new Set(['s2', 's5', 's13']);
const TORCH_CELL = 160;       // world px per placement cell; a cell holds at most one torch
const TORCH_CHANCE = 0.4;     // share of cells that get a torch
// a 32-bit hash of (cell x, cell y, dungeon id): the same torch on every frame and in every run
function cellHash(cx, cy, salt) {
  let h = Math.imul(cx | 0, 0x27d4eb2d) ^ Math.imul(cy | 0, 0x165667b1) ^ salt;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const saltOf = (dunId) => [...String(dunId)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261) | 0;

// the torches whose cell touches the rectangle [x0, x1] x [y0, y1] (world px): [[wx, wy, phase ms], ...]; phase staggers the flicker
export function torchesIn(dunId, x0, y0, x1, y1) {
  if (!TORCH_DUNGEONS.has(dunId)) return [];
  const salt = saltOf(dunId), out = [];
  for (let cy = Math.floor(y0 / TORCH_CELL); cy <= Math.floor(y1 / TORCH_CELL); cy++) {
    for (let cx = Math.floor(x0 / TORCH_CELL); cx <= Math.floor(x1 / TORCH_CELL); cx++) {
      if (cellHash(cx, cy, salt) >= TORCH_CHANCE) continue;
      const wx = cx * TORCH_CELL + Math.floor(cellHash(cx, cy, salt ^ 0x5bd1e995) * (TORCH_CELL - 16)) + 8;
      const wy = cy * TORCH_CELL + Math.floor(cellHash(cx, cy, salt ^ 0x9e3779b9) * (TORCH_CELL - 16)) + 8;
      out.push([wx, wy, Math.floor(cellHash(cx, cy, salt ^ 0x85ebca6b) * 4000)]);
    }
  }
  return out;
}

// a warm halo under the flame, in blocky rings (no smoothing, pixel-crisp), hd only
function glow(ctx, px, py) {
  const rings = [[15, 0.07], [9, 0.1]];
  for (const [r, a] of rings) {
    ctx.globalAlpha = a; ctx.fillStyle = '#ff9a3a';
    for (let dy = -r; dy <= r; dy++) { const w = Math.floor(Math.sqrt(r * r - dy * dy)); ctx.fillRect(px - w, py + dy, 2 * w + 1, 1); }
  }
  ctx.globalAlpha = 1;
}

// HD only: a faint warm pool of light on the floor under the flame. The alpha breathes slowly; reduced motion holds it still.
export const TORCH_POOL_A = 0.09, TORCH_POOL_AMP = 0.015, TORCH_POOL_RX = 20, TORCH_POOL_RY = 7;
export function torchPoolAlpha(now, reduce) { return reduce ? TORCH_POOL_A : TORCH_POOL_A + TORCH_POOL_AMP * Math.sin(now / 170); }
function floorPool(ctx, px, py, now) {
  ctx.globalAlpha = 1; ctx.fillStyle = `rgba(255,154,58,${torchPoolAlpha(now, prefs.reduce).toFixed(3)})`;
  ctx.beginPath(); ctx.ellipse(px, py, TORCH_POOL_RX, TORCH_POOL_RY, 0, 0, Math.PI * 2); ctx.fill();
}

// one torch standing on the floor at (px, py) (canvas px, the base): a dark pole, an iron bowl, the burn-flame sheet on the bowl
function drawTorch(ctx, px, py, now, phase, hd) {
  if (hd) { floorPool(ctx, px, py, now + phase); glow(ctx, px, py - 12); }
  ctx.fillStyle = '#3a2614'; ctx.fillRect(px - 1, py - 9, 2, 9);             // the pole
  ctx.fillStyle = '#1a1a20'; ctx.fillRect(px - 3, py - 11, 7, 3);             // the bowl
  ctx.fillStyle = '#5a5a66'; ctx.fillRect(px - 3, py - 11, 7, 1);             // its rim catches the light
  drawFire(ctx, 'burn-flame', px, py - 11, 0, 1, now + phase);
}

// draws the torches of a dungeon for the view (camX, camY, W, H in world px; sx/sy: world -> canvas px, as in render.js).
// Off when the graphics setting is low or the sheet did not load (fireOn); reduced motion holds the flame on frame 0. Returns the count drawn.
export function drawTorches(ctx, dunId, camX, camY, W, H, sx, sy, now, hd = false, skip = null) {   // skip(wx, wy): no torch there
  if (!TORCH_DUNGEONS.has(dunId) || !fireOn()) return 0;
  const list = torchesIn(dunId, camX - 16, camY - 32, camX + W + 16, camY + H + 16).filter(([x, y]) => !skip?.(x, y));
  for (const [wx, wy, phase] of list) drawTorch(ctx, Math.round(sx(wx)), Math.round(sy(wy)), now, phase, hd);
  return list.length;
}
