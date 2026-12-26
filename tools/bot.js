// Bot that plays a run headless: flees from enemies, collects gems, picks upgrades. Used for balance checks and tests.
import { Sim, GATES, gravWells, GRAV_R, floodR, THORNS, THORN_HURT, SPOKE_W, SPOKE_LEN, SPOKE_HALF } from '../shared/sim.js';
import { CELL } from '../shared/terrain.js';
import { BOLT_EVERY, BOLT_SEEN, BOLT_N, BOLT_CELL, BOLT_R, WAVE, LANE_SEEN, LANE_HALF, RIDE_N } from '../shared/events.js';
import { DT, CLASSES, LEGEND_OF, MAX_PLUS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

export const ARENA_EDGE = 25;   // the bot walks back in once it is this far from the arena wall
// bot-crowd (s21+ only, so the s1-s20 controls do not move): crowd escape and the s27/s28 hazard margins
export const CROWD_R = 120, CROWD_N = 12, CROWD_W = 1.5;   // monsters within 120 px; from 12 up, push away from their centroid
export const SPOKE_MARGIN = 20;                              // s27: step out of an arm's line within half width + 20 px
export const LAVA_MARGIN = 18;                               // terrain lava: the bot starts to turn away this many px before a pool's edge
export const TOP_STAY = 100;                                  // s29: near enough to the top for the boss to come
export const QUAKE_MARGIN = 14;                              // s28: keep 14 px more than the fissure circle's radius

// a character with typical gear for its level: every slot at 1 + level/6, a plain sword upgraded as far.
// With a dungeon id, the bot holds that dungeon's legend weapon at +9 (the REC power of the menu assumes it: a plain sword is ~1/4 of the damage).
export function geared(cls, lvl, id = 1, dun = null) {
  const c = newChar(id, 'b' + id, cls), k = Math.min(20, 1 + Math.floor(lvl / 6));
  c.level = lvl; for (const slot of Object.keys(c.equip)) c.equip[slot] = k;
  c.arms = { sword1: Math.min(9, k - 1) }; c.held = 'sword1';
  const leg = dun && LEGEND_OF[dun];
  if (leg) { c.arms = { [leg]: MAX_PLUS }; c.held = leg; }
  return c;
}

export function botStep(sim, p) {
  if (p.dead) { sim.setInput(p.id, 0, 0); return; }
  while (p.pending.length) sim.choose(p.id, 0);
  let fx = 0, fy = 0;
  for (const e of sim.enemies) {
    const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy, R = 60 + e.r;
    if (d2 < R * R && d2 > 0.01) { const d = Math.sqrt(d2), w = (R - d) / R; fx += dx / d * w * w * (e.boss ? 2 : 1); fy += dy / d * w * w * (e.boss ? 2 : 1); }
  }
  for (const b of sim.ebul) { const dx = p.x - b.x, dy = p.y - b.y, d2 = dx * dx + dy * dy; if (d2 < 900 && d2 > 0.01) { const d = Math.sqrt(d2), w = (30 - d) / 30; fx += dx / d * w * w * 2; fy += dy / d * w * w * 2; } }
  for (const h of sim.hazards) {
    const dx = p.x - h.x, dy = p.y - h.y, d2 = dx * dx + dy * dy, R = h.slow > 0 ? 40 : h.r + 8;   // peat: keep 40 units away
    if (h.kind === 'aoe' && h.fuse >= 1.6) continue; // only flee aoe when fuse < 1.6s
    if (d2 < R * R && d2 > 0.01) { const d = Math.sqrt(d2), w = (R - d) / R; fx += dx / d * w * 2.5; fy += dy / d * w * 2.5; }
  }
  if (p.gateCd > 0) for (const g of GATES) {           // s13: keep 34 units away from the gate it just came out of, for the rest
    const dx = p.x - g[0], dy = p.y - g[1], d2 = dx * dx + dy * dy, R = 34;
    if (d2 < R * R && d2 > 0.01) { const d = Math.sqrt(d2), w = (R - d) / R; fx += dx / d * w * 2.5; fy += dy / d * w * 2.5; }
  }
  if (sim.dun.terrain.dmg && !sim.bossArena) {            // lava: keep out of the pools, each disc like a hazard with a margin
    const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [lx, ly, lr] of sim.terr.cell(cx + i, cy + j) || []) {
      const dx = p.x - lx, dy = p.y - ly, d = Math.sqrt(dx * dx + dy * dy), R = lr + LAVA_MARGIN;
      if (d < R && d > 0.1) { const w = Math.min(1, (R - d) / LAVA_MARGIN) * 1.5; fx += dx / d * w; fy += dy / d * w; }
    }
  }
  if (sim.dun.terrain.dmg || !p.cl.swim) for (const s of sim.terr.spill) {   // the water of Vodník and the lava of Čert: out of it, the same margin
    const dx = p.x - s.x, dy = p.y - s.y, d = Math.sqrt(dx * dx + dy * dy), R = s.r + LAVA_MARGIN;
    if (d < R && d > 0.1) { const w = Math.min(1, (R - d) / LAVA_MARGIN) * 1.5; fx += dx / d * w; fy += dy / d * w; }
  }
  if (sim.dun.mech === 'tide') {                        // m5: near the shore the bot keeps its centre-seeking move
    const R = sim.arenaR(sim.tick * DT), d = Math.hypot(p.x, p.y);
    if (d > R - 25) { fx -= p.x / d * 0.9; fy -= p.y / d * 0.9; }
  }
  // s22-s26 hazards the flee terms above do not see (no hazard object for them):
  if (sim.dun.mech === 'gravity') {                     // s24: a well pulls a hero in (36 px/s at its centre); counter-steer away from it
    for (const [wx, wy] of gravWells(sim.tick * DT)) {
      const dx = p.x - wx, dy = p.y - wy, d2 = dx * dx + dy * dy;
      if (d2 < GRAV_R * GRAV_R && d2 > 0.01) { const d = Math.sqrt(d2), w = (GRAV_R - d) / GRAV_R; fx += dx / d * w * 1.5; fy += dy / d * w * 1.5; }
    }
  }
  if (sim.dun.mech === 'flood') {                       // s22: the water pushes a hero back in; keep inside the water line
    const R = floodR(sim.tick * DT), d = Math.hypot(p.x, p.y);
    if (d > R - 25) { fx -= p.x / d * 0.9; fy -= p.y / d * 0.9; }
  }
  if (sim.dun.mech === 'thorns') {                      // s19: a thorn bush hurts and slows within 40 px; flee them like a slow zone
    for (const [tx, ty] of THORNS) {
      const dx = p.x - tx, dy = p.y - ty, d2 = dx * dx + dy * dy, R = THORN_HURT;
      if (d2 < R * R && d2 > 0.01) { const d = Math.sqrt(d2), w = (R - d) / R; fx += dx / d * w * 2; fy += dy / d * w * 2; }
    }
  }
  // s21+ (bot-crowd): a dense crowd kills faster than the per-monster push above can steer out of it.
  // Count the live monsters within CROWD_R; from CROWD_N up, push away from their centroid.
  const dunN = +String(sim.dun.id || '').slice(1);
  if (dunN >= 21) {
    let cx = 0, cy = 0, n = 0;
    for (const e of sim.enemies) { if (e.boss) continue; const dx = e.x - p.x, dy = e.y - p.y; if (dx * dx + dy * dy < CROWD_R * CROWD_R) { cx += e.x; cy += e.y; n++; } }
    if (n >= CROWD_N) {
      cx = cx / n - p.x; cy = cy / n - p.y; const d = Math.hypot(cx, cy) || 1, w = Math.min(1, (n - CROWD_N + 1) / 10) * CROWD_W;
      fx -= cx / d * w; fy -= cy / d * w;
    }
  }
  // s27 (bot-crowd): the four sun-wheel arms (spokeHurt) sweep through the track; step out of the arm's line before it reaches the hero.
  if (sim.dun.mech === 'spoke') {
    const T = sim.tick * DT, a = SPOKE_W * T;
    for (let k = 0; k < 4; k++) {
      const ux = Math.cos(a + k * Math.PI / 2), uy = Math.sin(a + k * Math.PI / 2);
      const t = Math.min(SPOKE_LEN, Math.max(0, p.x * ux + p.y * uy)), ex = p.x - t * ux, ey = p.y - t * uy, d = Math.hypot(ex, ey);
      if (d < SPOKE_HALF + SPOKE_MARGIN && d > 0.01) { const w = (SPOKE_HALF + SPOKE_MARGIN - d) / SPOKE_MARGIN * 2; fx += ex / d * w; fy += ey / d * w; }
    }
  }
  // s28 (bot-crowd): a fissure telegraph (quake hazard) stuns and hurts 6 in its circle; keep a wider margin than the generic hazard term.
  if (sim.dun.mech === 'quake') {
    for (const h of sim.hazards) {
      if (!h.quake) continue;
      const dx = p.x - h.x, dy = p.y - h.y, d2 = dx * dx + dy * dy, R = h.r + QUAKE_MARGIN;
      if (d2 < R * R && d2 > 0.01) { const d = Math.sqrt(d2), w = (R - d) / R; fx += dx / d * w * 2; fy += dy / d * w * 2; }
    }
  }
  let star = null;
  if (sim.evt) {                                        // map events: out of the marked circles and lanes, over to a star
    const { n, kind, u } = sim.evt;
    if (kind === 'storm' || kind === 'rocks') for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const x = p.x + i * BOLT_CELL, y = p.y + j * BOLT_CELL, t = u - sim.evs.lag(n, x, y), s = Math.floor(t / BOLT_EVERY);
      if (t < 0 || s >= BOLT_N || t - s * BOLT_EVERY < BOLT_EVERY - BOLT_SEEN) continue;
      const b = sim.evs.bolt(n, s, x, y); if (!b) continue;
      const dx = p.x - b[0], dy = p.y - b[1], d = Math.sqrt(dx * dx + dy * dy), R = BOLT_R + 8;
      if (d < R && d > 0.1) { const w = (R - d) / R; fx += dx / d * w * 2.5; fy += dy / d * w * 2.5; }
    }
    if (kind === 'hunt' && u % WAVE < LANE_SEEN + RIDE_N) {
      const l = sim.evs.lane(n, Math.floor(u / WAVE)), q = sim.evs.across(l, p.x, p.y), R = LANE_HALF + 6;
      if (Math.abs(q) < R) { const w = (1 - Math.abs(q) / R + 0.3) * (q < 0 ? -1.5 : 1.5); fx -= l.s * w; fy += l.c * w; }
    }
    if (kind === 'star' && p.starN !== n) star = sim.evs.star(n, p.x, p.y);
  }
  if (sim.bossArena) {                                  // the boss arena: a bot that drifts to its wall walks back to the middle (the wall hurts outside)
    const a = sim.bossArena, dx = p.x - a.x, dy = p.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    if (d > a.R - ARENA_EDGE) { fx -= dx / d * 0.9; fy -= dy / d * 0.9; }
  }
  if (sim.gust) {                                       // s12: counter-steer against the wind (it pushes for 3 s)
    const g = Math.hypot(sim.gust.dx, sim.gust.dy) || 1; fx -= sim.gust.dx / g * 0.5; fy -= sim.gust.dy / g * 0.5;
  }
  if (sim.mark && sim.mark.pid === p.id && sim.tick * DT < sim.mark.until) {   // r2: the hounds hunt the marked one, so he walks to the nearest ally
    let ally = null, ad = 1e9;
    for (const o of sim.players) { if (o === p || o.dead) continue; const d = (o.x - p.x) ** 2 + (o.y - p.y) ** 2; if (d < ad) { ad = d; ally = o; } }
    if (ally && ad > 40 * 40) { const d = Math.sqrt(ad); fx += (ally.x - p.x) / d * 0.5; fy += (ally.y - p.y) / d * 0.5; }
  }
  // team runs: a living bot walks to the nearest downed ally (revive needs a live helper within 18 px for 3 s); the flee terms above still apply
  let downed = null, dd = 1e9;
  if (sim.players.length > 1) for (const o of sim.players) { if (o === p || !o.dead || o.gone) continue; const d = (o.x - p.x) ** 2 + (o.y - p.y) ** 2; if (d < dd) { dd = d; downed = o; } }
  if (downed && dd > 12 * 12) { const d = Math.sqrt(dd); fx += (downed.x - p.x) / d * 1.2; fy += (downed.y - p.y) / d * 1.2; }
  let best = null, bd = 1e9;
  // s11: bone piles are cleared by standing within 20 units for 5 s before they raise a skel, so the bot goes for them like for gems
  for (const g of [...sim.picks, ...sim.piles]) {
    if (sim.bossArena && Math.sqrt((g.x - sim.bossArena.x) ** 2 + (g.y - sim.bossArena.y) ** 2) > sim.bossArena.R - ARENA_EDGE) continue;   // no gems out in the ring
    const d = (g.x - p.x) ** 2 + (g.y - p.y) ** 2; if (d < bd && d < 90 * 90) { bd = d; best = g; }
  }
  if (sim.dun.terrain.rise && !sim.bossArena && sim.bossN === 2) {   // s29: the last boss waits on the top; the bot goes up once the second one is down
    const dx = sim.dun.terrain.rise.x - p.x, dy = sim.dun.terrain.rise.y - p.y, d = Math.hypot(dx, dy);
    if (d > TOP_STAY) { fx += dx / d * 0.7; fy += dy / d * 0.7; }
  }
  if (star) { bd = (star[0] - p.x) ** 2 + (star[1] - p.y) ** 2; best = bd < 100 ? null : { x: star[0], y: star[1] }; }
  if (best && Math.hypot(fx, fy) < 0.6) { const d = Math.sqrt(bd) || 1; fx += (best.x - p.x) / d * 0.7; fy += (best.y - p.y) / d * 0.7; }
  if (Math.hypot(fx, fy) < 0.05) { const a = sim.tick * 0.02 + p.id; fx = Math.cos(a) * 0.3; fy = Math.sin(a) * 0.3; }
  sim.setInput(p.id, fx, fy);
}

export function runBot({ dungeonId, chars, seed = 1, maxSec = 900 }) {
  const sim = new Sim({ seed, dungeonId, players: chars });
  while (!sim.over && !sim.won && sim.tick * DT < maxSec) { for (const p of sim.players) botStep(sim, p); sim.step(); }
  if (sim.won && !sim.over) sim.finish(true);   // the last boss starts endless; the bot's run ends at the clear
  return sim;
}

if (process.argv[1] && process.argv[1].endsWith('bot.js')) {
  const [dun = 's1', lvl = '1', cls = 'bohatyr'] = process.argv.slice(2);
  const t0 = Date.now();
  const list = cls === 'all' ? CLASSES.map((c) => c.id) : cls.split(',');
  for (const c of list) {
    const ch = geared(c, +lvl);
    const sim = runBot({ dungeonId: dun, chars: [ch] });
    const p = sim.players[0];
    console.log(c.padEnd(10), 'cleared', sim.over.cleared, 'time', Math.round(sim.over.time), 'lvl', p.level, 'kills', p.kills, 'hp', Math.round(p.hp) + '/' + p.maxHp, 'weapons', p.weapons.map((w) => w.id + w.lvl).join(','));
  }
  console.log('ms', Date.now() - t0);
}
