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

test('release times stay evenly spaced although arrivals jitter (no 2-3-4 frame beat)', () => {
  const j = new Jitter(); let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const at = [];
  for (let i = 0; i < 300; i++) { j.add(i, 1000 + i * 50 + (rnd() - 0.5) * 12); for (const q of j.due(1e9)) at.push(q.at); }
  const d = at.slice(1).map((x, i) => x - at[i]), m = d.reduce((a, b) => a + b) / d.length;
  assert.ok(Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / d.length) < 2, 'interval spread under 2 ms (raw arrivals: ~3.5 ms)');
});
