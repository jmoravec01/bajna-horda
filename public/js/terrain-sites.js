// The pictures of the sites and roads of shared/terrain.js: woods, skull heaps, springs, stone circles, witch rings, holy ground, bone pits.
// Client only. Each still picture is painted once on its own canvas (terrain-view.js caches it), live() draws the few moving pixels. No outlines.
import { BLOCK } from '../shared/terrain.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// a small deterministic 0..1 for the decoration of a spot
export const dice = (x, y, k = 0) => { let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(k + 1, 0x9e3779b9); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
// paints rows of letters at (x, y); a letter without a colour in pal is left out
export function stamp(g, rows, pal, x, y) {
  for (let j = 0; j < rows.length; j++) for (let i = 0, k; i < rows[j].length; i = k) {
    const c = rows[j][i];
    for (k = i + 1; rows[j][k] === c; k++);
    if (pal[c]) { g.fillStyle = pal[c]; g.fillRect(x + i, y + j, k - i, 1); }
  }
}

const FIR = ['.....h.....', '....hbd....', '....hbd....', '...hhbbd...', '..hhbbbdd..', '....hbd....', '...hbbbd...', '..hhbbbdd..', '.hhbbbbbdd.', '...hbbbd...', '..hhbbbbd..', '.hhbbbbbdd.', 'hhbbbbbbddd', '.....t.....', '.....t.....'];
const BUSH = ['...hhb...', '.hhbbbb..', 'hhbbbbbd.', 'hbbbbbbdd', '.bbbbddd.'];
const SKULL = ['.hhcc.', 'hccccs', 'ckckcs', 'ccccss', '.csc..'];
const STONE = ['..hhb..', '.hhbbd.', '.hbbbd.', '.hbgbd.', '.hgbgd.', 'hhbgbdd', 'hbbbbdd', 'hbbbbdd', 'hbbbbdd', '.bbbdd.'];
const SHROOM = ['..rrr..', '.rwrrq.', 'rrrrwrq', 'rwrrrqq', '..sss..', '..ss...'];
const CANDLE = ['.w.', 'www', 'wwv', 'wwv', 'wwv', 'vvv'];
const STUMP = ['.ccc.', 'crrrc', 'bcccb', 'bbbbb', '.b.b.'];
const LOG = ['....h...h....', '...hbh.hbh...', 'ctttbbhbbbbh.', 'cttttbbbbbbbb', '...dbd.dbd...', '....d...d....'];   // a fir on its side, its cut end to the left
const FEMUR = ['cc....cc', '.cccccc.', 'cc....cs'], RIBS = ['c.c.c.', 'cccccc', 's.s.s.'];
export const HANDS = [['c.c.c.', 'c.c.cc', '.cccc.', '..cs..', '..cs..'], ['......', '.cccc.', 'cc.c.c', '.cccc.', '..cs..']];   // open, grabbing
const BONE = { h: '#b8ab8c', c: '#a0947a', s: '#766b55', k: '#16110e' };
const HAND = { c: '#d6caa8', s: '#978a6c' };
const SNOWY = new Set(['s9', 's12', 'r4']);
export const FIR_PAL = (id) => (SNOWY.has(id) ? { h: '#a9bfcc', b: '#3c6a5c', d: '#234a42', t: '#3a2a1c' } : { h: '#417f42', b: '#2b6234', d: '#184524', t: '#3a2818' });
export const FLOOR = { wood: 'rgba(6,22,10,0.42)', skulls: '#2a251e', ring: 'rgba(16,58,26,0.5)', circle: 'rgba(196,176,120,0.16)', holy: '#4a3c26' };
const SOIL = '#3c301e', CROSS = '#8a7444', WATER = ['#23756c', '#2c877a', '#7c8782', '#59645f'], SUN = '#b98f3a';

// a hand for the feet of whoever stands in a bone pit, a tuft of twigs for the wood
const sprites = {};
const sprite = (k, rows, pal) => (sprites[k] ||= (() => { const c = canvas(rows[0].length, rows.length); stamp(c.getContext('2d'), rows, pal, 0, 0); return c; })());
export const fir = (id) => sprite('fir' + id, FIR, FIR_PAL(id));
export const hand = (n) => sprite('hand' + n, HANDS[n], HAND);
export const tuft = (id) => sprite('tuft' + id, ['..h...h...', 'h.b.h.b.d.', 'hbbbbbbbd.', '.bdbbdbdd.'], FIR_PAL(id));

// the picture of a site: s = the spot { k, d } of a cell, shore(x, y) = px from its edge (negative inside), id = the dungeon
// gone(x, y) = the tree or the skull heap there has fallen: stumps, logs and scattered bones, no cover
// -> { k, c, x, y (world px of its corner), spots: [[x, y, phase]] for live(), trees: a wood's firs [[x, y of the foot, falls to the left]] }
export function siteArt(s, shore, id, gone = () => false) {
  const [mx, my, r] = s.d[0], k = s.k, up = k === 'wood' ? 12 : k === 'circle' ? 8 : 4, side = k === 'wood' ? 16 : 4;   // side: a felled fir at the rim lies outside the wood
  const lo = (i) => Math.floor(Math.min(...s.d.map((d) => d[i] - d[2])) / BLOCK) * BLOCK, hi = (i) => Math.ceil(Math.max(...s.d.map((d) => d[i] + d[2])) / BLOCK) * BLOCK;
  const x0 = lo(0) - side, y0 = lo(1) - up, w = hi(0) + side - x0, h = hi(1) + 4 - y0, c = canvas(w, h), g = c.getContext('2d'), spots = [], trees = [];
  const inside = (x, y) => shore((Math.floor(x / BLOCK) + 0.5) * BLOCK, (Math.floor(y / BLOCK) + 0.5) * BLOCK);
  const blocks = (col) => { for (let y = Math.floor(y0 / BLOCK) * BLOCK; y < y0 + h; y += BLOCK) for (let x = Math.floor(x0 / BLOCK) * BLOCK; x < x0 + w; x += BLOCK) { const d = inside(x, y), q = d < 0 && !gone(x, y) && col(d, x, y); if (q) { g.fillStyle = q; g.fillRect(x - x0, y - y0, BLOCK, BLOCK); } } };
  const round = (n, rr, put) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 - Math.PI / 2 + 0.2; p.push([Math.round(mx + Math.cos(a) * rr), Math.round(my + Math.sin(a) * rr), i]); } p.sort((a, b) => a[1] - b[1]).forEach(put); };   // the far ones first
  if (k === 'wood') {
    blocks(() => FLOOR.wood);
    const pal = FIR_PAL(id);
    for (let y = Math.ceil(y0 / 9) * 9; y < y0 + h; y += 9) for (let x = Math.ceil(x0 / 13) * 13; x < x0 + w; x += 13) {
      const px = x + (Math.round(y / 9) & 1) * 6 + Math.floor(dice(x, y, 1) * 5) - 2, py = y + Math.floor(dice(x, y, 2) * 4), u = dice(x, y, 3);
      if (inside(px, py) > -3 || inside(px, py - 4) > 0 || u > 0.86) continue;
      const tree = u < 0.62, left = px < mx;                                        // it falls away from the wood's middle
      if (tree) trees.push([px, py, left]);
      if (gone(px, py)) {
        if (!tree) continue;                                                        // a bush just goes
        const wd = { ...pal, c: '#c09a62', r: '#8a6638', b: '#4a3420' };
        stamp(g, left ? LOG.map((l) => [...l].reverse().join('')) : LOG, { ...pal, c: '#c09a62', t: '#6a4a2c' }, (left ? px - 15 : px + 2) - x0, py - 4 - y0);
        stamp(g, STUMP, wd, px - 2 - x0, py - 4 - y0);
        continue;
      }
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(px - 4 - x0, py - y0, 9, 2);
      if (tree) stamp(g, FIR, pal, px - 5 - x0, py - 14 - y0); else stamp(g, BUSH, pal, px - 4 - x0, py - 4 - y0);
    }
  } else if (k === 'skulls' && gone(mx, my)) {                                      // the broken heap: a thin scatter of bones and splinters on the open floor
    for (let y = Math.ceil(y0 / 6) * 6; y < y0 + h; y += 6) for (let x = Math.ceil(x0 / 9) * 9; x < x0 + w; x += 9) {
      const px = x + Math.floor(dice(x, y, 5) * 5), u = dice(x, y, 4);
      if (inside(px, y) > -2 || u > 0.55) continue;
      g.globalAlpha = 0.75; if (u < 0.1) stamp(g, SKULL, { h: BONE.c, c: BONE.s, s: '#564d3d', k: BONE.k }, px - 3 - x0, y - 3 - y0); else if (u < 0.2) stamp(g, FEMUR, { c: BONE.s, s: '#564d3d' }, px - 4 - x0, y - y0); else { g.fillStyle = u < 0.4 ? BONE.s : '#564d3d'; g.fillRect(px - x0, y - y0, 2, 1); g.fillRect(px + 2 - x0, y + 2 - y0, 1, 1); }
    }
    g.globalAlpha = 1;
  } else if (k === 'skulls') {
    blocks((d) => (d > -4 ? '#1c1813' : FLOOR.skulls));
    for (let y = Math.ceil(y0 / 5) * 5; y < y0 + h; y += 5) for (let x = Math.ceil(x0 / 7) * 7; x < x0 + w; x += 7) {
      const px = x + (Math.round(y / 5) & 1) * 3, d = inside(px, y);
      if (d > -1 || dice(x, y, 4) > 0.9) continue;
      const u = d > -7 ? { h: BONE.c, c: BONE.s, s: '#564d3d', k: BONE.k } : BONE;      // the foot of the heap lies in the shade
      stamp(g, SKULL, u, px - 3 - x0, y - 3 - y0);
    }
  } else if (k === 'spring') {
    blocks((d, x, y) => (d > -5 ? (dice(x, y) < 0.5 ? WATER[2] : WATER[3]) : d > -9 ? WATER[0] : WATER[1]));
    for (const [dx, dy, p] of [[-5, 3, 0], [4, 5, 4], [0, -2, 7], [6, -3, 2]]) spots.push([mx + dx, my + dy, p]);
  } else if (k === 'circle') {
    blocks(() => FLOOR.circle);
    g.fillStyle = SUN;                                                              // a carved sun: a disc and eight rays
    const cx = Math.round(mx - x0), cy = Math.round(my - y0);
    g.globalAlpha = 0.75; g.fillRect(cx - 2, cy - 3, 5, 7); g.fillRect(cx - 3, cy - 2, 7, 5);
    for (let i = 0; i < 8; i++) for (let q = 6; q < (i % 2 ? 10 : 13); q++) g.fillRect(Math.round(cx + Math.cos(i * Math.PI / 4) * q), Math.round(cy + Math.sin(i * Math.PI / 4) * q), 2, 2);
    g.globalAlpha = 1;
    round(9, r - 5, ([x, y, i]) => { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - 4 - x0, y + 1 - y0, 10, 2); stamp(g, STONE, { h: '#a3a49c', b: '#7f817b', d: '#565852', g: '#d9b04a' }, x - 3 - x0, y - 8 - y0); spots.push([x, y - 3, i]); });
  } else if (k === 'ring') {
    blocks((d, x, y) => (d > -11 && dice(x, y) < 0.85 ? FLOOR.ring : d > -11 ? '' : 'rgba(16,58,26,0.25)'));
    round(11, r - 4, ([x, y, i]) => { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x - 2 - x0, y + 2 - y0, 6, 1); stamp(g, i % 3 ? SHROOM : SHROOM.slice(1), { r: '#c23a2e', q: '#8c2420', w: '#f0dccb', s: '#cfc0a0' }, x - 3 - x0, y - 3 - y0); if (i % 2) spots.push([x, y - 5, i]); });
  } else if (k === 'holy') {
    blocks((d, x, y) => (d > -5 && dice(x, y) < 0.4 ? '' : dice(x, y, 5) < 0.3 ? SOIL : FLOOR.holy));
    g.fillStyle = CROSS; const cx = Math.round(mx - x0), cy = Math.round(my - y0);
    g.fillRect(cx - 2, cy - 15, 4, 30); g.fillRect(cx - 9, cy - 7, 18, 4);
    round(9, r - 4, ([x, y, i]) => { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - 2 - x0, y + 2 - y0, 5, 1); stamp(g, CANDLE, { w: '#d9ccac', v: '#9d9072' }, x - 1 - x0, y - 4 - y0); spots.push([x, y - 5, i]); });
  }
  return { k, c, x: x0, y: y0, spots, trees };
}

