// Boss fire trails: a short trail of small flames (the CC0 burn-flame sheet, public/fx) behind a stage boss that dashes, and behind
// the projectiles a boss fires (a bullet first seen next to a boss). Client only: it reads the snapshot and draws; the sim is not touched.
// Each puff fades over TRAIL_LIFE ms and at most TRAIL_MAX are alive. Graphics low: off (fxOn). Reduced motion: frame 0 (drawFire),
// fewer puffs (one per dash, a slower shot trail, and a cap of TRAIL_MAX_REDUCED).
import { prefs } from './fx.js';
import { fxOn, drawFire } from './fire.js';

export const TRAIL_LIFE = 400;            // ms a puff lives before it fades out
export const TRAIL_MAX = 60;              // most puffs alive at once
export const TRAIL_MAX_REDUCED = 20;      // the cap under reduced motion
const DASH_MIN = 6;                       // world px a boss must move between two snapshots to count as dashing
const DASH_STEP = 12;                     // world px between the puffs of a dash
const DASH_STEPS_MAX = 4;                 // most puffs one dash leaves
const SHOT_GAP = 60;                      // ms between puffs on one projectile
const SHOT_GAP_REDUCED = 240;
const BULLET_NEAR = 60;                   // a bullet first seen this close to a boss is that boss's
const RM = '(prefers-reduced-motion: reduce)';

const st = { puffs: [], boss: new Map(), shots: new Map(), snap: null };
const still = () => prefs.reduce || globalThis.matchMedia?.(RM).matches === true;
export const isBossEnemy = (e) => e[1] >= 6 && e[1] < 10;   // the same test as render.js (the stage bosses)

// forget all trails (a new run, or a test)
export function resetBossTrail() { st.puffs.length = 0; st.boss.clear(); st.shots.clear(); st.snap = null; }

function puff(x, y, now) {
  st.puffs.push({ x, y, t: now });
  const cap = still() ? TRAIL_MAX_REDUCED : TRAIL_MAX;
  if (st.puffs.length > cap) st.puffs.splice(0, st.puffs.length - cap);
}

// reads one snapshot (c.e enemies, c.b enemy bullets) at `now` ms and lays the puffs of new dashes and fired shots. A snapshot is read
// once: the render loop calls this every frame, the same snapshot object comes back until the next one arrives.
export function bossTrailStep(c, now) {
  if (!fxOn('burn-flame')) { st.puffs.length = 0; st.snap = c; return; }
  if (c === st.snap) return;
  st.snap = c;
  const reduced = still(), bosses = (c.e || []).filter(isBossEnemy);

  // a boss that moved far since the last snapshot dashed: puffs along the way, the old place first
  const seen = new Map();
  for (const e of bosses) {
    const x = e[2], y = e[3], prev = st.boss.get(e[0]);
    seen.set(e[0], [x, y]);
    if (!prev) continue;
    const d = Math.hypot(x - prev[0], y - prev[1]);
    if (d < DASH_MIN) continue;
    const steps = reduced ? 1 : Math.min(DASH_STEPS_MAX, Math.floor(d / DASH_STEP));
    for (let k = 0; k < steps; k++) {
      const f = steps === 1 ? 0 : k / steps;      // k = 0 is the old place, the rest lie toward the new one
      puff(prev[0] + (x - prev[0]) * f, prev[1] + (y - prev[1]) * f, now);
    }
  }
  st.boss = seen;

  // a projectile is the boss's when it appears next to one; its trail is a puff every SHOT_GAP ms while it flies
  const bullets = c.b || [], live = new Set();
  for (const b of bullets) {
    const id = b[0], x = b[1], y = b[2];
    live.add(id);
    let sh = st.shots.get(id);
    if (!sh) {
      const owned = bosses.some((e) => Math.hypot(e[2] - x, e[3] - y) <= BULLET_NEAR);
      sh = { owned, t: -Infinity };
      st.shots.set(id, sh);
    }
    if (!sh.owned || now - sh.t < (reduced ? SHOT_GAP_REDUCED : SHOT_GAP)) continue;
    sh.t = now;
    puff(x, y, now);
  }
  for (const id of st.shots.keys()) if (!live.has(id)) st.shots.delete(id);
}

// draws the live puffs (sx/sy: world -> canvas px, as in render.js), each fading out over TRAIL_LIFE. Returns the count drawn.
export function drawBossTrail(ctx, now, sx, sy) {
  if (!fxOn('burn-flame')) return 0;
  st.puffs = st.puffs.filter((p) => now - p.t < TRAIL_LIFE);
  let n = 0;
  for (const p of st.puffs) {
    const age = Math.max(0, now - p.t);
    ctx.globalAlpha = 1 - age / TRAIL_LIFE;
    if (drawFire(ctx, 'burn-flame', sx(p.x), sy(p.y), 0, 1, p.t)) n++;
  }
  ctx.globalAlpha = 1;
  return n;
}

// the live puffs (for the tests and the HUD-free check)
export const trailCount = () => st.puffs.length;
