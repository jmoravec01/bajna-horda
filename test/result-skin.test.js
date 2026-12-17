import test from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';

installCanvasStub();
const { heroSprite } = await import('../public/js/sprites.js');

// the result card draws my own hero with my skin (render.js skinFor); the same class with another skin must differ
test('result card: my hero sprite uses the skin tint, the class colours without one', () => {
  const plain = heroSprite('perun', 0, '');
  const gold = heroSprite('perun', 0, 'zlaty');
  assert.notEqual(plain, gold);
  assert.equal(heroSprite('perun', 0, ''), plain);
  assert.equal(heroSprite('perun', 0, 'zlaty'), gold);
});