// the moment of the fall, u = 0..1 at the canvas px (x, y): a fir tips over on its foot; a skull heap bursts into bones and dust
export function falling(ctx, f, x, y, u, id) {
  if (f.k === 'wood') {
    ctx.save(); ctx.translate(x, y); ctx.rotate((f.left ? -1 : 1) * u * u * Math.PI / 2); ctx.drawImage(fir(id), -5, -14); ctx.restore();
  } else {
    for (let i = 0; i < 22; i++) {
      const a = dice(i, 1) * Math.PI * 2, d = (6 + dice(i, 2) * f.r) * (0.4 + 0.6 * u), up = Math.sin(u * Math.PI) * (5 + dice(i, 3) * 11), px = Math.round(x + Math.cos(a) * d), py = Math.round(y + Math.sin(a) * d - up);
      if (i < 8) ctx.drawImage(sprite('skull', SKULL, BONE), px - 3, py - 3); else { ctx.fillStyle = i & 1 ? BONE.c : BONE.h; ctx.fillRect(px, py, 2, 2); }
    }
    ctx.globalAlpha = 0.45 * (1 - u); ctx.fillStyle = '#8f8570';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, d = f.r * (0.3 + 0.8 * u), q = 4 + Math.round(4 * u); ctx.fillRect(Math.round(x + Math.cos(a) * d) - q / 2, Math.round(y + Math.sin(a) * d) - q / 2, q, q); }
    ctx.globalAlpha = 1;
  }
}

