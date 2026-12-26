// Draws the terrain of shared/terrain.js (its sites and roads: terrain-sites.js): heights as three shades of the dungeon's own floor, lit from the
// north-west (a lit lip where the ground rises, a cliff with its shadow where it falls to the south), and the pools. No outlines. Client only. Everything still is painted once onto small canvases (a chunk of
// ground with its floor, pools and sites on it, all opaque) and only the chunks in view are copied each frame; the moving part is a handful of glints per pool.
import { Terrain, BLOCK, CELL, PATCH, COVER, BRIDGE_HALF, HILL_RANGE, ROAD_FAST, COVER_SLOW, SPRING_TO, CIRCLE_DMG, RING_XP } from '../shared/terrain.js';
import { POOLS } from '../shared/data.js';
import { siteArt, bonePit, live, roadCols, roadBlock, hand, tuft, dice, falling, planks } from './terrain-sites.js';
import { tuneHex } from './biome.js';

export const FOOT = 6;          // the sim counts a hero's middle, his feet are drawn lower: the ground is drawn 6 px lower too, so the feet decide
export const CHUNK = 128;       // world px per ground chunk
const FALL_MS = 450;            // a tree tips over, a skull heap bursts
const MAX_CHUNKS = 48, MAX_POOLS = 48, N = CHUNK / BLOCK;
// the tones of the heights for a floor colour. How far they stand from the floor depends on how light it is: a dark floor cannot get much darker, so its
// hills and lips are lifted more; a bright one (meadow, glacier) hardly gets lighter, so bullets and gems still stand out, and its hollows carry the contrast
export function heightTones(hex) {
  const rgb = (h) => [1, 3, 5].map((o) => parseInt(h.substr(o, 2), 16)), c = rgb(hex), L = (Math.max(...c) + Math.min(...c)) / 510, dark = Math.min(1, Math.max(0, (0.36 - L) / 0.24));
  const lift = (by, a) => `rgba(${rgb(tuneHex(hex, 1.15, (L + by) / Math.max(L, 0.02)))},${a})`, black = (a) => `rgba(0,0,0,${a.toFixed(2)})`;
  return { hill: lift(0.02 + 0.09 * dark, (0.5 + 0.25 * dark).toFixed(2)), hollow: black(0.24 + 0.18 * dark), lip: lift(0.17 + 0.05 * dark, 0.8), glow: lift(0.12 + 0.04 * dark, 0.55),
    cliff: black(0.5 + 0.08 * dark), rock: lift(0.03 + 0.05 * dark, 0.5), shade: black(0.3), soft: black(0.15) };
}
// rim = the shallow blocks, deep = further in, core = the middle, fleck = short still streaks (ripples, crust plates, cracks, weed),
// bank = the shaded north side (the pool lies below the ground), glint = the moving light.
// lava is dark red with black crust plates: the warm hazards are flat bright orange discs with a white or yellow ring, so the two do not mix
export const POOL_COL = {
  water: { rim: '#34799a', deep: '#286788', core: '#205674', fleck: '#4590b0', bank: '#173f58', glint: '#b8ecff' },
  flood: { rim: '#2c6f86', deep: '#1d5470', core: '#143f5a', fleck: '#3f8fae', bank: '#0f3247', glint: '#d8f6ff', edge: '#a8e4f2' },   // what Vodník raises: deeper than a pool of the map, foam on its edge
  lava: { rim: '#4c1210', deep: '#6c1c0c', core: '#8c300c', fleck: '#3a0f0c', bank: '#3a0a0a', glint: '#ffb347', edge: '#d8480e' },
  cold: { rim: '#3a2c2a', deep: '#46332f', core: '#4c3833', fleck: '#2c2020', bank: '#241a1a', glint: '#5a4540' },     // lava while a boss arena stands: a crust that burns nobody
  ice: { rim: '#4d7690', deep: '#57829c', core: '#5f8ba6', fleck: '#a9cfe0', bank: '#45697f', glint: '#f4fdff' },
  bog: { rim: '#4a4420', deep: '#3a3818', core: '#302f13', fleck: '#5c6428', bank: '#24220e', glint: '#8f9a4a' },
  bones: { rim: '#2e261d', deep: '#19140f', core: '#110d0a', fleck: '#2e281f', bank: '#070504', glint: '' },      // no glints: bones and hands (terrain-sites.js)
  tar: { rim: '#241c1c', deep: '#1a1416', core: '#120e10', fleck: '#3a3032', bank: '#0c0a0b', glint: '#8a7a78' },
};

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// repeat patterns of the floor tile(s) over a canvas g whose corner is the world point (x, y): the same places render.js tiles them
function tile(g, p, x, y, w, h) {
  const s = p.size || 128, ox = ((x % s) + s) % s, oy = ((y % s) + s) % s;
  g.save(); g.fillStyle = p; g.translate(-ox, -oy); g.fillRect(ox, oy, w, h); g.restore();
}
const keep = (map, max, key, make) => {      // a small cache: the oldest entry goes when it is full
  let v = map.get(key);
  if (v === undefined) { if (map.size >= max) map.delete(map.keys().next().value); map.set(key, v = make()); }
  return v;
};
// fills the blocks of a w x h grid by colour (col(i, j), null = nothing), one rectangle per run of equal blocks in a row
function paint(x, w, h, col) {
  for (let j = 0; j < h; j++) for (let i = 0, k; i < w; i = k) {
    const c = col(i, j);
    for (k = i + 1; k < w && col(k, j) === c; k++);
    if (c) { x.fillStyle = c; x.fillRect(i * BLOCK, j * BLOCK, (k - i) * BLOCK, BLOCK); }
  }
}

