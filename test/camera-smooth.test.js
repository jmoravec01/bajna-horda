// Server runs: late packets must not make the predicted camera surge, and a real speed mismatch must still converge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';

installCanvasStub();
const { Run } = await import('../public/js/game.js');
const { Jitter } = await import('../public/js/jitter.js');

// a hero walking east at `real` px/s (the client believes 52); snapshots every 100 ms, every 7th one is `late` ms late
function drive(real, late) {
  const run = Object.assign(Object.create(Run.prototype), { meId: 1, spec: 0, pp: null, cam: null, mode: 'multi', net: { rtt: 20 }, jit: new Jitter(), scene: { land: { t: { walk: () => 1 } }, cur: null, tCur: 0 },
    apply(s, at) { this.scene.cur = s; this.scene.tCur = at; } });
  const q = []; let due = 0, prev = null, x = 0;
  const speeds = [];   // the snapshots go through the real jitter queue, as in the client
  for (let n = 0; n < 150; n++) due = Math.max(due, n * 100 + 10 + (n % 7 === 6 ? late : 0)), q.push({ at: due, x: real * n / 10 });
  for (let now = 17; now < 14000; now += 17) {
    while (q.length && q[0].at <= now) { x = q[0].x; run.push({ me: { spd: 52 }, p: [[1, x, 0, 9, 9, 0]] }, q.shift().at); }
    run.drain(now);
    if (!run.scene.cur) continue;
    run.predict([1, 0], 0.017, now);
    if (prev !== null && now > 3000) speeds.push((run.pp[0] - prev) / 0.017);
    prev = run.pp[0];
  }
  return { min: Math.min(...speeds), max: Math.max(...speeds), lead: run.pp[0] - x };
}

test('late snapshots do not make the predicted camera surge', () => {
  const r = drive(52, 300);
  assert.ok(r.min > 52 * 0.75 && r.max < 52 * 1.25, JSON.stringify(r));
});

test('a server that moves the hero slower than predicted is still followed', () => {
  const r = drive(30, 0);
  assert.ok(Math.abs(r.lead) < 35, JSON.stringify(r));
});
