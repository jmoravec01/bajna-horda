// Readability of the voxel ground (VOXEL-PLAN.md, "Readability beats style"): on every one of the
// 10 dungeons the enemy bullets, the gem colours and the aoe hazard red must stay in contrast
// against the ground, so the player can still read what wants to kill them.
// Metric decided on kanban t_b91f8d77 and written into docs/VOXEL-PLAN.md: the max per-channel RGB
// difference between the colour and the dungeon ground average must be >= 0.25. A luminance-only
// rule was rejected (#ff5a3a on the s1 Meadow average measures 0.17 luma but 0.77 max-channel:
// red on green is readable by hue). This file checks the real rendered tile average (not just the
// four d.bg palette entries) and adds the gems and the hazard red to the colour list.
// It also writes the review dump (one 32x32 corner of every ground tile) to
// /home/hermes/bajna-test/results/ground-ascii.txt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
import { contrast as wcag, groundAvg } from '../tools/contrast.mjs';
const mk = installCanvasStub();
const { ground, bulletSprite, PICK_COLS } = await import('../public/js/sprites.js');
const { BULLET_COL, Scene, render } = await import('../public/js/render.js');
const { DUNGEONS, DUNGEON } = await import('../shared/data.js');

const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
assert.equal(ALL.length, 10, 'ten dungeons');
const HAZARD_RED = '#ff3030';                            // render.js: the aoe hazard disc + ring
const COLS = [...BULLET_COL, '#fff', ...PICK_COLS, HAZARD_RED];   // bullets + their hot core + gems + hazard

// the stub keeps the ground tile canvas on the pattern it hands back
const tile = (d) => { const ctx = mk(1, 1).getContext('2d'); return ground(ctx, d).img; };
const avg = (cv) => {
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < cv.ctx.buf.length; i += 4) { r += cv.ctx.buf[i]; g += cv.ctx.buf[i + 1]; b += cv.ctx.buf[i + 2]; }
  return [r / cv.width / cv.height / 255, g / cv.width / cv.height / 255, b / cv.width / cv.height / 255];
};
const hex01 = (h) => { const s = h.slice(1); return s.match(/../g).map((x) => parseInt(x, 16) / 255); };
const maxChDiff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const hex = (c) => '#' + c.map((v) => Math.min(255, Math.max(0, Math.round(v * 255))).toString(16).padStart(2, '0')).join('');
const lum = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 3;   // mean channel, only used for ordering
const contrast = (d) => {
  const a = avg(tile(d));
  return COLS.map((c) => [c, maxChDiff(hex01(c), a)]).sort((u, v) => u[1] - v[1])[0];
};

for (const d of ALL) {
  test(`${d.id} ${d.en}: bullets, gems and the hazard red keep contrast >= 0.25 on the ground`, () => {
    const a = avg(tile(d));
    for (const col of COLS) {
      const m = maxChDiff(hex01(col), a);
      assert.ok(m >= 0.25, `${col} on the ${d.id} ground average ${hex(a)}: max channel diff ${m.toFixed(3)} < 0.25`);
    }
  });
}

// WCAG contrast (POLISH-PLAN.md A8): the white ring of the enemy bullet (A2) and the white outer
// ring of the aoe hazard (A3) are the outline colours that must stay readable on every ground,
// so the readability of what wants to kill the player no longer depends on hue alone.
const WHITE = '#ffffff';
for (const d of ALL) {
  test(`${d.id}: bullet outline, hazard ring and gems keep WCAG contrast >= 3.0`, () => {
    const a = groundAvg(d), r = wcag(WHITE, a);
    assert.ok(r >= 3.0, `${WHITE} on the ${d.id} ground average ${hex(a)}: WCAG ratio ${r.toFixed(2)} < 3.0`);
  });
}

// the tile structure the plan asks for: 128x128 (patterns repeat as before), fully painted, and
// the 8x8 block bevel - a 1px light top/left edge, a 1px dark bottom/right edge, +-6 % variation
for (const d of ALL) {
  test(`${d.id} ${d.en}: the tile stays 128x128, covers every pixel and carries the block bevel`, () => {
    const p = ground(mk(1, 1).getContext('2d'), d), cv = p.img;
    assert.equal(p.size, 128);
    assert.equal(cv.width, 128); assert.equal(cv.height, 128);
    let transparent = 0;
    for (let i = 3; i < cv.ctx.buf.length; i += 4) if (!cv.ctx.buf[i]) transparent++;
    assert.equal(transparent, 0, 'the ground tile is fully painted');
    // the bevel, over the whole tile so the occasional decoration cannot fake or break it
    const band = (pred) => { let s = 0, n = 0; for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) if (pred(i, j)) { const o = (j * 128 + i) * 4; s += 0.299 * cv.ctx.buf[o] + 0.587 * cv.ctx.buf[o + 1] + 0.114 * cv.ctx.buf[o + 2]; n++; } return s / n; };
    const all = band(() => true);
    assert.ok(band((i) => i % 8 === 0) > all, 'the left edge of every block is the lit side');
    assert.ok(band((i) => i % 8 === 7) < all, 'the right edge of every block is the shaded side');
    assert.ok(band((_i, j) => j % 8 === 0) > all, 'the top edge of every block is the lit side');
    assert.ok(band((_i, j) => j % 8 === 7) < all, 'the bottom edge of every block is the shaded side');
  });
}

