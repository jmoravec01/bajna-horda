// The voxel engine in sprites.js: voxelize() itself, the STYLE switch, the documented padding
// per sprite category and the contact shadow. Classic sprites must stay pixel-identical to main.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { installCanvasStub, painted } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { voxelize, heroSprite, enemySprite, armSprite, objSprite, pickSprite, passiveSprite } = await import('../public/js/sprites.js');
const { bossSprite } = await import('../public/js/bosses.js');
const { BULLET_COL } = await import('../public/js/render.js');
const { DUNGEON } = await import('../shared/data.js');

// ---------- voxelize() on a 4x4 test image: exact expected pixels ----------
// A 2x2 block of #808080 at (1,1): three pixels get the LIGHT rim (upper or left neighbour is
// transparent), the bottom-right one gets the DARK rim, the whole silhouette is duplicated 1 px
// down and 1 px right in a 35 % darker tone, every channel quantised to a multiple of 8.
const block4x4 = () => {
  const c = mk(4, 4), x = c.getContext('2d');
  x.fillStyle = '#808080';
  x.fillRect(1, 1, 2, 2);
  return c;
};
const px = (cv, i, j) => { const o = (j * cv.width + i) * 4; return [...cv.ctx.buf.slice(o, o + 4)]; };

test('voxelize shades the rim, duplicates the silhouette and quantises', () => {
  const out = voxelize(block4x4(), { thickness: 1, shadow: false });
  assert.equal(out.width, 6); assert.equal(out.height, 6);         // 4 + 2*1 padding
  assert.equal(px(out, 1, 1)[3], 0, 'the 1px border stays transparent');
  assert.deepEqual(px(out, 2, 2), [168, 168, 168, 255], 'top-left: light rim, 128*1.28=164 -> 168');
  assert.deepEqual(px(out, 3, 2), [168, 168, 168, 255], 'top-right: light rim');
  assert.deepEqual(px(out, 2, 3), [168, 168, 168, 255], 'bottom-left: light rim');
  assert.deepEqual(px(out, 3, 3), [88, 88, 88, 255], 'bottom-right: dark rim, 128*0.7=90 -> 88');
  assert.deepEqual(px(out, 4, 3), [80, 80, 80, 255], 'thickness 1px right, 128*0.65=83 -> 80');
  assert.deepEqual(px(out, 3, 4), [80, 80, 80, 255], 'thickness 1px down');
  assert.deepEqual(px(out, 4, 4), [80, 80, 80, 255], 'thickness 1px down-right');
  assert.deepEqual(px(out, 5, 5), [0, 0, 0, 0], 'nothing reaches the far corner');
  assert.deepEqual(px(out, 0, 0), [0, 0, 0, 0], 'nothing reaches the origin corner');
  // pure: the input canvas is untouched
  assert.deepEqual(px(block4x4(), 1, 1), [128, 128, 128, 255]);
});

test('voxelize is pure and without shadow leaves the bottom rows clean', () => {
  const src = block4x4();
  const out = voxelize(src, { thickness: 1, shadow: false, quantise: false });
  assert.deepEqual(px(out, 2, 2), [164, 164, 164, 255], 'no quantisation: 128*1.28=164 kept');
  assert.equal(out.width, 6); assert.equal(out.height, 6);        // +0: no shadow
  for (let i = 0; i < out.width; i++) assert.equal(px(out, i, 5)[3], 0, 'bottom row transparent without a shadow');
  assert.equal(painted(src), 4, 'the source is not mutated');
});

// ---------- the contact shadow: only for creatures ----------
test('the contact shadow is a flat dark ellipse at the bottom, only when asked for', () => {
  const withShadow = voxelize(block4x4(), { thickness: 1, shadow: true });
  assert.equal(withShadow.height, 10, 'the shadow adds 4 rows of padding');
  let dark = 0;
  for (let i = 0; i < withShadow.width; i++) for (let j = withShadow.height - 4; j < withShadow.height; j++) {
    const p = px(withShadow, i, j);
    if (p[3] && p[0] === 0 && p[1] === 0 && p[2] === 0 && p[3] < 100) dark++;
  }
  assert.ok(dark >= 2 && dark <= 6, `the shadow ellipse is flat and small, got ${dark} px`);
  const without = voxelize(block4x4(), { thickness: 1, shadow: false });
  for (let i = 0; i < without.width; i++) for (let j = 0; j < without.height; j++) {
    const p = px(without, i, j);
    assert.ok(!(p[3] && p[3] < 100 && p[0] === 0 && p[1] === 0 && p[2] === 0), 'no flat dark shadow pixels without opts.shadow');
  }
});

// ---------- STYLE classic: pixel-identical to main ----------
// Hashes recorded from the main branch (FNV-1a over the canvas RGBA) with tools/sprite-hash.mjs.
const CLASSIC = {
  hero: { size: '14x19', hash: '03530b9f' },
  enemy: { size: '12x10', hash: '5b7d9bcd' },
  boss: { size: '34x28', hash: '3da129bb' },
  icon: { size: '9x12', hash: 'bea2b729' },
  arm: { size: '7x14', hash: '1dbcb2ab' },
};

