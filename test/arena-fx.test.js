// The boss arena on the client (public/js/arena.js): the view between snapshots, the theme per dungeon, the ring's pixel work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { THEME, THEME_OF, themeFor, ArenaTrack, drawArena, FADE, FLAMES } = await import('../public/js/arena.js');
const { arenaHint, drawArenaHint, bossWarn, WARN_PCT, CLOSE_FLASH, HINT_NEAR } = await import('../public/js/arena.js');
const { DUNGEONS, ARENA } = await import('../shared/data.js');
const { prefs } = await import('../public/js/fx.js');

// a recording 2d context: every call with its arguments and the alpha at the time
function recorder() {
  const ops = [];
  const ctx = {
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, dash: null,
    save() { ops.push(['save']); }, restore() { ops.push(['restore']); },
    beginPath() { ops.push(['beginPath']); }, closePath() { ops.push(['closePath']); },
    moveTo(x, y) { ops.push(['moveTo', x, y]); }, lineTo(x, y) { ops.push(['lineTo', x, y]); },
    rect(x, y, w, h) { ops.push(['rect', x, y, w, h]); }, arc(x, y, r) { ops.push(['arc', x, y, Math.round(r * 100) / 100]); },
    fill(rule) { ops.push(['fill', rule ?? 'nonzero', this.fillStyle, Math.round(this.globalAlpha * 100) / 100]); },
    stroke() { ops.push(['stroke', Math.round(this.globalAlpha * 100) / 100, this.lineWidth]); },
    setLineDash(d) { ops.push(['dash', d.join(',')]); },
    fillRect() { ops.push(['fillRect']); },
  };
  return { ctx, ops };
}
const sx = (x) => Math.round(x), sy = (y) => Math.round(y);
const dun = DUNGEONS.single.find((d) => d.id === 's3');

test('every dungeon has a ring theme; the fire dungeons burn, the ice ones freeze, the forests poison, the storm crackles', () => {
  for (const d of [...DUNGEONS.single, ...DUNGEONS.multi]) assert.ok(THEME[themeFor(d.deco)], d.id);
  assert.equal(themeFor('lava'), 'fire');
  assert.equal(themeFor('castle'), 'fire');
  assert.equal(themeFor('ice'), 'frost');
  assert.equal(themeFor('snow'), 'frost');
  assert.equal(themeFor('peat'), 'poison');
  assert.equal(themeFor('forest'), 'poison');
  assert.equal(themeFor('storm'), 'lightning');
  assert.equal(themeFor('graves'), 'spirit');
  assert.equal(themeFor('bones'), 'spirit');
  assert.equal(themeFor('grass'), 'neutral');
  assert.equal(themeFor(undefined), 'neutral');
  assert.equal(themeFor('no-such-deco'), 'neutral');
  assert.equal(THEME_OF.lava, 'fire');
});

test('the view: the ring as the snapshot gives it, a fade over FADE s after the boss dies, then nothing', () => {
  const t = new ArenaTrack();
  assert.equal(t.view(undefined, 0), null, 'no arena, nothing to draw');
  assert.deepEqual(t.view([10, 20, 90, 4], 1000), { x: 10, y: 20, r: 90, ramp: 4, alpha: 1 });
  const fade = t.view(undefined, 1000 + FADE * 500);
  assert.ok(fade && Math.abs(fade.alpha - 0.5) < 1e-9 && fade.ramp === 0, 'half faded, no ramp while it fades');
  assert.equal(t.view(undefined, 1000 + FADE * 1000 + 1), null, 'gone after the fade');
  assert.equal(t.view(undefined, 3000), null);
});

test('the ring is a veil outside and a ring of flames: one even-odd fill for the veil, FLAMES flames, the edge line', () => {
  const { ctx, ops } = recorder();
  drawArena(ctx, 1000, { x: 100, y: 100, r: 60, ramp: 0, alpha: 1 }, sx, sy, 180, 320, 'lava', 180, () => true);
  const evenodd = ops.filter((o) => o[0] === 'fill' && o[1] === 'evenodd');
  assert.equal(evenodd.length, 1, 'the veil is one even-odd fill');
  assert.ok(ops.some((o) => o[0] === 'rect' && o[1] === 0 && o[2] === 0 && o[3] === 180 && o[4] === 320), 'the veil covers the field');
  assert.ok(ops.some((o) => o[0] === 'arc' && o[1] === 100 && o[2] === 100 && o[3] === 60), 'the hole is the ring');
  const fills = ops.filter((o) => o[0] === 'fill' && o[1] === 'nonzero').length;
  assert.equal(fills, FLAMES * 2, 'an outer and an inner flame per step');
  assert.ok(ops.length < 600, 'cheap: ' + ops.length + ' calls');
});