// the ground at (x, y) as the HUD badge names it: the pool's kind, 'cold' (lava while a boss arena stands), the site, 'hill', 'road', 'hillroad' or '' (nothing special)
export function groundUnder(t, x, y, cold) {
  const k = t.under(x, y);
  if (k === 'pool') { const deep = t.deep(x, y); return t.cfg.pool === 'lava' ? (cold && !deep ? 'cold' : 'lava') : t.cfg.pool === 'water' && deep ? 'flood' : t.cfg.pool; }   // deep: a boss's pool
  if (k) return k === 'holy' && cold ? '' : k;
  return (t.level(x, y) > 0 ? 'hill' : '') + (t.road(x, y) ? 'road' : '');
}
// the numbers of a badge, in per cent: {n} and {m} of its text
const pc = (v) => Math.round(v * 100);
const NUM = { hill: [pc(HILL_RANGE - 1)], road: [pc(ROAD_FAST - 1)], hillroad: [pc(HILL_RANGE - 1), pc(ROAD_FAST - 1)], wood: [pc(COVER_SLOW)], skulls: [pc(COVER_SLOW)], spring: [pc(SPRING_TO)], circle: [pc(CIRCLE_DMG - 1)], ring: [pc(RING_XP - 1)], holy: [], bridge: [], flood: [], cold: [pc(POOLS.lava.slow)] };
for (const [k, p] of Object.entries(POOLS)) NUM[k] = [pc(p.slow), pc(p.foe)];
export const terText = (t, k) => t('ter_' + k).replace('{n}', NUM[k][0]).replace('{m}', NUM[k][1]);
export const HELP_KINDS = ['road', 'wood', 'spring', 'circle', 'ring', 'bones', 'skulls', 'holy', 'bridge'];   // the lines of the help card
const MARKS = new Set(['spring', 'circle', 'ring']), MARK_R = 1000;       // the rare sites the minimap shows (MM_RANGE of minimap.js)

export class TerrainView {
  constructor(dun) {
    this.tone = heightTones(dun.bg[2]);
    this.roads = roadCols(dun); this.id = dun.id; this.t = new Terrain(dun); this.kind = dun.terrain.pool; this.chunks = new Map(); this.pools = new Map(); this.reliefs = new Map(); this.falls = []; this.floorKey = ''; this.spills = new Map(); this.wet = new Map();
  }