// a footbridge on the pool canvas g: planks over the px (x, y, w, h), along = it runs up and down the picture
const PLANK = ['#7a5836', '#6e4e2f', '#84603c'], BEAM = '#543a22', GAP = '#33240f';
export function planks(g, x, y, w, h, along) {
  const n = along ? h : w, m = along ? w : h, put = (a, b, c, d) => (along ? g.fillRect(x + b, y + a, d, c) : g.fillRect(x + a, y + b, c, d));   // a = px along the bridge, b = px across
  if (!along) { g.fillStyle = 'rgba(0,0,0,0.35)'; put(4, m, n - 8, 2); }
  g.fillStyle = GAP; put(0, 1, n, m - 2);
  for (let a = 0; a < n; a += 4) { const u = dice(x + a, y, 12); g.fillStyle = PLANK[Math.floor(u * 3)]; put(a, u < 0.2 ? 1 : 0, 3, u > 0.85 ? m - 1 : m); }
  g.fillStyle = BEAM; put(0, 2, n, 1); put(0, m - 3, n, 1);
}

// the bones and skulls that lie in a pit (painted over its floor), and where its hands come up
export function bonePit(g, shore, x0, y0, w, h) {
  const spots = [], dim = { c: '#857a61', s: '#574e3d', h: '#91866b', k: '#0c0907' };
  for (let y = 7; y < h - 4; y += 7) for (let x = 5; x < w - 6; x += 11) {
    const X = x0 + x + Math.floor(dice(x0 + x, y0 + y) * 6) - 3, Y = y0 + y, u = dice(X, Y, 6);
    if (shore(X, Y) > -7) continue;
    if (u < 0.75) stamp(g, u < 0.35 ? FEMUR : u < 0.55 ? RIBS : SKULL, dim, X - x0 - 3, Y - y0 - 1);
    if (dice(X, Y, 7) < 0.34) spots.push([X, Y, Math.floor(u * 97) % 11]);
  }
  return spots;
}

