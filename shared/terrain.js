// The lay of the land: heights (hollow -1, flat 0, hill 1) and pools (water, lava, ice, bog, tar; one kind per dungeon, TERRAIN in data.js).
// A pure function of (dungeon id, x, y): nothing is drawn from the run's rnd and nothing goes over the network, so the client,
// this sim and the Rust server (server-rs/src/terrain.rs, the same operations in the same order) all see the same ground.
export const BLOCK = 4;               // px: the ground is made of 4 px blocks, so what is drawn is exactly what counts
export const SAFE_R = 200;            // px round the start: flat and dry
export const LOOK = 16;               // a slope reaches 16 px to each side of a height edge
export const UP = 0.75, DOWN = 1.15;  // walking uphill / downhill
export const HILL_PICK = 1.2, HILL_REACH = 1.15, HILL_RANGE = 1.25;   // a hero on a hill: pickup radius; weapon area; how far his ranged weapons aim and their shots fly
// what the ground under a monster adds to a hit: a ranged hit from higher ground; a chain (lightning) hit in water; a melee hit on ice
export const DOWNHILL = 1.15, WET_SHOCK = 1.3, ICE_BLOW = 1.2;
export const MELEE = new Set(['sweep', 'pulse', 'orbit']);   // the weapon kinds that strike round the hero; every other kind is ranged
export const LAVA_EVERY = 0.5;        // s between two burns of a hero who stands in lava
export const LAVA_FOE = 0.04;         // the share of its max hp a monster in hot lava loses every 10 ticks (0.5 s)
export const CELL = 220, SHORE = 22;  // at most one pool per 220 px cell and at least 22 px from the cell's edge: two pools are never closer than 44 px
const RAMP = 120;                     // px outside SAFE_R over which the heights grow to full

const hash = (x, y, s) => {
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
    this.cfg = dun.terrain;            // { pool, slow, dmg, n: the share of cells with a pool, hill: how far from the middle the ground must be to count as a hill or a hollow }
    this.salt = 0x811c9dc5 | 0;
    for (const c of dun.id) this.salt = Math.imul(this.salt ^ c.charCodeAt(0), 0x01000193);
    this.cells = new Map();
  }
  // the pool of a cell: three overlapping discs [x, y, r] (the first is the biggest), or null
  cell(cx, cy) {
    const key = cx * 65536 + cy;
    let c = this.cells.get(key);
    if (c === undefined) this.cells.set(key, c = this.makeCell(cx, cy));
    return c;
  }
  makeCell(cx, cy) {
    const h = (k) => hash(cx, cy, this.salt + k | 0);
    if (h(1) >= this.cfg.n) return null;
    const r = 22 + 16 * h(2), m = 1.35 * r + SHORE;                                 // every disc stays within 1.35 r of the centre on each axis
    const x = cx * CELL + m + h(3) * (CELL - 2 * m), y = cy * CELL + m + h(4) * (CELL - 2 * m);
    if (Math.sqrt(x * x + y * y) < SAFE_R + 1.7 * r) return null;
    const off = (k) => (h(k) * 2 - 1) * 0.75 * r;
    return [[x, y, r], [x + off(5), y + off(6), 0.6 * r], [x + off(7), y + off(8), 0.6 * r]];
  }
  // px from the edge of the cell's pool (negative inside it); 1e9 = the cell has none
  shore(x, y) {
    const c = this.cell(Math.floor(x / CELL), Math.floor(y / CELL));
    let d = 1e9;
    if (c) for (const [px, py, r] of c) d = Math.min(d, Math.sqrt((x - px) * (x - px) + (y - py) * (y - py)) - r);
    return d;
  }
  pool(x, y) { return this.shore(block(x), block(y)) < 0; }
  // -1 hollow, 0 flat, 1 hill; the ground is flat at the start and round a pool
  level(x, y) {
    x = block(x); y = block(y);
    let f = clamp1((Math.sqrt(x * x + y * y) - SAFE_R) / RAMP);
    if (f === 0) return 0;
    f *= clamp1(this.shore(x, y) / SHORE);
    const u = x * 0.8 + y * 0.6, v = y * 0.8 - x * 0.6;            // the noise grid is turned, so its straight lines do not show as level edges
    const e = (noise(u, v, 150, this.salt + 11 | 0) * 0.75 + noise(u, v, 55, this.salt + 12 | 0) * 0.25 - 0.5) * f;
    return e > this.cfg.hill ? 1 : e < -this.cfg.hill ? -1 : 0;
  }
  // the speed factor of a walker at (x, y) heading (dx, dy): the slope, then the pool
  walk(x, y, dx, dy) {
    const a = this.level(x - dx * LOOK, y - dy * LOOK), b = this.level(x + dx * LOOK, y + dy * LOOK);
    const m = b > a ? UP : b < a ? DOWN : 1;
    return this.pool(x, y) ? m * (1 - this.cfg.slow) : m;
  }
}