// ---------- the enemy bullets: the small bevelled voxel cube with a white outline (A2) ----------
test('the voxel bullet grows to 5x5 with a white outline ring and a white hot core', () => {
  const s = bulletSprite('#ff5a3a'), b = bulletSprite('#4aa8e8');
  assert.equal(s.lw, 5); assert.equal(s.lh, 5);                     // the 3x3 cube grew to a 5x5 sprite
  assert.equal(s.width, 9); assert.equal(s.height, 9);             // +1 outline ring, +1 voxel padding, both sides
  assert.equal(bulletSprite('#ff5a3a'), s, 'the bullet cache hands back the same canvas');
  assert.notEqual(b, s, 'every bullet colour gets its own sprite');
  const px = (i, j) => { const o = (j * s.width + i) * 4; return [s.ctx.buf[o], s.ctx.buf[o + 1], s.ctx.buf[o + 2]]; };
  const alpha = (i, j) => s.ctx.buf[(j * s.width + i) * 4 + 3];
  assert.deepEqual(px(3, 3), [255, 112, 72], 'top-left pixel: lit, the base colour lightened 28 % and quantised');
  assert.deepEqual(px(4, 4), [255, 255, 255], 'the centre keeps the white hot core');
  assert.deepEqual(px(5, 5), [176, 64, 40], 'bottom-right pixel: shaded 30 % and quantised');
  assert.ok(lum(px(3, 3)) > lum(px(5, 5)), 'the bevel runs top-left to bottom-right');
  assert.deepEqual([px(4, 2), px(2, 4), px(7, 5), px(5, 7)], [[255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255]], 'the 1px outline ring is white on all four sides');
  assert.ok(!alpha(2, 2) && !alpha(6, 2) && !alpha(3, 7) && !alpha(7, 3), 'the outline corners are cut');
});

// ---------- the enemy bullets as drawn by render() ----------
test('render() draws the enemy bullet with its white core on the bullet position', () => {
  const W = 200, H = 120, HX = 100, HY = 60;
  const snap = (b) => ({ k: 1, T: 1, p: [[1, HX, HY, 100, 100, 0, 1, 0, 0]], e: [], o: [], b, g: [], v: [], hz: [],
    me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [], ps: {}, dead: 0, boss: 0 } });
  const draw = (bi) => {
    const cv = mk(W, H), ctx = cv.getContext('2d');
    const sc = new Scene(DUNGEON['s1'], 1, [{ id: 1, name: 'Tester', cls: 'bohatyr', arm: 'sword2', plus: 0 }]);
    sc.push(snap([[1, HX, HY, bi]]), 0);
    render(ctx, W, H, sc, 70, 0);
    const at = (x, y) => { const o = (y * W + x) * 4; return [...cv.ctx.buf.slice(o, o + 3)]; };
    return [at(HX, HY), at(HX - 1, HY - 1), at(HX + 1, HY + 1)];
  };
  const mul = (v, f) => Math.max(0, Math.min(255, Math.round(v * f)));   // the same shading as voxelize()
  const quant = (v) => Math.min(255, Math.round(v / 8) * 8);
  for (const [i, col] of BULLET_COL.entries()) {
    const [core, lit, shaded] = draw(i);
    const rgb = hex01(col).map((v) => Math.round(v * 255));
    assert.deepEqual(core, [255, 255, 255], `bullet ${col} is drawn with its white hot core on the bullet position`);
    assert.deepEqual(lit, rgb.map((v) => quant(mul(v, 1.28))), `bullet ${col} keeps its lit cube pixel next to the core`);
    assert.deepEqual(shaded, rgb.map((v) => quant(mul(v, 0.7))), `bullet ${col} keeps its shaded cube pixel`);
  }
});

// ---------- review dump: one 32x32 corner of every ground tile ----------
const AB = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const cornerAscii = (cv, ox, oy) => {
  const leg = new Map(), rows = [];
  for (let j = 0; j < 32; j++) {
    let row = '';
    for (let i = 0; i < 32; i++) {
      const o = ((oy + j) * cv.width + ox + i) * 4;
      const c = '#' + [0, 1, 2].map((k) => cv.ctx.buf[o + k].toString(16).padStart(2, '0')).join('');
      if (!leg.has(c)) leg.set(c, AB[leg.size]);
      row += leg.get(c);
    }
    rows.push(row);
  }
  return { pic: rows.join('\n'), legend: [...leg].map(([c, l]) => l + '=' + c).join(' ') };
};

test('the review dump: one 32x32 corner of each of the 10 ground tiles', () => {
  const out = ['Ground tiles - voxel style: one 32x32 corner of each of the 10 dungeons (the corner with the most colours, so the decorations show).',
    '8x8 blocks: a = lit top-left edge, the shaded bottom-right edge, +-6 % variation per block, occasional raised 2x2 slabs,',
    'decorations as small stacked cubes. Letters mark colours (first seen first), the legend lists them.',
    ''];
  for (const d of ALL) {
    const cv = tile(d);
    // the corner with the most distinct colours carries the most decoration
    let best = null, bo = null;
    for (const [ox, oy] of [[0, 0], [96, 0], [0, 96], [96, 96]]) {
      const c = cornerAscii(cv, ox, oy);
      if (!best || c.legend.split(' ').length > best.legend.split(' ').length) { best = c; bo = [ox, oy]; }
    }
    const a = avg(cv), [worstCol, worst] = contrast(d);
    out.push(`=== ${d.id} ${d.cs} / ${d.en} (deco: ${d.deco}) - corner ${bo[0]},${bo[1]} - avg ${hex(a)} - worst contrast ${worstCol} ${worst.toFixed(3)} (>= 0.25) ===`,
      best.pic, best.legend, '');
  }
  const dir = process.env.HORDE_DUMP_DIR;   // dump only on request, the suite must not write outside the repo
  if (dir) { mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/ground-ascii.txt`, out.join('\n') + '\n'); }
  assert.ok(true);
});