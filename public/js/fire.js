// Fire-class effects from the CC0 Animated Fires pack (public/fx/fireball.png and burn-flame.png, baked by tools/bake-itch-fx.mjs,
// credit in public/fx/CREDITS.txt): a fireball streak on fire-class shots and enemy fire bullets, a small flame on burning enemies.
// The sheets come from the pixelfx manifest loader (fxPool). Low graphics keep the old look (no sheet); reduced motion shows frame 0.
import { prefs } from './fx.js';
import { fxPool, frameAt } from './pixelfx.js';

const RM = '(prefers-reduced-motion: reduce)';
export const FIRE_BULLET_COL = 1;                  // the sim's bullet colour id for fire (shared/data.js: 1 = fire)
export const FIRE_WEAPON_IDS = new Set(['duch']);  // hero weapons drawn as fireballs: the homing fire souls

const still = () => prefs.reduce || globalThis.matchMedia?.(RM).matches === true;
// the fire sheets are on when the graphics setting is not low and the manifest loaded them
export const fireOn = () => prefs.gfx !== 'low' && !!fxPool.sheets.fireball && !!fxPool.sheets['burn-flame'];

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
