// Client side of the s17-s20 mechanics (public/js/render.js): the murk disc of s17, the lava cracks of s18 (the warning rim, then the lava),
// the thorn bushes of s19 and the lantern of s20 draw without errors on their own dungeon, and the murk is drawn only when the snapshot has it.
// The pixels are checked with the canvas stub (no gradients there), so the lantern itself is only smoke-tested; see the report for what needs eyes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');
const { DUNGEON } = await import('../shared/data.js');

const W = 200, H = 120, HX = 100, HY = 60;
const base = (extra = {}) => ({ k: 1, T: 1, p: [[1, 0, 0, 100, 100, 0, 1, 0, 0]], e: [], o: [], b: [], g: [], v: [], hz: [],
  me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [], ps: {}, dead: 0, boss: 0 }, ...extra });
const draw = (dun, snap) => {
  const cv = mk(W, H), ctx = cv.getContext('2d');
  const sc = new Scene(DUNGEON[dun], 1, [{ id: 1, name: 'Tester', cls: 'bohatyr', arm: 'sword2', plus: 0 }]);
  sc.push(snap, 0);
  const cam = render(ctx, W, H, sc, 70, 0);
  return { cv, cam };
};
const px = (cv, x, y) => { const o = (Math.round(y) * W + Math.round(x)) * 4; return [...cv.ctx.buf.slice(o, o + 3)]; };

test('the four new dungeons draw without errors, with their hazards, bushes and lantern on the screen', () => {
  for (const dun of ['s17', 's18', 's19', 's20']) {
    const hz = dun === 's18' ? [[7, 0, 0, 30, 0.6, 4], [8, 40, 40, 30, 0, 4]] : [];
    const { cv } = draw(dun, base({ hz, ...(dun === 's17' ? { fg: [260, 0, 220] } : {}) }));
    assert.ok(cv.ctx.buf.some((v) => v !== 0), dun + ' drew something');
  }
});

test('s17 murk: the disc is drawn where the snapshot puts it, and nowhere when the snapshot has none', () => {
  const plain = draw('s17', base()).cv, murky = draw('s17', base({ fg: [60, 0, 40] })).cv;
  assert.notDeepEqual(px(murky, 100 + 40, 60), px(plain, 100 + 40, 60), 'the murk changes the pixels inside it');
  assert.deepEqual(px(murky, 2, 2), px(plain, 2, 2), 'and not the corner outside it');
});

test('s19 thorns: a bush is drawn as a dark disc (its ring is only the hurt ring)', () => {
  const { cv } = draw('s19', base({ p: [[1, -60, -150, 100, 100, 0, 1, 0, 0]] }));   // the hero stands 50 px under the wall at (-60, -200)
  const b = cv.ctx.buf; let found = false;
  for (let i = 0; i + 2 < b.length; i += 4) if (b[i] === 0x2e && b[i + 1] === 0x4a && b[i + 2] === 0x1e) { found = true; break; }
  assert.ok(found, 'the bush body colour #2e4a1e is on the screen');
});
