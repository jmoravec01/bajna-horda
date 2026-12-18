import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newChar } from '../shared/meta.js';
import { runMeta, makeSim, Recorder, Replayer, stateHash } from '../shared/replay.js';

// plays a run the way Run.frame does: the move is set before each step, level-up choices are applied at their tick
function playRun(meta, ticks, { quit = false } = {}) {
  const sim = makeSim(meta), rec = new Recorder(meta);
  let acts = 0;
  for (let i = 0; i < ticks && !sim.over; i++) {
    const dx = Math.cos(i / 40) * (i % 300 < 150 ? 1 : 0.4), dy = Math.sin(i / 55);
    rec.dir(sim.tick, dx, dy); sim.setInput(1, dx, dy);
    while (sim.players[0].pending.length) {
      // a pick, a reroll now and then, a banish, like a player would
      const n = acts++;
      if (n % 5 === 3) { rec.act(sim.tick, 'reroll'); sim.reroll(1); if (!sim.players[0].pending.length) break; }
      if (n % 7 === 6 && sim.players[0].bn > 0) { rec.act(sim.tick, 'banish', 0); sim.banish(1, 0); if (!sim.players[0].pending.length) break; }
      rec.act(sim.tick, 'choose', n % 3); sim.choose(1, n % 3);
    }
    sim.step();
  }
  if (quit) rec.act(sim.tick, 'choose', 0), sim.choose(1, 0);   // an event after the last step, like a quit menu pick
  return { sim, log: JSON.parse(JSON.stringify(rec.finish(sim))), acts };
}

const hero = () => ({ ...newChar(1, 'Test', 'bohatyr'), level: 4, talents: {}, companion: '' });

function replayLog(log) {
  const rp = new Replayer(log);
  while (rp.next());
  return { ok: rp.finish(), hash: stateHash(rp.sim), tick: rp.sim.tick };
}

test('replay round trip: the same final state hash as the recorded run', () => {
  const meta = runMeta({ seed: 4242, dun: 's1', char: hero(), mods: null, skin: 'x', comp: 'domovoj' });
  const { sim, log, acts } = playRun(meta, 20 * 150);
  assert.ok(acts > 0, 'the run had level-up choices');
  assert.ok(log.ev.some((e) => e[1] === 'c') && log.ev.some((e) => e[1] === 'd'), 'log holds moves and picks');
  const r = replayLog(log);
  assert.equal(r.tick, sim.tick);
  assert.equal(r.hash, log.hash);
  assert.equal(r.ok, true);
});

test('replay round trip with mods on a hazard dungeon (run ends by death) and a quit run', () => {
  const meta = runMeta({ seed: 77, dun: 's27', char: hero(), mods: { spd: 1.1, hp: 1.2, dmg: 0.9 } });
  const { log } = playRun(meta, 20 * 200, { quit: true });
  const r = replayLog(log);
  assert.equal(r.ok, true);
  assert.equal(r.hash, log.hash);
});

test('the hash notices a changed move (not a checksum that always matches)', () => {
  const meta = runMeta({ seed: 4242, dun: 's1', char: hero() });
  const { log } = playRun(meta, 20 * 120);
  const bad = JSON.parse(JSON.stringify(log));
  const k = bad.ev.findIndex((e) => e[1] === 'd' && e[0] > 200);
  bad.ev[k][2] = -bad.ev[k][2] - 0.5; bad.ev[k][3] = -bad.ev[k][3];
  assert.equal(replayLog(bad).ok, false);
});

test('a log replayed twice gives the same result (no shared state)', () => {
  const meta = runMeta({ seed: 9, dun: 's2', char: hero() });
  const { log } = playRun(meta, 20 * 60);
  assert.equal(replayLog(log).hash, replayLog(log).hash);
  assert.equal(replayLog(log).ok, true);
});
