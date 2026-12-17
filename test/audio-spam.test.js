import test from 'node:test';
import assert from 'node:assert/strict';
// audio.js touches window/document when loaded: minimal stubs
globalThis.window = {}; globalThis.document = { addEventListener() {}, hidden: false };
const { allowed } = await import('../public/js/audio.js');

test('a swarm second (a hit, a kill and a gem every 50 ms snapshot) plays far fewer minor sounds than events', () => {
  let played = 0, events = 0;
  for (let at = 10000; at < 11000; at += 50) for (const n of ['hit', 'kill', 'gem']) { events++; if (allowed(n, at)) played++; }
  assert.equal(events, 60);
  assert.ok(played <= 16, 'played ' + played);   // measured 15 of 60 (the old gaps let about 50 of 60 through)
});

test('big sounds are not held back by the swarm limiter', () => {
  assert.ok(allowed('boss', 20000)); assert.ok(allowed('level', 20001)); assert.ok(allowed('hurt', 20002));
});

test('pickups and kills still get through while hits keep coming', () => {
  const got = { hit: 0, kill: 0, gem: 0 };
  for (let at = 30000; at < 31000; at += 50) for (const n of ['hit', 'kill', 'gem']) if (allowed(n, at)) got[n]++;
  assert.ok(got.kill >= 3 && got.gem >= 3 && got.hit >= 3, JSON.stringify(got));
});

test('volume prefs: defaults, clamping, junk ignored', async () => {
  const { loadPrefs, prefs } = await import('../public/js/fx.js');
  assert.equal(prefs.vsfx, 0.5); assert.equal(prefs.vmus, 1);
  assert.deepEqual({ ...loadPrefs({ vsfx: 3, vmus: -1 }) }, { vsfx: 1, vmus: 0 });
  assert.deepEqual({ ...loadPrefs({ vsfx: 'x', vmus: null }) }, {});
});