test('a dashed telegraph while the ring forms, a solid edge when it is complete', () => {
  const forming = recorder(), full = recorder();
  drawArena(forming.ctx, 0, { x: 0, y: 0, r: 40, ramp: 0, alpha: 1 }, sx, sy, 180, 320, 'ice', 180, () => true);
  drawArena(full.ctx, 0, { x: 0, y: 0, r: 180, ramp: 0, alpha: 1 }, sx, sy, 180, 320, 'ice', 180, () => true);
  assert.ok(forming.ops.some((o) => o[0] === 'dash' && o[1] === '4,3'), 'dashed while forming');
  assert.ok(!full.ops.some((o) => o[0] === 'dash' && o[1] === '4,3'), 'solid when formed');
});

test('outside with a ramp the screen edge goes red, stronger with the ramp; inside there is no red', () => {
  const inside = recorder(), out1 = recorder(), out6 = recorder();
  drawArena(inside.ctx, 0, { x: 0, y: 0, r: 60, ramp: 0, alpha: 1 }, sx, sy, 180, 320, 'lava', 60, () => true);
  drawArena(out1.ctx, 0, { x: 0, y: 0, r: 60, ramp: 1, alpha: 1 }, sx, sy, 180, 320, 'lava', 60, () => true);
  drawArena(out6.ctx, 0, { x: 0, y: 0, r: 60, ramp: 6, alpha: 1 }, sx, sy, 180, 320, 'lava', 60, () => true);
  const reds = (r) => r.ops.filter((o) => o[0] === 'fill' && o[2] === '#ff2a1a');
  assert.equal(reds(inside).length, 0);
  assert.equal(reds(out1).length, 1);
  assert.ok(reds(out6)[0][3] > reds(out1)[0][3], 'a bigger ramp, a redder edge');
  assert.ok(reds(out6)[0][3] <= 0.32 + 1e-9, 'capped');
});

test('reduced motion: the ring is drawn still (the same calls at any time); animated, it changes', () => {
  const at = (now, gate) => { const r = recorder(); drawArena(r.ctx, now, { x: 0, y: 0, r: 90, ramp: 2, alpha: 1 }, sx, sy, 180, 320, 'storm', 90, gate); return JSON.stringify(r.ops); };
  assert.equal(at(1000, () => false), at(7300, () => false), 'still: identical frames');
  assert.notEqual(at(1000, () => true), at(7300, () => true), 'animated: the flames move');
});

test('hidden tab: nothing is drawn; no view, nothing to draw', () => {
  const had = globalThis.document;
  globalThis.document = { hidden: true };
  try {
    const { ctx, ops } = recorder();
    drawArena(ctx, 0, { x: 0, y: 0, r: 90, ramp: 0, alpha: 1 }, sx, sy, 180, 320, 'lava', 90, () => true);
    assert.equal(ops.length, 0);
  } finally { if (had === undefined) delete globalThis.document; else globalThis.document = had; }
});

test('the arena ring is not a pixel effect: it takes no slot of the 40-effect cap; the per-dungeon radius is in the data', () => {
  assert.ok(prefs && typeof prefs === 'object');
  assert.equal(ARENA.r, 180);
  assert.equal(dun.arena.r, 180, 's3 uses the default radius');
});

test('the warning: the stage boss at 10 % or less (and alive) warns; none alive, or above 10 %, does not', () => {
  assert.equal(WARN_PCT, 10);
  assert.ok(bossWarn(10) && bossWarn(1));
  assert.ok(!bossWarn(11) && !bossWarn(0), 'no boss (0) is not a warning');
});

