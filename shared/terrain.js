// The lay of the land: heights (hollow -1, flat 0, hill 1), pools (water, lava, ice, bog, tar, bones; one kind per dungeon, TERRAIN in data.js),
// sites (woods, skull heaps, springs, stone circles, witch rings, holy ground; SITES) and roads (ROADS).
// A pure function of (dungeon id, x, y): nothing is drawn from the run's rnd and nothing goes over the network, so the client,
// this sim and the Rust server (server-rs/src/terrain.rs, the same operations in the same order) all see the same ground.
// What a run changes: hits fell trees and break skull heaps (strike; what is gone goes to the clients in the snapshot field tb),
// and two bosses pour more of the map's own pool over the ground while they fight (spill, snapshot field fl).
export const BLOCK = 4;               // px: the ground is made of 4 px blocks, so what is drawn is exactly what counts
export const SAFE_R = 200;            // px round the start: flat and dry
export const LOOK = 16;               // a slope reaches 16 px to each side of a height edge
export const UP = 0.75, DOWN = 1.15;  // walking uphill / downhill
export const HILL_PICK = 1.2, HILL_REACH = 1.15, HILL_RANGE = 1.25;   // a hero on a hill: pickup radius; weapon area; how far his ranged weapons aim and their shots fly
// what the ground under a monster adds to a hit: a ranged hit from higher ground; a chain (lightning) hit in water; a melee hit on ice
export const DOWNHILL = 1.15, WET_SHOCK = 1.3, ICE_BLOW = 1.2;
export const MELEE = new Set(['sweep', 'pulse', 'orbit']);   // the weapon kinds that strike round the hero; every other kind is ranged
export const LAVA_EVERY = 0.5;        // s between two hits of a hero who stands in a pool (lava burns, water drowns, ...: POOLS in data.js)
export const LAVA_FOE = 0.04;         // the share of its max hp a monster in hot lava loses every 10 ticks (0.5 s)
export const CELL = 220, SHORE = 22;  // at most one pool or site per 220 px cell and at least 22 px from the cell's edge: two of them are never closer than 44 px
export const ROAD_FAST = 1.2, COVER_SLOW = 0.1;   // a hero on a road is 20 % faster, among trees or skulls 10 % slower (monsters mind neither)
export const SPRING_HEAL = 0.015, SPRING_TO = 0.5; // a spring gives 1.5 % of max hp a second, but only up to half of max hp: a rescue, no place to camp
export const CIRCLE_DMG = 1.2, RING_XP = 1.3;     // inside a stone circle: damage; inside a witch ring: the xp of the gems picked up there
export const HOLY_FOE = 0.04;                     // the share of its max hp an undead monster on holy ground loses every 10 ticks (as LAVA_FOE; cold in a boss arena too)
// kind -> [smallest radius, what the hash adds to it, 1 = three overlapping discs like a pool, 0 = one disc]
export const SHAPE = { pool: [22, 16, 1], wood: [34, 14, 1], skulls: [20, 10, 1], spring: [16, 0, 0], circle: [34, 0, 0], ring: [24, 0, 0], holy: [30, 8, 0] };
export const COVER = new Set(['wood', 'skulls']);  // sites that stop the monsters' shots
export const PATCH = 12;                           // px: a wood falls tree by tree, a tree holds one 12 px patch (3 blocks); a skull heap falls as a whole
export const TOUGH = { wood: 4, skulls: 8 };      // hits (a hero's or a monster's) that fell a tree and break a skull heap
export const BRIDGE_R = 30, BRIDGE_HALF = 8;       // a footbridge 16 px wide lies over every water pool whose biggest disc is this wide, half a radius off its middle
export const ROAD_EACH = 3, ROAD_HALF = 12, ROAD_BEND = 60;   // a road follows every third cell line, 24 px wide, and bends up to 60 px off it to pass between the pools and sites
// the water of Vodník and the lava of Čert: a disc that spreads from SPILL_FROM px, a natural pool he wakes swells to SWELL x its biggest disc, and in its last SPILL_DRY s it dries up.
// It lies on open flat ground and in hollows: hills, sites and footbridges stay dry. Whoever stands in the water BREATH s starts to drown, the lava burns at once:
// that share of his max hp every LAVA_EVERY s.
export const SPILL_FROM = 6, SPILL_DRY = 1.5, SWELL = 1.5, BREATH = 1.5, DROWN = 0.03, SCORCH = 0.04;
const RISE_DRY = 205;                 // px: a cell whose middle is this near the mountain has no pool, so none reaches it (half a cell's diagonal and the bend of the edge)
const RAMP = 120;                     // px outside SAFE_R over which the heights grow to full

