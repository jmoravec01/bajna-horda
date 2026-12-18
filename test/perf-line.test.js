import { test } from 'node:test';
import assert from 'node:assert/strict';
import { perfHeader } from '../public/js/perf-line.js';

test('perf header: fps from the median frame gap, slow count, camera jerk', () => {
  const s = perfHeader({ medMs: 16.7, slow: 2, total: 40, jerk: '1/9' });
  assert.match(s, /^60 fps  frame 16\.7 ms  slow 2\/40  camjerk 1\/9/);
});

test('perf header: unknown enemy count and no round trip show a dash (solo without net)', () => {
  const s = perfHeader({ medMs: 20, slow: 0, total: 10 });
  assert.match(s, /ents -  rtt -$/);
  assert.match(s, /^50 fps/);
});

test('perf header: enemy count and rounded round trip when known', () => {
  const s = perfHeader({ medMs: 33.3, ents: 42, rtt: 87.6 });
  assert.match(s, /ents 42  rtt 88 ms$/);
  assert.match(s, /^30 fps/);
});

test('perf header: zero or missing frame time does not divide by zero', () => {
  assert.match(perfHeader({ medMs: 0 }), /^0 fps/);
  assert.match(perfHeader({}), /^0 fps  frame 0\.0 ms/);
});

test('perf header: a non-finite round trip shows a dash', () => {
  assert.match(perfHeader({ medMs: 16, rtt: NaN }), /rtt -$/);
});
