import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newChar } from '../shared/meta.js';
import { runMeta, makeSim, Recorder, Replayer, stateHash } from '../shared/replay.js';
import { toHorde, openHorde, checkHorde, MAX_BYTES, hordeName } from '../shared/replay-file.js';

// the same driver as test/replay.test.js: a move before each step, level-up choices at their tick
function playRun(meta, ticks, { quit = false } = {}) {
  const sim = makeSim(meta), rec = new Recorder(meta);
  let acts = 0;
  for (let i = 0; i < ticks && !sim.over; i++) {
    const dx = Math.cos(i / 40) * (i % 300 < 150 ? 1 : 0.4), dy = Math.sin(i / 55);
    rec.dir(sim.tick, dx, dy); sim.setInput(1, dx, dy);
    while (sim.players[0].pending.length) {
      const n = acts++;
      if (n % 5 === 3) { rec.act(sim.tick, 'reroll'); sim.reroll(1); if (!sim.players[0].pending.length) break; }
      if (n % 7 === 6 && sim.players[0].bn > 0) { rec.act(sim.tick, 'banish', 0); sim.banish(1, 0); if (!sim.players[0].pending.length) break; }
      rec.act(sim.tick, 'choose', n % 3); sim.choose(1, n % 3);
    }
    sim.step();
  }
  if (quit) rec.act(sim.tick, 'choose', 0), sim.choose(1, 0);
  return { sim, log: JSON.parse(JSON.stringify(rec.finish(sim))), acts };
}

const hero = () => ({ ...newChar(1, 'Test', 'bohatyr'), level: 4, talents: {}, companion: '' });
const recorded = () => playRun(runMeta({ seed: 4242, dun: 's1', char: hero(), mods: null, skin: '', comp: 'domovoj' }), 20 * 150).log;
const finalOf = (log, step = 1) => { const rp = new Replayer(log); while (rp.advance(step)); rp.finish(); return { hash: stateHash(rp.sim), tick: rp.sim.tick, ok: rp.ok }; };

test('export -> import round trip: same final hash as the run', () => {
  const log = recorded();
  const text = JSON.stringify(toHorde(log));
  const back = openHorde(text);
  assert.equal(back.hash, log.hash);
  const r = finalOf(back);
  assert.equal(r.hash, log.hash);
  assert.equal(r.ok, true);
  assert.match(hordeName(log), /^horda-s1-[0-9a-f]{8}\.horde$/);
});

test('the file keeps the spec keys: v, seed, hero, inputs, finalHash, build', () => {
  const o = toHorde(recorded());
  for (const k of ['v', 'seed', 'hero', 'inputs', 'finalHash', 'build']) assert.ok(k in o, k);
  assert.equal(o.v, 24);
  assert.doesNotThrow(() => checkHorde(o));
});

test('tampered file is rejected: a changed move, or a changed finalHash', () => {
  const o = JSON.parse(JSON.stringify(toHorde(recorded())));
  const k = o.inputs.findIndex((e) => e[1] === 'd' && e[0] > 200);
  o.inputs[k][2] = -o.inputs[k][2] - 0.5; o.inputs[k][3] = -o.inputs[k][3];
  assert.throws(() => openHorde(JSON.stringify(o)), (e) => e.code === 'mismatch');
  const h = JSON.parse(JSON.stringify(toHorde(recorded()))); h.finalHash = '00000000';
  assert.throws(() => openHorde(JSON.stringify(h)), (e) => e.code === 'mismatch');
});

test('oversize file is rejected before parsing (2 MB cap)', () => {
  assert.throws(() => openHorde(' '.repeat(MAX_BYTES + 1)), (e) => e.code === 'size');
  assert.throws(() => openHorde('{"v":1,"pad":"' + 'x'.repeat(MAX_BYTES) + '"}'), (e) => e.code === 'size');
});

test('wrong version, unknown fields and bad types are rejected, never evaluated', () => {
  const base = toHorde(recorded());
  assert.throws(() => openHorde(JSON.stringify({ ...base, v: 1 })), (e) => e.code === 'version');
  assert.throws(() => openHorde(JSON.stringify({ ...base, extra: 1 })), (e) => e.code === 'bad');
  assert.throws(() => openHorde(JSON.stringify({ ...base, dun: 'nope' })), (e) => e.code === 'bad');
  assert.throws(() => openHorde(JSON.stringify({ ...base, seed: 1.5 })), (e) => e.code === 'bad');
  assert.throws(() => openHorde(JSON.stringify({ ...base, hero: { ...base.hero, cls: 'constructor' } })), (e) => e.code === 'bad');
  assert.throws(() => openHorde(JSON.stringify({ ...base, mods: null }).replace('"mods":null', '"mods":{"__proto__":1}')), (e) => e.code === 'bad');
  assert.throws(() => openHorde(JSON.stringify({ ...base, inputs: [[5, 'd', 0, 0], [2, 'd', 0, 0]] })), (e) => e.code === 'bad');
  assert.throws(() => openHorde(JSON.stringify({ ...base, inputs: [[0, 'x']] })), (e) => e.code === 'bad');
  assert.throws(() => openHorde('not json'), (e) => e.code === 'bad');
  assert.throws(() => openHorde('[]'), (e) => e.code === 'bad');
});

test('speed: 4x (four ticks per frame) gives the same hash and tick count as 1x', () => {
  const log = recorded();
  const one = finalOf(log, 1), four = finalOf(log, 4);
  assert.equal(four.tick, one.tick);
  assert.equal(four.hash, one.hash);
  assert.equal(one.ok, true);
  assert.equal(four.ok, true);
});