export const hash = (x, y, s) => {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ s;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const block = (v) => (Math.floor(v / BLOCK) + 0.5) * BLOCK;   // the centre of the block v lies in
const clamp1 = (v) => Math.min(1, Math.max(0, v));
function noise(x, y, size, s) {        // value noise, 0..1
  const gx = Math.floor(x / size), gy = Math.floor(y / size), u = x / size - gx, v = y / size - gy;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash(gx, gy, s), q = hash(gx + 1, gy, s), r = hash(gx, gy + 1, s), t = hash(gx + 1, gy + 1, s);
  const top = p + (q - p) * a, low = r + (t - r) * a;
  return top + (low - top) * b;
}

export class Terrain {
  constructor(dun) {
    this.cfg = dun.terrain;            // { pool, slow, dmg, harm, after, n: the share of cells with a pool, hill: how far from the middle the ground must be to count as a hill or a hollow }
    this.salt = 0x811c9dc5 | 0;
    for (const c of dun.id) this.salt = Math.imul(this.salt ^ c.charCodeAt(0), 0x01000193);
    this.cells = new Map(); this.bends = new Map();
    this.covers = this.cfg.sites.some((s) => COVER.has(s[0]));
    this.spill = [];                   // the boss's pools now: { x, y, r, b: null or its footbridge like a pool's }
    this.hits = new Map(); this.gone = new Map();   // patch key -> hits so far; -> [gx, gy] of the patches that are gone, in the order they fell
    const h = (k) => Math.floor(hash(7, k, this.salt) * ROAD_EACH);
    this.first = [h(1), h(2)];         // which cell lines carry a road: x lines, y lines
  }
  // the pool of a cell: three overlapping discs [x, y, r] (the first is the biggest), or null
  cell(cx, cy) { const s = this.spot(cx, cy); return s && s.k === 'pool' ? s.d : null; }
  // what lies in a cell: { k: 'pool' or a site's kind, d: its three discs (a site of one disc has two empty ones) }, or null
  spot(cx, cy) {
    const key = cx * 65536 + cy;
    let c = this.cells.get(key);
    if (c === undefined) this.cells.set(key, c = this.makeCell(cx, cy));
    return c;
  }
  // a map with a mountain (cfg.rise, s29): 1 = the mountain (a disc of radius r, m px wider), -1 = the valley (a band of y), 0 = the plain; the noise bends their edges
  zone(x, y, m = 0) {
    const { x: tx, y: ty, r, low } = this.cfg.rise, dx = x - tx, dy = y - ty, w = (noise(x, y, 150, this.salt + 11 | 0) - 0.5) * 80;
    return Math.sqrt(dx * dx + dy * dy) + w < r + m ? 1 : y + w > low[0] && y + w < low[1] ? -1 : 0;
  }
  makeCell(cx, cy) {
    const h = (k) => hash(cx, cy, this.salt + k | 0);
    const z = this.cfg.rise ? this.zone((cx + 0.5) * CELL, (cy + 0.5) * CELL, RISE_DRY) : 0;
    if (z > 0) { const { x, y } = this.cfg.rise; if (Math.floor(x / CELL) === cx && Math.floor(y / CELL) === cy) return { k: 'circle', d: [[x, y, SHAPE.circle[0]], [x, y, 0], [x, y, 0]] }; }   // a stone circle marks the top
    let k = 'pool', u = h(1) - (z ? (z < 0 ? 1 : 0) : this.cfg.n);   // the river fills the valley, no pool lies on the mountain
    if (u >= 0) { k = ''; for (const [id, share] of this.cfg.sites) { if (u < share) { k = id; break; } u -= share; } }
    if (!k) return null;
    const [r0, dr, wide] = SHAPE[k], r = r0 + dr * h(2), m = (wide ? 1.35 : 1) * r + SHORE;   // every disc stays within 1.35 r of the centre on each axis
    const x = cx * CELL + m + h(3) * (CELL - 2 * m), y = cy * CELL + m + h(4) * (CELL - 2 * m);
    if (Math.sqrt(x * x + y * y) < (k === 'pool' ? SAFE_R : this.cfg.clear) + 1.7 * r) return null;
    if (!wide) return { k, d: [[x, y, r], [x, y, 0], [x, y, 0]] };
    const off = (k) => (h(k) * 2 - 1) * 0.75 * r;
    const s = { k, d: [[x, y, r], [x + off(5), y + off(6), 0.6 * r], [x + off(7), y + off(8), 0.6 * r]] };
    if (k === 'pool' && this.cfg.pool === 'water' && r >= BRIDGE_R) { const axis = h(9) < 0.5 ? 0 : 1; s.b = [axis, (axis ? x : y) + 0.5 * r]; }   // the footbridge: [0 = it runs along x, 1 = along y; its middle line]
    return s;
  }
  // px from the edge of the cell's pool or site (negative inside it); 1e9 = the cell has none
  shore(x, y) {
    const c = this.spot(Math.floor(x / CELL), Math.floor(y / CELL));
    let d = 1e9;
    if (c) for (const [px, py, r] of c.d) d = Math.min(d, Math.sqrt((x - px) * (x - px) + (y - py) * (y - py)) - r);
    return d;
  }
  // the spot that lies under (x, y) on the untouched map, or null
  lies(x, y) {
    x = block(x); y = block(y);
    const c = this.spot(Math.floor(x / CELL), Math.floor(y / CELL));
    return c && this.shore(x, y) < 0 ? c : null;
  }
  // the kind of what is under (x, y) now: 'pool', 'bridge', a site's kind or '' (also where a tree or a skull heap is gone)
  under(x, y) { const k = this.ground(x, y); return this.spill.length && (!k || k === 'pool') ? this.spilt(x, y) || k : k; }
  // what a boss's pools make of open ground at (x, y): 'pool', 'bridge' or ''
  spilt(x, y) {
    x = block(x); y = block(y);
    let k = '';
    for (const s of this.spill) {
      if ((x - s.x) * (x - s.x) + (y - s.y) * (y - s.y) >= s.r * s.r) continue;
      if (s.b && Math.abs((s.b[0] ? x : y) - s.b[1]) < BRIDGE_HALF) { k = 'bridge'; break; }
      k = 'pool';
    }
    return k && this.level(x, y) > 0 ? '' : k;
  }
  // in a boss's pool: deep water or hot lava (a natural pool under it counts too, its footbridge does not)
  deep(x, y) { return this.spill.length > 0 && this.under(x, y) === 'pool' && this.spilt(x, y) === 'pool'; }
  // the footbridge of a boss's water pool: as over a natural one, along the axis a, half a radius off the middle
  plank(x, y, r, a) { return this.cfg.pool === 'water' && r >= BRIDGE_R ? [a, (a ? x : y) + 0.5 * r] : null; }
  // the same without the boss's pools
  ground(x, y) {
    const c = this.lies(x, y);
    if (!c) return '';
    if (c.b && Math.abs(block(c.b[0] ? x : y) - c.b[1]) < BRIDGE_HALF) return 'bridge';
    return this.gone.size && COVER.has(c.k) && this.gone.has(this.patch(c, x, y)[2]) ? '' : c.k;
  }
  // the patch of a wood or a skull heap c that a hit at (x, y) counts for: [gx, gy, key]
  patch(c, x, y) {
    const [px, py] = c.k === 'skulls' ? c.d[0] : [x, y], gx = Math.floor(block(px) / PATCH), gy = Math.floor(block(py) / PATCH);
    return [gx, gy, gx * 65536 + gy];
  }
  fell(gx, gy) { const key = gx * 65536 + gy; if (this.gone.has(key)) return false; this.gone.set(key, [gx, gy]); return true; }
  // one hit on the tree or the skull heap at (x, y); on open ground nothing. Gives the kind when this hit brought it down
  strike(x, y) {
    if (!this.cover(x, y)) return;
    const c = this.lies(x, y), [gx, gy, key] = this.patch(c, x, y), n = (this.hits.get(key) || 0) + 1;
    this.hits.set(key, n);
    if (n >= TOUGH[c.k] && this.fell(gx, gy)) return c.k;
  }
  // a blow from (x, y) in the direction (dx, dy): it hits the first tree or skull heap within reach
  chop(x, y, dx, dy, reach) {
    if (this.covers) for (let q = 0; q <= reach; q += BLOCK) if (this.cover(x + dx * q, y + dy * q)) return this.strike(x + dx * q, y + dy * q);
  }
  pool(x, y) { return this.under(x, y) === 'pool'; }
  site(x, y) { const k = this.under(x, y); return k === 'pool' ? '' : k; }
  cover(x, y) { return this.covers && COVER.has(this.under(x, y)); }
  // how far a road along cell line k (axis 0: x = k * CELL, running in y) is off its line in the middle of cell row j: a hashed place
  // between the pools and sites on both sides in the rows j - 1 .. j + 1, so the smooth curve between two rows never touches one
  bend(axis, k, j) {
    const key = (k * 65536 + j) * 2 + axis;
    let o = this.bends.get(key);
    if (o !== undefined) return o;
    let lo = -ROAD_BEND, hi = ROAD_BEND;
    for (let i = j - 1; i <= j + 1; i++) {
      const a = axis ? this.spot(i, k - 1) : this.spot(k - 1, i), b = axis ? this.spot(i, k) : this.spot(k, i);
      if (a) for (const c of a.d) lo = Math.max(lo, c[axis] + c[2] - k * CELL + ROAD_HALF + 4);
      if (b) for (const c of b.d) hi = Math.min(hi, c[axis] - c[2] - k * CELL - ROAD_HALF - 4);
    }
    this.bends.set(key, o = lo + (hi - lo) * hash(k, j, this.salt + 21 + axis | 0));
    return o;
  }
  road(x, y) {
    if (!this.cfg.road) return false;
    x = block(x); y = block(y);
    if (x * x + y * y < this.cfg.clear * this.cfg.clear) return false;
    for (let axis = 0; axis < 2; axis++) {
      const p = axis ? y : x, q = axis ? x : y;
      const k = Math.floor((p / CELL - this.first[axis]) / ROAD_EACH + 0.5) * ROAD_EACH + this.first[axis], d = p - k * CELL;
      if (Math.abs(d) >= ROAD_BEND + ROAD_HALF) continue;
      const g = q / CELL - 0.5, j = Math.floor(g), u = g - j, a = this.bend(axis, k, j), b = this.bend(axis, k, j + 1);
      if (Math.abs(d - (a + (b - a) * (u * u * (3 - 2 * u)))) < ROAD_HALF) return true;
    }
    return false;
  }
  // -1 hollow, 0 flat, 1 hill; the ground is flat at the start and round a pool or a site (on s29 the sites on the mountain lie on the hill)
  level(x, y) {
    x = block(x); y = block(y);
    let f = clamp1((Math.sqrt(x * x + y * y) - SAFE_R) / RAMP);
    if (f === 0) return 0;
    if (this.cfg.rise) { const z = this.zone(x, y); return z < 0 && this.shore(x, y) < 6 ? 0 : z; }   // the water lies between flat banks
    f *= clamp1(this.shore(x, y) / SHORE);
    const u = x * 0.8 + y * 0.6, v = y * 0.8 - x * 0.6;            // the noise grid is turned, so its straight lines do not show as level edges
    const e = (noise(u, v, 150, this.salt + 11 | 0) * 0.75 + noise(u, v, 55, this.salt + 12 | 0) * 0.25 - 0.5) * f;
    return e > this.cfg.hill ? 1 : e < -this.cfg.hill ? -1 : 0;
  }
  // the speed factor of a walker at (x, y) heading (dx, dy): the slope, then the pool, and for a hero the cover or the road (foe = a monster)
  walk(x, y, dx, dy, foe = false) {
    const a = this.level(x - dx * LOOK, y - dy * LOOK), b = this.level(x + dx * LOOK, y + dy * LOOK);
    const m = b > a ? UP : b < a ? DOWN : 1;
    const k = this.under(x, y);
    if (k === 'pool') return m * (1 - (foe ? this.cfg.foe : this.cfg.slow));
    if (foe) return m;
    return COVER.has(k) ? m * (1 - COVER_SLOW) : !k && this.road(x, y) ? m * ROAD_FAST : m;
  }
}
