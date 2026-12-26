// Draws the map events of shared/events.js: the marks on the ground, the bolts and rocks, the riders of the hunt, the stars, the red and the misty air.
// Client only. The server sends nothing: the event, its spots and the hero's progress at a star follow from the tick of the snapshot, as in the sim.
// Cheap on a phone: every picture is painted once, a tint is one rectangle over the ground (under the sprites), the fog one drawImage. No screen flash.
import { Terrain } from '../shared/terrain.js';
import { Events, EV_LEN, EV_WARN, BOLT_EVERY, BOLT_SEEN, BOLT_N, BOLT_CELL, BOLT_R, WAVE, LANE_SEEN, LANE_GAP, LANE_HALF, RIDE, RIDE_N, RIDERS, RIDER_GAP, LANE_SHIFT, STAR_CELL, STAR_FALL, STAR_R, STAR_NEED } from '../shared/events.js';
import { stamp, dice } from './terrain-sites.js';
import { offChip, drawOffChip } from './offscreen.js';

const FOOT = 6;                                  // the ground is drawn 6 px lower than the sim counts it (terrain-view.js): a hero's feet decide
export const STAR_COL = '#bff4ff';
const NEAR = 130;                                // a strike this close to the hero is heard
// the air of an event: a colour over the ground (under the monsters, heroes and shots, which so stand out more)
export const TINT = { storm: [10, 14, 44, 0.34], rocks: [20, 12, 6, 0.24], hunt: [12, 26, 60, 0.34], moon: [120, 0, 16, 0.42], star: [14, 12, 52, 0.32] };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const cache = new Map();
const pic = (key, w, h, paint) => { let c = cache.get(key); if (!c) { c = canvas(w, h); paint(c.getContext('2d'), c); cache.set(key, c); } return c; };
const flip = (key, src) => pic(key, src.width, src.height, (g) => { g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); });

// ---- pictures ----
const RIDER = [
  '.............h....h.......', '.............hd..dh.......', '..............hhhh.....s..', '..............hrhr....s...', '......d......dhhhh...s....', '.....dbb....ddbbbbh.s.....',
  '....dbbbd..dbbbbbbbs......', '.......dbdbbbbbb.sb..hh...', '..h......dbbbbbbs...hhhh..', '.hhb......dbbbbs...hhrhhh.', '.hbbb...hhhbbbhhh.hhhbhhhh', 'hbb.bbhhhhhhhhhhhhhhbb.hh.', 'hb...bhhhhhhhhhhhhhbb.....', 'b....bbhhhhhhhhhhbbb......', '.....bbbbbbbbbbbbbb.......'];