test("STYLE 'classic' keeps the five sample sprites pixel-identical to main", () => {
  const stdout = execFileSync(process.execPath, ['tools/sprite-hash.mjs'], {
    cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, HORDE_STYLE: 'classic' },
  }).toString();
  const got = {};
  for (const line of stdout.split('\n')) {
    const m = /^(\S+) (\d+x\d+) ([0-9a-f]{8})$/.exec(line.trim());
    if (m) got[m[1]] = { size: m[2], hash: m[3] };
  }
  assert.deepEqual(got, CLASSIC);
});

// ---------- STYLE voxel: same logical sizes, only the documented padding grows ----------
// Padding (canvas = logical + 2 outline + voxel pad), documented per category in sprites.js:
//   creatures (heroes, enemies): +2x+2+4, icons/held weapons/pickups: +2x+2, bosses (>24 px tall): +4x+4+4
const PAD = {
  hero: { lw: 12, lh: 17, dx: 2, dy: 6 },        // 1px thickness + 4px shadow
  enemy: { lw: 10, lh: 8, dx: 2, dy: 6 },        // 1px thickness + 4px shadow
  boss: { lw: 32, lh: 26, dx: 4, dy: 8 },        // 2px thickness + 4px shadow
  icon: { lw: 7, lh: 10, dx: 2, dy: 2 },         // 1px thickness, no shadow
  arm: { lw: 5, lh: 12, dx: 2, dy: 2 },          // 1px thickness, no shadow
  pick: { lw: 3, lh: 4, dx: 2, dy: 2 },          // 1px thickness, no shadow
};
const pad = (s, p) => {
  assert.equal(s.lw, p.lw, 'logical width unchanged');
  assert.equal(s.lh, p.lh, 'logical height unchanged');
  assert.equal(s.width, p.lw + 2 + p.dx, `canvas width = logical + 2 outline + ${p.dx}`);
  assert.equal(s.height, p.lh + 2 + p.dy, `canvas height = logical + 2 outline + ${p.dy}`);
};

test("STYLE 'voxel' keeps the logical sizes and only adds the documented padding", () => {
  pad(heroSprite('bohatyr', 0), PAD.hero);
  pad(enemySprite('slime', ['#4fc3f7', '#2a6a8a', '#fff'])[0], PAD.enemy);
  pad(bossSprite('fox')[0], PAD.boss);
  pad(objSprite(2), PAD.icon);
  pad(armSprite('sword3'), PAD.arm);
  pad(pickSprite(0), PAD.pick);
});

test('every voxel sprite still paints pixels and nothing is empty', () => {
  const sprites = [
    heroSprite('bohatyr', 0), heroSprite('golem', 1), heroSprite('morana', 0),
    enemySprite('slime', ['#4fc3f7', '#2a6a8a', '#fff'])[0], enemySprite('skel', ['#4fc3f7', '#2a6a8a', '#fff'])[1],
    bossSprite('drak')[0], bossSprite('kocour')[1],
    objSprite(2), objSprite(17), armSprite('sword3'), armSprite('bow4'), pickSprite(3), pickSprite(6),
    passiveSprite('srdce'), passiveSprite('magnet'),
  ];
  for (const s of sprites) {
    assert.ok(painted(s) > 8, 'sprite paints pixels');
    assert.ok(s.width <= 64 && s.height <= 64, `sprite stays within 64x64, got ${s.width}x${s.height}`);
  }
});

test('render.js centres sprites with the real sprite width (s.width>>1), which stays correct with the padding', () => {
  const src = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  assert.match(src, /\(s\.width >> 1\)/, 'the object pickup is centred with the real width');
  assert.match(src, /\(spr\.width >> 1\)/, 'creatures are centred with the real width');
  assert.match(src, /-Math\.round\(s\.px\)/, 'held weapons are gripped through s.px, which voxelize keeps');
  // the arm grip point tracks the voxel padding, so the sword is still held at its handle
  const a = armSprite('sword3');
  const gx = Math.round(a.px), gy = Math.round(a.py);
  assert.ok(px(a, gx, gy)[3] > 0, 'the grip point lands on painted pixels of the handle');
});

// ---------- bullet readability on every dungeon ground ----------
// Metric decided on kanban t_b91f8d77 (see docs/VOXEL-PLAN.md): max per-channel RGB
// difference between the bullet colour and the dungeon ground average must be >= 0.25.
// A luminance-only rule was rejected: #ff5a3a on the s1 Meadow average is only 0.17 luma
// but 0.77 max-channel (red on green is readable by hue, not luminance).
const hex01 = (h) => {
  const s = h.length === 4 ? [...h.slice(1)].map((c) => c + c).join('') : h.slice(1);
  return s.match(/../g).map((x) => parseInt(x, 16) / 255);
};
const maxChDiff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

test('every bullet colour differs from every dungeon ground average by >= 0.25 in some channel', () => {
  const cols = [...BULLET_COL, '#fff'];        // BULLET_COL + the white core pixel of a bullet
  assert.equal(cols.length, 6);
  for (const d of Object.values(DUNGEON)) {
    const avg = d.bg.map(hex01).reduce((s, c) => [s[0] + c[0] / 4, s[1] + c[1] / 4, s[2] + c[2] / 4], [0, 0, 0]);
    for (const col of cols) {
      const m = maxChDiff(hex01(col), avg);
      assert.ok(m >= 0.25, `${col} on ${d.id} (${d.en}) ground average: max channel diff ${m.toFixed(3)} < 0.25`);
    }
  }
});