  makeChunk(cx, cy) {
    const c = canvas(CHUNK, CHUNK), g = c.getContext('2d'), W = N + 2, T = this.tone, lv = new Int8Array(W * (N + 4));     // with 3 rows more to the north, 1 to each other side
    for (let j = 0; j < N + 4; j++) for (let i = 0; i < W; i++) lv[j * W + i] = this.t.level(cx * CHUNK + (i - 1) * BLOCK, cy * CHUNK + (j - 3) * BLOCK);
    const at = (i, j) => lv[(j + 3) * W + i + 1];
    if (this.t.cfg.road) {
      const rd = new Uint8Array((N + 2) * (N + 2)), on = (i, j) => rd[(j + 1) * (N + 2) + i + 1];
      for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) rd[(j + 1) * (N + 2) + i + 1] = this.t.road(cx * CHUNK + i * BLOCK, cy * CHUNK + j * BLOCK);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (on(i, j)) roadBlock(g, this.roads, i * BLOCK, j * BLOCK, cx * N + i, cy * N + j, !on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1));
    }
    paint(g, N, N, (i, j) => (at(i, j) > 0 ? T.hill : at(i, j) < 0 ? T.hollow : null));
    paint(g, N, N, (i, j) => { const v = at(i, j); return at(i, j - 1) > v ? T.cliff : at(i, j - 2) > v ? T.shade : at(i, j - 3) > v ? T.soft : null; });   // the step down seen from the south, and its shadow
    const px = (col, i, j, x, y, w, h) => { g.fillStyle = col; g.fillRect(i * BLOCK + x, j * BLOCK + y, w, h); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const v = at(i, j), n = at(i, j - 1), w = at(i - 1, j), u = dice(cx * N + i, cy * N + j, 9);
      if (n > v) { if (u < 0.55) px(T.rock, i, j, Math.floor(u * 6), 0, 1, u < 0.25 ? 4 : 2); }     // streaks of rock down the cliff
      else if (n < v) px(T.lip, i, j, 0, 0, 4, 2);                                                  // the ground rises here: a lit lip
      if (at(i, j + 1) < v) px(T.glow, i, j, 0, 3, 4, 1);                                           // the brink above a cliff
      if (w < v) px(T.glow, i, j, 0, 0, 1, 4); else if (w > v) px(T.shade, i, j, 0, 0, 2, 4);
      if (at(i + 1, j) < v) px(T.shade, i, j, 3, 0, 1, 4);
      if (v && n === v && w === v && u > 0.965) { px(v > 0 ? T.glow : T.shade, i, j, 0, 1, 3, 1); px(v > 0 ? T.glow : T.shade, i, j, 1, v > 0 ? 0 : 2, 1, 1); }   // sparse marks: tips of light on a hill, dents in a hollow
    }
    return c;
  }

  makePool(cx, cy, cold) {
    const s = this.t.spot(cx, cy), discs = s?.d;
    if (!s) return null;
    if (s.k !== 'pool') return siteArt(s, (x, y) => this.t.shore(x, y), this.id, COVER.has(s.k) && this.t.gone.size ? (x, y) => this.t.gone.has(this.t.patch(s, x, y)[2]) : undefined);
    const lo = (k) => Math.floor(Math.min(...discs.map((d) => d[k] - d[2])) / BLOCK) * BLOCK, hi = (k) => Math.ceil(Math.max(...discs.map((d) => d[k] + d[2])) / BLOCK) * BLOCK;
    const rim = s.b ? BLOCK : 0, x0 = lo(0) - rim, y0 = lo(1) - rim, w = (hi(0) + rim - x0) / BLOCK, h = (hi(1) + rim - y0) / BLOCK, col = POOL_COL[cold ? 'cold' : this.kind];
    const c = canvas(w * BLOCK, h * BLOCK), g = c.getContext('2d'), d = (i, j) => this.t.shore((i + 0.5) * BLOCK + x0, (j + 0.5) * BLOCK + y0);
    paint(g, w, h, (i, j) => {
      const s = d(i, j);
      return s >= 0 ? null : d(i, j - 1) >= 0 ? col.bank : s > -5 ? col.rim : j % 3 === 1 && (i + j * 5) % 9 < 2 ? col.fleck : s > -14 ? col.deep : col.core;
    });
    if (this.kind === 'bones') return { k: 'bones', c, x: x0, y: y0, spots: bonePit(g, (x, y) => this.t.shore(x, y), x0, y0, w * BLOCK, h * BLOCK) };
    const over = s.b ? (i, j) => Math.abs((s.b[0] ? x0 + i * BLOCK : y0 + j * BLOCK) + BLOCK / 2 - s.b[1]) < BRIDGE_HALF : () => false;
    if (s.b) {                               // the footbridge: the blocks the sim counts, one block on the bank at each end
      let i0 = w, i1 = -1, j0 = h, j1 = -1;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (over(i, j) && d(i, j) < 0) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
      if (s.b[0]) { j0--; j1++; } else { i0--; i1++; }
      planks(g, i0 * BLOCK, j0 * BLOCK, (i1 - i0 + 1) * BLOCK, (j1 - j0 + 1) * BLOCK, !!s.b[0]);
    }
    const spots = [];                        // where the glints sit: blocks of deep water on a loose grid
    for (let j = 2; j < h - 1; j += 3) for (let i = 1 + (j % 2) * 2; i < w - 1; i += 5) if (d(i, j) < -7 && !over(i, j)) spots.push([x0 + i * BLOCK, y0 + j * BLOCK, (i * 7 + j * 13) % 11]);
    return { c, x: x0, y: y0, spots, glint: col.glint };
  }

  // one opaque piece of the ground: the floor tiles, the heights and roads, then the pools and sites of the cells that reach into it
  bake(cx, cy, cold, floor) {
    const c = canvas(CHUNK, CHUNK), g = c.getContext('2d', { alpha: false }), x0 = cx * CHUNK, y0 = cy * CHUNK;
    g.imageSmoothingEnabled = false;
    for (const p of floor) tile(g, p, x0, y0 + FOOT, CHUNK, CHUNK);
    g.drawImage(this.t.covers ? keep(this.reliefs, MAX_CHUNKS, cx + ',' + cy, () => this.makeChunk(cx, cy)) : this.makeChunk(cx, cy), 0, 0);   // kept where trees or skulls can fall: a piece is baked again then
    for (let j = Math.floor(y0 / CELL); j <= Math.floor((y0 + CHUNK - 1) / CELL); j++) for (let i = Math.floor(x0 / CELL); i <= Math.floor((x0 + CHUNK - 1) / CELL); i++) {
      const p = this.pool(i, j, cold);
      if (p) g.drawImage(p.c, p.x - x0, p.y - y0);
    }
    return c;
  }

  pool(cx, cy, cold) { return keep(this.pools, MAX_POOLS, cx + ',' + cy + (cold ? 'c' : ''), () => this.makePool(cx, cy, cold)); }

  // tb of a snapshot: the patches near the hero whose tree or skull heap is gone. What is new here falls (quiet: it had fallen before I came) and its ground is baked again
  fallen(tb, now, quiet = false) {
    for (let i = 0; i < tb.length; i += 2) {
      const x = (tb[i] + 0.5) * PATCH, y = (tb[i + 1] + 0.5) * PATCH, cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), s = this.t.spot(cx, cy);
      if (!s || !this.t.fell(tb[i], tb[i + 1])) continue;
      this.wet.clear(); this.spills.clear();                              // a boss's water runs over that ground now
      const p = this.pool(cx, cy, false), own = tb[i] * 65536 + tb[i + 1];
      if (!quiet) { if (s.k === 'skulls') this.falls.push({ k: 'skulls', x: s.d[0][0], y: s.d[0][1], r: s.d[0][2], t0: now }); else for (const [a, b, left] of p.trees) if (this.t.patch(s, a, b)[2] === own) this.falls.push({ k: 'wood', x: a, y: b, left, t0: now }); }
      for (const c of ['', 'c']) {
        this.pools.delete(cx + ',' + cy + c);
        for (let j = Math.floor(p.y / CHUNK); j <= Math.floor((p.y + p.c.height) / CHUNK); j++) for (let q = Math.floor(p.x / CHUNK); q <= Math.floor((p.x + p.c.width) / CHUNK); q++) this.chunks.delete(q + ',' + j + c);
      }
    }
  }

  // fl of a snapshot: the pools a boss has poured. This Terrain has them too, so the predicted walk and the badge know them
  pour(fl = []) { this.t.spill = fl.map(([x, y, r, a, line]) => ({ x, y, r, b: a === undefined ? null : [a, line] })); }

  // the picture of a boss's pool s among the ones that touch it (near, s too): one surface, the blocks the sim counts; hills, sites and bridges stay dry
  makeSpill(s, near) {
    const n = Math.ceil(s.r * 2 / BLOCK) + 3, x0 = (Math.floor((s.x - s.r) / BLOCK) - 1) * BLOCK, y0 = (Math.floor((s.y - s.r) / BLOCK) - 1) * BLOCK;
    const c = canvas(n * BLOCK, n * BLOCK), g = c.getContext('2d'), col = POOL_COL[this.kind === 'water' ? 'flood' : this.kind], depth = new Float32Array(n * n), spots = [];
    const at = (i) => (i + 0.5) * BLOCK, over = (q, X, Y) => q.b && Math.abs((q.b[0] ? X : Y) - q.b[1]) < BRIDGE_HALF, d = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? 0 : depth[j * n + i]), away = (i, j) => Math.hypot(x0 + at(i) - s.x, y0 + at(j) - s.y);
    let i0 = n, i1 = -1, j0 = n, j1 = -1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const X = x0 + at(i), Y = y0 + at(j); let m = 0;
      if (away(i, j) >= s.r + BLOCK || !keep(this.wet, 40000, X * 65536 + Y, () => { const k = this.t.ground(X, Y); return (!k || k === 'pool' || k === 'bridge') && this.t.level(X, Y) <= 0; })) continue;
      for (const q of near) {
        const e = q.r - Math.hypot(X - q.x, Y - q.y); if (e <= 0) continue;
        if (!over(q, X, Y)) { m = Math.max(m, e); continue; }
        m = -1e9; if (q === s) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
        break;
      }
      if (m > 0 && this.t.ground(X, Y) === 'bridge') m = 0;
      depth[j * n + i] = Math.max(0, m);
    }
    paint(g, n, n, (i, j) => {
      const e = d(i, j);
      return !e || away(i, j) >= s.r ? null : !d(i, j - 1) ? col.bank : e < 4 && (i + j * 3) % 5 < 3 ? col.edge || col.rim : e < 8 ? col.rim : j % 3 === 1 && (i + j * 5) % 9 < 2 ? col.fleck : e < 18 ? col.deep : col.core;
    });
    if (i1 >= 0) { if (s.b[0]) { j0--; j1++; } else { i0--; i1++; } planks(g, i0 * BLOCK, j0 * BLOCK, (i1 - i0 + 1) * BLOCK, (j1 - j0 + 1) * BLOCK, !!s.b[0]); }
    for (let j = 1; j < n - 1; j += 3) for (let i = 1 + (j % 2) * 2; i < n - 1; i += 4) if (d(i, j) > 5) spots.push([x0 + i * BLOCK, y0 + j * BLOCK, (i * 7 + j * 13) % 11]);
    return { c, x: x0, y: y0, spots, glint: col.glint };
  }

  glints(ctx, p, sx, sy, now, still) {
    ctx.fillStyle = p.glint;
    for (const [x, y, ph] of p.spots) {
      const u = still ? 0.5 : (now / 2600 + ph / 11) % 1, a = Math.sin(u * Math.PI);
      ctx.globalAlpha = 0.75 * a;
      ctx.fillRect(sx(x + Math.round(u * 4)), sy(y + FOOT), 1 + Math.round(a * 4), 1);
    }
    ctx.globalAlpha = 1;
  }

  // camX, camY: the world point of the canvas corner; sx, sy: world -> canvas px (render.js). low: no glints; still: glints that do not move; cold: a boss arena stands; floor: the floor patterns under it all (render.js)
  draw(ctx, camX, camY, W, H, sx, sy, now, { low = false, still = false, cold = false, floor = [] } = {}) {
    const arena = cold; cold = cold && this.kind === 'lava';
    if (this.floorKey !== floor.length + '') { this.floorKey = floor.length + ''; this.chunks.clear(); }   // the HD patches come and go with the graphics setting
    const y0 = camY - FOOT, cx0 = Math.floor(camX / CHUNK), cx1 = Math.floor((camX + W) / CHUNK), cy0 = Math.floor(y0 / CHUNK), cy1 = Math.floor((y0 + H) / CHUNK);
    let spare = 1;                           // chunks just out of view are made ahead, one a frame, so a step never needs a whole row at once
    for (let cy = cy0 - 1; cy <= cy1 + 1; cy++) for (let cx = cx0 - 1; cx <= cx1 + 1; cx++) {
      const seen = cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1, key = cx + ',' + cy + (cold ? 'c' : '');
      if (!seen && (this.chunks.has(key) || spare-- <= 0)) continue;
      const c = keep(this.chunks, MAX_CHUNKS, key, () => this.bake(cx, cy, cold, floor));
      if (seen) ctx.drawImage(c, sx(cx * CHUNK), sy(cy * CHUNK + FOOT));
    }
    for (let cy = Math.floor(y0 / CELL); cy <= Math.floor((y0 + H) / CELL); cy++) for (let cx = Math.floor(camX / CELL); cx <= Math.floor((camX + W) / CELL); cx++) {
      const p = this.pool(cx, cy, cold);
      if (!p) continue;
      if (p.k) { if (!low || p.k === 'bones' || p.k === 'holy') live(ctx, p, sx, sy, FOOT, now, still || low, arena); continue; }
      if (!low && !cold) this.glints(ctx, p, sx, sy, now, still);
    }
    for (const s of this.t.spill) {           // a boss's pools: painted again each time one of them has spread 2 px
      if (s.x + s.r < camX || s.x - s.r > camX + W || s.y + s.r < y0 || s.y - s.r > y0 + H) continue;
      const near = this.t.spill.filter((q) => Math.hypot(q.x - s.x, q.y - s.y) < q.r + s.r + 8), key = [s, ...near].map((q) => [q.x, q.y, Math.floor(q.r / 2)]).join();
      const p = keep(this.spills, 40, key, () => this.makeSpill(s, near));
      ctx.drawImage(p.c, sx(p.x), sy(p.y + FOOT));
      if (!low) this.glints(ctx, p, sx, sy, now, still);
    }
    if (this.falls.length) {
      this.falls = still ? [] : this.falls.filter((f) => now - f.t0 < FALL_MS);
      for (const f of this.falls) falling(ctx, f, sx(f.x), sy(f.y + FOOT), Math.max(0, (now - f.t0) / FALL_MS), this.id);
    }
  }

  // what covers the feet of someone who walks at (x, y), drawn over him at the canvas px (px, py) = the ground under his feet: twigs in a wood, a grabbing hand in a bone pit
  feet(ctx, x, y, px, py, now, still) {
    const k = this.t.under(x, y);
    if (k === 'wood') ctx.drawImage(tuft(this.id), px - 5, py - 3);
    else if (k === 'pool' && this.kind === 'bones') { const n = still ? 1 : Math.floor(now / 260 + x) & 1; ctx.drawImage(hand(n), px - 5, py - 5); ctx.drawImage(hand(1 - n), px + 1, py - 4); }
  }

  // the springs, stone circles and witch rings within the minimap's range of the cell of (x, y): [[x, y, kind]], made once per cell
  marks(x, y) {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), key = cx + ',' + cy, n = Math.ceil(MARK_R / CELL);
    if (this.markKey === key) return this.markList;
    this.markKey = key; this.markList = [];
    for (let i = cx - n; i <= cx + n; i++) for (let j = cy - n; j <= cy + n; j++) { const s = this.t.spot(i, j); if (s && MARKS.has(s.k)) this.markList.push([s.d[0][0], s.d[0][1], s.k]); }
    return this.markList;
  }
}
