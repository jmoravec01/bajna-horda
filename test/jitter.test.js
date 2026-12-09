import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Jitter } from '../public/js/jitter.js';

test('steady 50 ms stream: no extra delay, snapshots released in order', () => {
  const j = new Jitter(); let t = 1000;
  for (let i = 0; i < 100; i++) { j.add(i, t); t += 50; }
  assert.ok(j.delay < 5, 'delay ' + j.delay);
  assert.deepEqual(j.due(1e9).map((x) => x.snap), [...Array(100).keys()]);
});

test('jittery stream (+-60 ms): the delay grows to cover it and stays capped', () => {
  const j = new Jitter(); let t = 1000, k = 0;
  for (let i = 0; i < 200; i++) { t += 50 + (k++ % 2 ? 60 : -40); j.add(i, t); }
  assert.ok(j.delay > 60 && j.delay <= 250, 'delay ' + j.delay);
});

test('a long pause (hidden tab) does not count as jitter; delay shrinks back slowly', () => {
  const j = new Jitter(); let t = 0;
  for (let i = 0; i < 50; i++) { t += i % 2 ? 100 : 10; j.add(i, t); }
  const hi = j.delay; t += 5000; j.add(0, t); assert.equal(j.delay <= hi, true);
  for (let i = 0; i < 300; i++) { t += 50; j.add(i, t); }
  assert.ok(j.delay < hi / 2, `${j.delay} < ${hi}/2`);
});