const LEGS = [['....bbb..........bbbb.....', '..bbb..............bbb....', '.bb..................bbd..', 'd......................d..'], ['.....bbb........bbbb......', '......bbb......bb.bb......', '.......bbb....bb.bb.......', '........d......d..d.......']];
const HOUND = ['..............h.h.', '.h...........hhhhh', '.bh..........hrhhh', '..bhhhhhhhhhhhhbb.', '...hhhhhhhhhhhb...', '...bbhhhhhhbbb....'];
const PAWS = [['..bb..b....bb.bb..', '.bb..........b..b.', 'd................d'], ['...bbb....bbb.....', '....bbb..bb.b.....', '.....d...d..d.....']];
const GHOST = { h: '#e6f6ff', b: '#9cc6ea', d: '#5c86ba', r: '#ff5040', s: '#fff2c0' };
const ghost = (hound, fr, left) => {
  const rows = hound ? [...HOUND, ...PAWS[fr]] : [...RIDER, ...LEGS[fr]], k = `g${+hound}${fr}`, c = pic(k, rows[0].length, rows.length, (g) => stamp(g, rows, GHOST, 0, 0));
  return left ? flip(k + 'l', c) : c;
};
const ROCKS = [['....hhhhh...', '..hhhhbbbbb.', '.hhhbbbbbbd.', 'hhbbbbbbdbbd', 'hbbbbbbbbbdd', 'hbbdbbbbbbdd', '.bbbbbbbbddd', '.dbbbbbbddd.', '..dddddddd..'], ['...hhh..', '.hhbbbb.', 'hhbbbbbd', 'hbbbdbdd', '.bbbbddd', '..dddd..'], ['..hhhh.', 'hhbbbbd', 'hbbbbdd', '.bbdddd', '..ddd..']];
const ROCK_PAL = { h: '#a89c8c', b: '#7a7066', d: '#4a433c' }, FALL = [[-1, 1, 0], [-13, 4, 22], [11, 7, 40]];      // how far off the middle each one falls, and how much behind the first
const STAR = ['.....h.....', '.....h.....', '....hhh....', 'hhhhhwhhhhh', '.hhwwwwwhh.', '..hhwwwhh..', '..hhwwwhh..', '.hhhhhhhhh.', '.hhh...hhh.', '.h.......h.'];
const STAR_PAL = { h: '#ffe98a', w: '#fffdf0' };
// a disc of radius r painted by the distance from its middle: col(d) or null
const round = (key, r, col) => pic(key, 2 * r + 1, 2 * r + 1, (g) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const c = col(Math.sqrt(i * i + j * j), i, j); if (c) { g.fillStyle = c; g.fillRect(i + r, j + r, 1, 1); } } });
const MARK = { storm: ['255,232,90', '255,255,255'], rocks: ['255,170,80', '255,236,200'] };
// the circle of a coming strike; f 0..8: how far it has filled
const mark = (kind, f) => round(kind + f, BOLT_R, (d) => (d > BOLT_R + 0.3 ? null : d > BOLT_R - 1.6 ? `rgba(${MARK[kind][1]},0.9)` : d < BOLT_R * f / 8 ? `rgba(${MARK[kind][0]},0.5)` : `rgba(${MARK[kind][0]},0.2)`));
const scorch = () => round('scorch', 15, (d, i, j) => (d < 6 + dice(i, j, 1) * 9 && dice(i, j, 2) < 0.85 ? 'rgba(12,8,10,0.6)' : null));
const pool = () => round('pool', STAR_R, (d) => (d > STAR_R + 0.3 ? null : d > STAR_R - 1.4 ? 'rgba(191,244,255,0.8)' : `rgba(150,220,255,${d < 10 ? 0.4 : d < 18 ? 0.28 : 0.16})`));

export class EventView {
  constructor(dun, off = false) { this.off = off || !dun?.events?.length; this.ev = this.off ? null : new Events(dun, new Terrain(dun)); this.bossK = -1e9; this.k = -1; this.star = 0; this.starN = -1; this.said = -1; this.hit = -1; this.boom = -1e9; }

  // the event of tick k, the 3 s of its announcement included (u < 0), or null. A boss arena since the announcement or a won run calls it off (liveEvent in shared/sim.js).
  at(k) { const e = this.off ? null : this.ev.at(k); return e && this.bossK < Math.floor(k) - Math.floor(e.u) - EV_WARN ? e : null; }

