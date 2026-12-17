// Client side of s21-s22 (public/js/render.js): the echo cave and the rising flood draw without errors on their own dungeon;
// an echo copy is drawn half-seen (flag 2048), and the water wash is drawn outside the line the snapshot gives (tr).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');
const { DUNGEON } = await import('../shared/data.js');

const W = 200, H = 120, HX = 100, HY = 60;
const base = (extra = {}) => ({ k: 1, T: 1, p: [[1, 0, 0, 100, 100, 0, 1, 0, 0]], e: [], o: [], b: [], g: [], v: [], hz: [],
  me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [], ps: {}, dead: 0, boss: 0 }, ...extra });
// the stub has no paths: the wash (beginPath, rect, arc, fill) is a no-op here, so the water is only checked for errors
const draw = (dun, snap, alphas = null) => {
  const cv = mk(W, H), ctx = cv.getContext('2d');
  for (const m of ['beginPath', 'rect', 'arc', 'fill']) if (!ctx[m]) ctx[m] = () => {};
  if (alphas) { const di = ctx.drawImage.bind(ctx); ctx.drawImage = (...a) => { alphas.push(ctx.globalAlpha); return di(...a); }; }
  const sc = new Scene(DUNGEON[dun], 1, [{ id: 1, name: 'Tester', cls: 'bohatyr', arm: 'sword2', plus: 0 }]);
  sc.push(snap, 0);
  const cam = render(ctx, W, H, sc, 70, 0);
  return { cv, cam };
};
const px = (cv, x, y) => { const o = (Math.round(y) * W + Math.round(x)) * 4; return [...cv.ctx.buf.slice(o, o + 3)]; };

test('the echo cave and the rising flood draw without errors, with their enemies on the screen', () => {
  for (const dun of ['s21', 's22']) {
    const { cv } = draw(dun, base({ e: [[5, 0, 110, 70, 100, 0], [6, 1, 80, 40, 100, 2048]], tr: dun === 's22' ? 50 : undefined }));
    assert.ok(cv.ctx.buf.some((v) => v !== 0), dun + ' drew something');
  }
});

test('s21 echo: a copy (flag 2048) is drawn at half alpha; the same monster as an original is not', () => {
  const a = [], b = [];
  draw('s21', base({ e: [[5, 0, 110, 70, 100, 0]] }), a);
  draw('s21', base({ e: [[5, 0, 110, 70, 100, 2048]] }), b);
  assert.ok(b.includes(0.5), 'the copy is drawn at globalAlpha 0.5: ' + b);
  assert.ok(!a.includes(0.5), 'the original is not');
});

test('s22 flood: the water wash is drawn only when the snapshot gives the line (tr); the wash itself is not checked here (no paths in the stub)', () => {
  assert.doesNotThrow(() => draw('s22', base({ tr: 40 })));
  assert.doesNotThrow(() => draw('s22', base({ tr: 900 })));
});