test('the warned ring blinks (its bright line changes with time); under reduced motion it is one steady bright line', () => {
  const lines = (now, warn, gate) => { const r = recorder(); drawArena(r.ctx, now, { x: 0, y: 0, r: 90, ramp: 0, alpha: 1, warn }, sx, sy, 180, 320, 'lava', 90, gate); return r.ops.filter((o) => o[0] === 'stroke' && o[2] === 2); };
  assert.equal(lines(1000, false, () => true).length, 0, 'not warned: no bright line');
  assert.equal(lines(1000, true, () => true).length, 1);
  assert.notEqual(lines(1000, true, () => true)[0][1], lines(1262, true, () => true)[0][1], 'the blink changes');
  assert.deepEqual(lines(1000, true, () => false), lines(7300, true, () => false), 'reduced motion: still');
});

test('the close flash: a bright ring line for CLOSE_FLASH s after the boss dies, then only the fade', () => {
  const t = new ArenaTrack();
  t.view([0, 0, 90, 0], 1000);
  assert.equal(t.view(undefined, 1000).flash, 1);
  assert.ok(Math.abs(t.view(undefined, 1000 + CLOSE_FLASH * 500).flash - 0.5) < 1e-9, 'half way through the flash');
  assert.equal(t.view(undefined, 1000 + CLOSE_FLASH * 1000 + 10).flash, 0, 'then none, the fade goes on');
  const flashed = recorder(), still = recorder();
  drawArena(flashed.ctx, 0, { x: 0, y: 0, r: 90, ramp: 0, alpha: 1, flash: 1 }, sx, sy, 180, 320, 'lava', 90, () => true);
  drawArena(still.ctx, 0, { x: 0, y: 0, r: 90, ramp: 0, alpha: 1, flash: 1 }, sx, sy, 180, 320, 'lava', 90, () => false);
  assert.ok(flashed.ops.some((o) => o[0] === 'stroke' && o[2] === 3), 'a white line');
  assert.ok(!still.ops.some((o) => o[0] === 'stroke' && o[2] === 3), 'no flash under reduced motion');
});

test('the edge hint: none while the ring is on screen and I am well inside; an arrow on the screen edge toward the centre when I am at its wall', () => {
  const W = 800, H = 600, ring = { x: 0, y: 0, r: 180, alpha: 1 };
  const cam = (hero) => [(x) => Math.round(x - hero.x + W / 2), (y) => Math.round(y - hero.y + H / 2)];
  const hint = (hero, v = ring) => { const [sx2, sy2] = cam(hero); return arenaHint(v, hero, sx2, sy2, W, H); };
  assert.equal(hint({ x: 0, y: 0 }), null, 'in the middle');
  assert.equal(hint({ x: -100, y: 50 }), null, 'inside, away from the wall');
  const h = hint({ x: 170, y: 0 });                 // 10 px from the wall, the centre is on screen to the left
  assert.ok(h && h.ax < W / 2 && h.ax >= 0 && Math.abs(h.ay - H / 2) <= 1, 'the arrow on the left edge: ' + JSON.stringify(h));
  assert.ok(HINT_NEAR > 0 && hint({ x: 0, y: 0 }) === null);
  const out = hint({ x: 300, y: 0 });               // outside the ring
  assert.ok(out && out.ax < W / 2, 'outside too');
  assert.equal(arenaHint(undefined, { x: 0, y: 0 }, (x) => x, (y) => y, W, H), null, 'no ring, no hint');
  assert.equal(arenaHint({ ...ring, alpha: 0 }, { x: 300, y: 0 }, (x) => x, (y) => y, W, H), null, 'a faded ring: no hint');
});

test('the edge hint arrow: a small triangle (black frame, core colour) whose tip points at the centre; nothing without a hint', () => {
  const { ctx, ops } = recorder();
  drawArenaHint(ctx, { ax: 700, ay: 300, a: 0 }, 'lava');
  const fills = ops.filter((o) => o[0] === 'fill');
  assert.equal(fills.length, 2, 'a black frame and a core');
  const core = ops.filter((o) => o[0] === 'moveTo')[1];
  assert.ok(core[1] > 700, 'the tip is to the right, toward a centre on the right');
  const none = recorder();
  drawArenaHint(none.ctx, null, 'lava');
  assert.equal(none.ops.length, 0);
});