  // a snapshot came. Returns what is new: { say: an event to announce, hit: a kind that has just struck near the hero }, or null
  push(snap, meId) {
    const k0 = this.k; this.k = snap.k;
    if (snap.ar || snap.won) this.bossK = snap.k;
    const e = this.at(snap.k); if (!e) return null;
    const me = snap.p.find((p) => p[0] === meId) || snap.p[0], out = {};
    if (this.said !== e.n) { this.said = e.n; this.star = 0; if (e.u < 0) out.say = e.kind; }
    if (e.kind === 'star' && this.starN !== e.n && !me[5]) {      // the same count as the sim's, so the ring fills with it
      const s = this.ev.star(e.n, me[1], me[2]), up = e.u - this.ev.lands(e.n, s[0], s[1]);
      if (up >= 0 && (s[0] - me[1]) ** 2 + (s[1] - me[2]) ** 2 < STAR_R * STAR_R) this.star += Math.min(up + 1, snap.k - k0);
      if (this.star >= STAR_NEED) { this.starN = e.n; this.star = 0; out.got = s; }
    }
    if (e.kind === 'hunt') {
      const s = Math.floor((e.u - LANE_SEEN) / WAVE);      // which wave has come last
      if (e.u >= 0 && s !== this.hit && s >= 0 && e.u % WAVE >= LANE_SEEN) { this.hit = s; out.hit = e.kind; }
    } else if (MARK[e.kind] && snap.k - this.boom >= 8 && this.near(e, me[1], me[2], Math.min(BOLT_EVERY, snap.k - k0))) { this.boom = snap.k; out.hit = e.kind; }
    return out;
  }
  // has a strike come down near (x, y) in the last d ticks
  near(e, x, y, d) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cx = x + i * BOLT_CELL, cy = y + j * BOLT_CELL, t = e.u - this.ev.lag(e.n, cx, cy) + 1, s = Math.floor(t / BOLT_EVERY);
      if (s < 1 || s > BOLT_N || s === Math.floor((t - d) / BOLT_EVERY)) continue;
      const b = this.ev.bolt(e.n, s - 1, cx, cy);
      if (b && (b[0] - x) ** 2 + (b[1] - y) ** 2 < NEAR * NEAR) return true;
    }
    return false;
  }
  // the cells in view, each on its own clock: put(ticks into its strike, the circle that has just come down or null, the coming one or null)
  strikes(e, camX, camY, W, H, put) {
    for (let y = Math.floor((camY - 30) / BOLT_CELL); y <= (camY + H + 30) / BOLT_CELL; y++) for (let x = Math.floor((camX - 30) / BOLT_CELL); x <= (camX + W + 30) / BOLT_CELL; x++) {
      const cx = (x + 0.5) * BOLT_CELL, cy = (y + 0.5) * BOLT_CELL, t = e.u - this.ev.lag(e.n, cx, cy), s = Math.floor(t / BOLT_EVERY);
      if (t < 0) continue;
      put(t - s * BOLT_EVERY, s > 0 && s <= BOLT_N ? this.ev.bolt(e.n, s - 1, cx, cy) : null, s < BOLT_N ? this.ev.bolt(e.n, s, cx, cy) : null);
    }
  }
  stars(e, camX, camY, W, H, put) {
    for (let y = Math.floor((camY - 40) / STAR_CELL); y <= (camY + H + 40) / STAR_CELL; y++) for (let x = Math.floor((camX - 40) / STAR_CELL); x <= (camX + W + 40) / STAR_CELL; x++) put(...this.ev.starOf(e.n, x, y));
  }

  // everything that lies on the ground, under the monsters. u: the event's time in ticks with its fraction; v = { camX, camY, W, H, sx, sy, now, still, low, bright }
  ground(ctx, e, v) {
    const { camX, camY, W, H, sx, sy } = v, u = e.u, T = TINT[e.kind];
    if (T) { ctx.fillStyle = `rgba(${T[0]},${T[1]},${T[2]},${(T[3] * air(u)).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
    if (MARK[e.kind] && u >= 0) {
      const old = scorch();
      this.strikes(e, camX, camY, W, H, (q, last, next) => {
        if (last) { ctx.globalAlpha = Math.max(0, 1 - q / BOLT_EVERY); ctx.drawImage(old, sx(last[0]) - 15, sy(last[1] + FOOT) - 15); }
        const w = q - (BOLT_EVERY - BOLT_SEEN);
        if (next && w >= 0) { ctx.globalAlpha = Math.min(1, 0.5 + w / 10); ctx.drawImage(mark(e.kind, Math.min(8, Math.floor(w / BOLT_SEEN * 9))), sx(next[0]) - BOLT_R, sy(next[1] + FOOT) - BOLT_R); }
      });
    } else if (e.kind === 'hunt' && u >= 0) {
      const w = u % WAVE, l = this.ev.lane(e.n, Math.floor(u / WAVE)), a = w < LANE_SEEN ? Math.min(1, w / 5) : w < LANE_SEEN + RIDE_N ? 0.65 : Math.max(0, 0.65 - (w - LANE_SEEN - RIDE_N) / 8);
      const half = LANE_HALF / Math.abs(l.c), gap = LANE_GAP / Math.abs(l.c), x0 = Math.floor(camX / 4) * 4, edge = v.bright ? '#1c2f5c' : '#cfeaff';
      const run = v.still ? 0 : u * 2.4 * Math.sign(l.c), bands = [], edges = [], heads = [], tails = [];   // collected first: one fill per colour, not three hundred fillRects
      for (let x = x0; x < camX + W + 4; x += 4) {
        const mid = ((x + 2) * l.s + l.off) / l.c + FOOT;
        for (let y = mid + Math.ceil((camY - half - mid) / gap) * gap; y < camY + H + half; y += gap) {
          const top = Math.round((y - half) / 2) * 2, h = Math.round(half) * 2, X = sx(x);
          bands.push(X, sy(top), 4, h);
          if ((x >> 2) & 1) edges.push(X, sy(top), 4, 1, X, sy(top + h - 1), 4, 1);
          const p = (((x - run) % 48) + 48) % 48, d = l.c > 0 ? 16 - p : p - 28;           // arrow heads that show which way they ride
          if (d >= 0 && d < 16) { heads.push(X, sy(y - d), 4, 3); tails.push(X, sy(y + d - 3), 4, 3); }   // apart: near the tip the two overlap and must add up
        }
      }
      const fill = (alpha, col, r) => { ctx.globalAlpha = alpha; ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < r.length; i += 4) ctx.rect(r[i], r[i + 1], r[i + 2], r[i + 3]); ctx.fill(); };
      fill((v.bright ? 0.3 : 0.2) * a, v.bright ? '#22407c' : '#9fd0ff', bands); fill(0.75 * a, edge, edges); fill(0.6 * a, edge, heads); fill(0.6 * a, edge, tails);
    } else if (e.kind === 'star' && this.starN !== e.n) this.stars(e, camX, camY, W, H, (x, y) => {
      const t = u - this.ev.lands(e.n, x, y) + STAR_FALL;       // ticks since this one began to fall
      if (t < 0 || u > EV_LEN) return;
      const g = pool(), X = sx(x), Y = sy(y + FOOT); ctx.globalAlpha = t < STAR_FALL ? 0.35 + 0.25 * Math.min(1, t / 10) : Math.min(1, (EV_LEN - u) / 10) * (v.still ? 0.9 : 0.8 + 0.2 * Math.sin(v.now / 300));
      ctx.drawImage(g, X - STAR_R, Y - STAR_R);
    });
    ctx.globalAlpha = 1;
  }

  // what flies above the monsters: bolts, rocks, riders, stars
  sky(ctx, e, v) {
    const { camX, camY, W, H, sx, sy, now, still } = v, u = e.u;
    if (u < 0) { ctx.globalAlpha = 1; return; }
    if (MARK[e.kind]) {
      const rock = (i, x, y) => { const im = pic('rock' + i, ROCKS[i][0].length, ROCKS[i].length, (g) => stamp(g, ROCKS[i], ROCK_PAL, 0, 0)); ctx.drawImage(im, sx(x + FALL[i][0]) - (im.width >> 1), sy(y + FALL[i][1] + FOOT) - im.height + 2); };
      this.strikes(e, camX, camY, W, H, (q, last, next) => {
        if (e.kind === 'storm') {
          if (last && q < 6) zigzag(ctx, sx(last[0]), sy(last[1] + FOOT), still ? 0.8 * (1 - q / 6) : q < 1.5 ? 1 : 1 - (q - 1.5) / 4.5, Math.round(last[0]));
          return;
        }
        if (next && q > BOLT_EVERY - 9) { const f = (BOLT_EVERY - q) / 9; ctx.globalAlpha = 1; for (let i = 0; i < 3; i++) rock(i, next[0], next[1] - f * f * (180 + FALL[i][2])); }
        if (last && q < 14) {      // they break, the dust spreads
          const [x, y] = last;
          ctx.globalAlpha = 1 - q / 14; if (q < 8) for (let i = 0; i < 3; i++) rock(i, x, y);
          ctx.fillStyle = '#c8baa4'; for (let i = 0; i < 9; i++) { const r = 6 + q * 1.4; ctx.fillRect(sx(x + Math.cos(i * 0.7) * r), sy(y + FOOT + Math.sin(i * 0.7) * r * 0.6), 2, 2); }
        }
      });
    } else if (e.kind === 'hunt') {
      const r = u % WAVE - LANE_SEEN; if (r < 0 || r >= RIDE_N + 4) { ctx.globalAlpha = 1; return; }
      const l = this.ev.lane(e.n, Math.floor(u / WAVE)), left = l.c < 0, G = RIDE * RIDE_N, mx = camX + W / 2, my = camY + H / 2, a0 = mx * l.c + my * l.s, q0 = my * l.c - mx * l.s;
      const fade = 0.92 * Math.min(1, r / 4, (RIDE_N + 4 - r) / 4), fr = still ? 0 : Math.floor(now / 90) & 1, reach = (W + H) / 2 + 40;
      for (let q = l.off + Math.ceil((q0 - reach - l.off) / LANE_GAP) * LANE_GAP; q < q0 + reach; q += LANE_GAP) for (let i = 0; i < RIDERS; i++) {
        let a = l.from + RIDE * r + LANE_SHIFT * Math.round((q - l.off) / LANE_GAP) - i * RIDER_GAP; a += Math.round((a0 - a) / G) * G;
        const x = a * l.c - q * l.s, y = a * l.s + q * l.c; if (x < camX - 30 || x > camX + W + 30 || y < camY - 30 || y > camY + H + 30) continue;
        const hound = i % 2 === 1, im = ghost(hound, (fr + i) & 1, left), X = sx(x) - (im.width >> 1), Y = sy(y + FOOT + (hound ? 7 : 3)) - im.height;
        ctx.fillStyle = '#9cc6ea'; for (let k = 1; k < 5; k++) { ctx.globalAlpha = fade * (0.34 - k * 0.07); ctx.fillRect(X + (left ? im.width - 4 + k * 7 : 4 - k * 7 - 6), Y + 5 + ((k * 5 + i * 3) % (im.height - 6)), 8, 2); }
        ctx.globalAlpha = fade; ctx.drawImage(im, X, Y);
      }
    } else if (e.kind === 'star' && this.starN !== e.n) this.stars(e, camX, camY, W, H, (x, y) => {
      const im = pic('star', 11, 10, (g) => stamp(g, STAR, STAR_PAL, 0, 0)), X = sx(x), Y = sy(y + FOOT), t = u - this.ev.lands(e.n, x, y) + STAR_FALL;
      if (t < 0) return;
      if (t < STAR_FALL) {                       // it comes down from the upper right with a tail
        const f = 1 - t / STAR_FALL; ctx.fillStyle = '#ffe98a';
        for (let k = 0; k < 9; k++) { ctx.globalAlpha = 0.6 - k * 0.06; ctx.fillRect(Math.round(X + f * 130 + k * 5), Math.round(Y - f * 230 - k * 9), k < 4 ? 3 : 2, k < 4 ? 3 : 2); }
        ctx.globalAlpha = 1; ctx.drawImage(im, Math.round(X + f * 130) - 5, Math.round(Y - f * 230) - 6);
      } else { ctx.globalAlpha = Math.min(1, (EV_LEN - u) / 10); ctx.drawImage(im, X - 5, Y - 8 - (still ? 0 : Math.round(Math.sin(now / 260) * 1.4))); }
    });
    else if (e.kind === 'moon' && !v.low) {      // embers drift up in the red air
      ctx.fillStyle = '#ff5a4a';
      for (let i = 0; i < 16; i++) { const t = still ? 0.5 : (now / 5200 + i * 0.37) % 1; ctx.globalAlpha = 0.55 * Math.sin(t * Math.PI); ctx.fillRect((((i * 61 - camX * 0.6) % W) + W) % W, (((i * 97 - t * 90 - camY * 0.6) % H) + H) % H, 1 + (i & 1), 1 + (i & 1)); }
    }
    ctx.globalAlpha = 1;
  }

  // the hero's own part of a star: the ring that fills while he stands by it, and the way to the nearest one
  guide(ctx, e, v, hx, hy, ins) {
    if (e.kind !== 'star' || this.starN === e.n || e.u < 0) return;
    const { W, H, sx, sy, now, still } = v, [x, y] = this.ev.star(e.n, hx, hy), X = sx(x), Y = sy(y + FOOT);
    if (e.u < this.ev.lands(e.n, x, y) - STAR_FALL) return;      // nothing to walk to yet
    if (this.star > 0) { const n = 28, on = Math.round(this.star / STAR_NEED * n); for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / n * 6.2832; ctx.fillStyle = i < on ? '#fff6b0' : 'rgba(0,0,0,0.55)'; ctx.fillRect(Math.round(X + Math.cos(a) * 21) - 1, Math.round(Y + Math.sin(a) * 21) - 1, 3, 3); } }
    const ch = offChip(X, Y, W, H, 0, ins); if (!ch) return;
    drawOffChip(ctx, ch, STAR_COL); ctx.globalAlpha = 1;
    const im = pic('star', 11, 10, (g) => stamp(g, STAR, STAR_PAL, 0, 0)), d = 14 + (still ? 0 : Math.sin(now / 200) * 1.5);
    ctx.drawImage(im, Math.round(ch.x - Math.cos(ch.a) * d) - 5, Math.round(ch.y - Math.sin(ch.a) * d) - 5);
  }

  // the fog round the hero at the canvas px (hx, hy); avg = the mean colour of the floor (0..1). Drawn over the monsters, under the shots and the marks of danger.
  fog(ctx, e, v, hx, hy, avg) {
    if (e.kind !== 'fog') return;
    const { W, H, now, still, low } = v, h = 150, S = 2 * h, rgb = avg.map((c) => Math.round(Math.min(205, c * 255 * 0.7 + 92))).join(','), thick = `rgba(${rgb},0.93)`;
    const im = pic('fog' + rgb, S, S, (g) => {
      if (!g.createRadialGradient) return;       // the unit-test canvas stub has no gradients
      const gr = g.createRadialGradient(h, h, 48, h, h, h); gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.35, `rgba(${rgb},0.45)`); gr.addColorStop(0.75, `rgba(${rgb},0.86)`); gr.addColorStop(1, thick);
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
    });
    const a = air(e.u), x0 = Math.round(hx - h), y0 = Math.round(hy - h), top = Math.max(0, y0), end = Math.min(H, y0 + S);
    ctx.globalAlpha = a; ctx.drawImage(im, x0, y0); ctx.fillStyle = thick;      // the clearing round the hero, and plain fog on the four sides of it
    if (top > 0) ctx.fillRect(0, 0, W, top); if (end < H) ctx.fillRect(0, end, W, H - end); if (x0 > 0) ctx.fillRect(0, top, x0, end - top); if (x0 + S < W) ctx.fillRect(x0 + S, top, W - x0 - S, end - top);
    if (!low) { ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.09 * a; for (let i = 0; i < 7; i++) { const w = 46 + (i * 23) % 40, x = ((((i * 71 + (still ? 0 : now / (60 + i * 9))) % (W + w)) + W + w) % (W + w)) - w, y = H * (i + 0.5) / 7; if (Math.abs(y - hy) < 46) continue; ctx.fillRect(Math.round(x), Math.round(y), w, 5); ctx.fillRect(Math.round(x + 8), Math.round(y) - 3, w - 20, 3); } }
    ctx.globalAlpha = 1;
  }
}
// how much of its air an event has: it comes in the last second of the announcement and goes in the last one of its own
export const air = (u) => Math.max(0, Math.min(1, (u + 20) / 20, (EV_LEN - u) / 20));

// a bolt from the sky down to (x, y): one of four pictures, 60 px wide and as high as any view, painted once
const BOLT_H = 520;
const boltPic = (i) => pic('bolt' + i, 60, BOLT_H, (g) => {
  let px = 30, side = 1; const pts = [[px, BOLT_H]];
  for (let k = 0, q = BOLT_H; q > 0; k++) { q -= 12 + dice(i, k, 3) * 10; side = -side; px = Math.min(52, Math.max(8, px + side * (3 + dice(i, k, 4) * 8) + (dice(i, k, 5) - 0.5) * 5)); pts.push([px, q]); }
  for (const [w, col] of [[7, 'rgba(122,184,255,0.28)'], [3, '#fff3a0'], [1, '#ffffff']]) {
    g.fillStyle = col;
    for (let k = 1; k < pts.length; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k], n = Math.ceil((y0 - y1) / 2); for (let j = 0; j < n; j++) g.fillRect(Math.round(x0 + (x1 - x0) * j / n - w / 2), Math.round(y0 - (y0 - y1) * (j + 1) / n), w, 2); }
  }
});
function zigzag(ctx, x, y, a, seed) {
  ctx.globalAlpha = a; ctx.drawImage(boltPic(seed & 3), x - 30, y - BOLT_H); ctx.fillStyle = '#fff3a0';
  for (let i = 0; i < 8; i++) { const r = 5 + (1 - a) * 14; ctx.fillRect(Math.round(x + Math.cos(i * 0.79) * r), Math.round(y + Math.sin(i * 0.79) * r * 0.6), 2, 2); }
}
