// Pixel+: a flat sprite gets a lit top/left rim and a shaded bottom/right rim, nothing else changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { make } = await import('../public/js/sprites.js');

test('make() bevels the rim of a 3x3 block and leaves the centre and the size alone', () => {
  const s = make(3, 3, (x) => { x.fillStyle = '#808080'; x.fillRect(0, 0, 3, 3); }, true), b = make(3, 3, (x) => { x.fillStyle = '#808080'; x.fillRect(0, 0, 3, 3); });
  const g = (c, i, j) => c.ctx.buf[((j + 1) * c.width + i + 1) * 4];     // +1: the outline pad
  assert.equal(b.width, s.width, 'same size as the unbevelled sprite');
  assert.equal(g(s, 0, 0), 128, 'noOutline sprites (bullets) stay flat');
  assert.deepEqual([g(b, 0, 0), g(b, 1, 0), g(b, 0, 2)], [160, 160, 160], 'top and left rim are lit');
  assert.deepEqual([g(b, 2, 1), g(b, 1, 2), g(b, 2, 2)], [96, 96, 96], 'bottom and right rim are shaded');
  assert.equal(g(b, 1, 1), 128, 'the centre keeps the base colour');
});