// the moving pixels of a site or a bone pit p, at most a dozen small ones. still: one fixed picture; cold: a boss arena stands (the candles are out)
export function live(ctx, p, sx, sy, dy, now, still, cold) {
  for (const [x, y, ph] of p.spots) {
    const u = still ? 0.45 : (now / 2200 + ph / 11) % 1, a = Math.sin(u * Math.PI);
    if (p.k === 'bones') {                              // a hand comes up, closes and sinks
      const up = Math.min(5, Math.round(a * 7)), img = hand(!still && u > 0.45 && u < 0.7 ? 1 : 0);
      if (up > 0) ctx.drawImage(img, 0, 0, 6, up, sx(x - 3), sy(y + dy - up), 6, up);
    } else if (p.k === 'spring') {                      // small plus signs rise from the water
      ctx.globalAlpha = 0.9 * a; ctx.fillStyle = '#c4ffdc';
      const X = sx(x), Y = sy(y + dy - Math.round(u * 9)); ctx.fillRect(X - 1, Y, 3, 1); ctx.fillRect(X, Y - 1, 1, 3);
    } else if (p.k === 'circle') {                      // the runes glow one after the other
      ctx.globalAlpha = 0.25 + 0.6 * a; ctx.fillStyle = '#ffe28a'; ctx.fillRect(sx(x), sy(y + dy - 2), 1, 1); ctx.fillRect(sx(x - 1), sy(y + dy - 1), 1, 1); ctx.fillRect(sx(x + 1), sy(y + dy - 1), 1, 1); ctx.fillRect(sx(x), sy(y + dy), 1, 1);
    } else if (p.k === 'ring') {                        // spores
      ctx.globalAlpha = 0.8 * a; ctx.fillStyle = '#ffd0f0'; ctx.fillRect(sx(x + (ph % 3) - 1), sy(y + dy - Math.round(u * 8)), 1, 1);
    } else if (p.k === 'holy' && !cold) {               // candle flames with a faint glow
      const f = still ? 0 : Math.round(now / 130 + ph * 3) % 3;
      ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffc860'; ctx.fillRect(sx(x - 4), sy(y + dy - 5), 9, 7); ctx.fillRect(sx(x - 2), sy(y + dy - 7), 5, 11);
      ctx.globalAlpha = 1; ctx.fillStyle = '#ffb63a'; ctx.fillRect(sx(x), sy(y + dy - 2 - (f === 1)), 1, 2 + (f === 1)); ctx.fillStyle = '#fff2b8'; ctx.fillRect(sx(x), sy(y + dy), 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

// ---- roads ----
const STONY = new Set(['s5', 's8', 's15', 's20', 'r3']);   // paved; the others are trodden earth
const rgb = (h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16));
export function roadCols(dun) {
  const f = rgb(dun.bg[2]), b = rgb(STONY.has(dun.id) ? '#746d62' : '#80613a'), mix = (k, u) => `rgb(${b.map((v, i) => Math.round((v * (1 - u) + f[i] * u) * k)).join(',')})`;
  return { stony: STONY.has(dun.id), base: mix(1, 0.25), edge: mix(0.82, 0.35), rut: mix(0.86, 0.25), speck: mix(1.16, 0.2) };
}
// one block of road at (x, y) px of the canvas g; X, Y = its block numbers in the world, rim = it borders on the grass
export function roadBlock(g, c, x, y, X, Y, rim) {
  const u = dice(X, Y, 8);
  g.fillStyle = rim ? c.edge : c.base; g.fillRect(x, y, BLOCK, BLOCK);
  if (c.stony) { g.fillStyle = c.rut; g.fillRect(x, y + 3, 4, 1); g.fillRect(x + (Y & 1 ? 3 : 1), y, 1, 3); if (u < 0.2) { g.fillStyle = c.speck; g.fillRect(x + (Y & 1 ? 0 : 2), y, 2, 2); } return; }
  if (u < 0.16) { g.fillStyle = c.rut; g.fillRect(x, y + 1, 3, 1); } else if (u > 0.9) { g.fillStyle = c.speck; g.fillRect(x + 1, y + 1, 2, 1); }
}
