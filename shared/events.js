// Map events: a storm of Perun, falling rocks (its twin for the caves), the Wild Hunt, a blood moon, fog, falling stars.
// When one comes and where it strikes is a pure function of (dungeon id, tick, place): nothing is drawn from the run's rnd and nothing goes
// over the network, so the client (public/js/events-view.js), this sim and the Rust server (server-rs/src/events.rs, the same operations in
// the same order) all see the same bolts, lanes and stars. EVENTS in data.js says which events a dungeon has, in the order they come.
import { hash } from './terrain.js';

const SEC = 20;                                  // ticks a second (1 / DT)
export const EV_LEN = 20 * SEC, EV_WARN = 3 * SEC;   // an event lasts 20 s and is announced 3 s ahead
// the seconds an event starts at: between the stage bosses (single 1:00, 3:00, 5:00; team 2:00, 5:30, 9:00). A boss who still stands calls the
// event off, so an ordinary run gets about three of its four; after the last of these every EV_EVERY s from EV_LATE on (the endless part)
export const EV_AT = { single: [110, 155, 225, 265], multi: [75, 215, 290, 420, 500] };
export const EV_LATE = { single: 390, multi: 660 }, EV_EVERY = 90;

// storm and rocks: every BOLT_EVERY ticks one strike in BOLT_SHARE of the BOLT_CELL px cells, its circle on the ground the last BOLT_SEEN ticks before.
// Every cell has its own clock, up to BOLT_EVERY - 1 ticks late, so no two places strike as one (BOLT_N: the latest cell still ends in time)
export const BOLT_EVERY = 24, BOLT_SEEN = 20, BOLT_N = 15, BOLT_CELL = 110, BOLT_SHARE = 0.6, BOLT_R = 24;
// hunt: every WAVE ticks a new set of parallel lanes LANE_GAP px apart; shown for LANE_SEEN ticks, then RIDERS riders, RIDER_GAP px apart, run down
// each at RIDE px a tick for RIDE_N ticks. Their troops follow each other at exactly the way they ride, so every spot of a lane is passed once.
// Each lane's troop is LANE_SHIFT px ahead of its neighbour's, so the lanes are not ridden as one.
export const WAVE = 80, WAVES = 5, LANE_SEEN = 28, LANE_GAP = 200, LANE_HALF = 20, RIDE = 14, RIDE_N = 44, RIDERS = 4, RIDER_GAP = 32, LANE_SHIFT = 231;
// what a strike takes, as a share of max hp: from a monster, from a big one (elite, mini-boss), from a hero (never his last hp)
export const HIT = { storm: { foe: 0.4, big: 0.08, hero: 0.1 }, hunt: { foe: 0.15, big: 0.03, hero: 0.05 } };
export const MOON_SPEED = 1.2, MOON_XP = 1.5;    // blood moon: monsters 20 % faster, gems worth half as much again
export const FOG_FAR = 90;                       // fog: a monster farther than this from the nearest hero does not shoot
// star: one per STAR_CELL px cell; it falls for STAR_FALL ticks, starting up to STAR_SPREAD ticks into the event, a hero within STAR_R px for STAR_NEED ticks (not in one go) gets STAR_HEAL of his max hp and STAR_XP of a level, once
export const STAR_CELL = 300, STAR_FALL = 40, STAR_SPREAD = 100, STAR_R = 26, STAR_NEED = 60, STAR_HEAL = 0.25, STAR_XP = 0.5;

const mod = (a, m) => a - Math.floor(a / m) * m;

export class Events {
  constructor(dun, terr) { this.list = dun.events; this.mode = dun.mode; this.terr = terr; this.lanes = new Map(); }
  // the event of a tick: { n: which one of the run, kind, u: ticks since its start (negative while it is announced) }, or null
  at(tick) {
    if (!this.list.length) return null;
    const at = EV_AT[this.mode]; let n = 0;
    while (n < at.length && tick >= at[n] * SEC + EV_LEN) n++;
    let start = n < at.length ? at[n] * SEC : EV_LATE[this.mode] * SEC;
    if (n === at.length) { const k = Math.max(0, Math.floor((tick - EV_LEN - start) / (EV_EVERY * SEC)) + 1); n += k; start += k * EV_EVERY * SEC; }
    return tick >= start - EV_WARN ? { n, kind: this.list[n % this.list.length], u: tick - start } : null;
  }
  // a number 0..1 for a cell, the event n, its part s (a strike, a wave) and what it is for (k 0..7)
  roll(cx, cy, n, s, k) { return hash(cx, cy, this.terr.salt + 5000 + n * 256 + s * 8 + k | 0); }
  // the spot strike s of event n hits in the cell of (x, y): [x, y] or null. The circle never leaves its cell.
  bolt(n, s, x, y) {
    const cx = Math.floor(x / BOLT_CELL), cy = Math.floor(y / BOLT_CELL), w = BOLT_CELL - 2 * BOLT_R;
    if (this.roll(cx, cy, n, s, 0) >= BOLT_SHARE) return null;
    return [cx * BOLT_CELL + BOLT_R + this.roll(cx, cy, n, s, 1) * w, cy * BOLT_CELL + BOLT_R + this.roll(cx, cy, n, s, 2) * w];
  }
  // how many ticks late the clock of the cell of (x, y) runs
  lag(n, x, y) { return Math.floor(this.roll(Math.floor(x / BOLT_CELL), Math.floor(y / BOLT_CELL), n, 0, 6) * BOLT_EVERY); }
  // the circle that strikes the cell of (x, y) at tick u of event n: [x, y] or null
  falls(n, u, x, y) {
    const t = u - this.lag(n, x, y), s = Math.floor(t / BOLT_EVERY);
    return t >= 0 && s < BOLT_N && t - s * BOLT_EVERY === BOLT_EVERY - 1 ? this.bolt(n, s, x, y) : null;
  }
  // the tick the star of the cell of (x, y) is on the ground
  lands(n, x, y) { return STAR_FALL + Math.floor(this.roll(Math.floor(x / STAR_CELL), Math.floor(y / STAR_CELL), n, 0, 7) * STAR_SPREAD); }
  // the lanes of wave s of event n: the way they run (c, s, left or right and a little up or down), how far they are off the middle, where the riders start
  lane(n, s) {
    const key = n * 8 + s; let l = this.lanes.get(key);
    if (!l) {
      const m = this.roll(1, 0, n, s, 3) * 0.7 - 0.35, d = Math.sqrt(1 + m * m) * (this.roll(2, 0, n, s, 3) < 0.5 ? -1 : 1);
      this.lanes.set(key, l = { c: 1 / d, s: m / d, off: this.roll(3, 0, n, s, 3) * LANE_GAP, from: this.roll(4, 0, n, s, 3) * RIDE * RIDE_N });
    }
    return l;
  }
  // px from the middle of the nearest lane (its sign tells the side)
  across(l, x, y) { return mod(y * l.c - x * l.s - l.off + LANE_GAP / 2, LANE_GAP) - LANE_GAP / 2; }
  // does a rider pass (x, y) in tick r of the ride
  ridden(l, r, x, y) {
    if (Math.abs(this.across(l, x, y)) >= LANE_HALF) return false;
    const k = Math.floor((y * l.c - x * l.s - l.off + LANE_GAP / 2) / LANE_GAP);
    const a = mod(x * l.c + y * l.s - l.from - RIDE * r - LANE_SHIFT * k, RIDE * RIDE_N);
    for (let i = 0; i < RIDERS; i++) if (mod(a + i * RIDER_GAP, RIDE * RIDE_N) < RIDE) return true;
    return false;
  }
  // the star of a cell: the first of four spots clear of the pools and sites
  starOf(n, cx, cy) {
    let x = 0, y = 0;
    for (let k = 0; k < 4; k++) {
      x = (cx + 0.25 + this.roll(cx, cy, n, k, 4) * 0.5) * STAR_CELL; y = (cy + 0.25 + this.roll(cx, cy, n, k, 5) * 0.5) * STAR_CELL;
      if (this.terr.shore(x, y) >= STAR_R + 4) break;
    }
    return [x, y];
  }
  // the star nearest to (x, y)
  star(n, x, y) {
    const cx = Math.floor(x / STAR_CELL), cy = Math.floor(y / STAR_CELL); let best = null, bd = Infinity;
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) {
      const s = this.starOf(n, i, j), d = (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
}
