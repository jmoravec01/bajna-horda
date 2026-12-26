import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newChar } from '../shared/meta.js';
import { runMeta, makeSim, Recorder, Replayer, stateHash, deathOf, hitSource, LAST_TICKS } from '../shared/replay.js';
import { BESTIARY, BOSS_LORE, DT } from '../shared/data.js';

// a run that is played until the hero dies (a hero who stands still in a hard mod), the way Run.frame records it
function diedRun({ dun = 's1', seed = 5, mods = { dmg: 4 }, max = 20 * 900, move = false } = {}) {
  const meta = runMeta({ seed, dun, char: { ...newChar(1, 'Test', 'bohatyr'), level: 2, talents: {}, companion: '' }, mods });
  const sim = makeSim(meta), rec = new Recorder(meta);
  let deadAt = null;   // the tick after the step that killed the hero (the sim sets 'over' one step later)
  for (let i = 0; i < max && !sim.over; i++) {
    const dx = move ? Math.cos(i / 40) : 0, dy = move ? Math.sin(i / 55) : 0;
    rec.dir(sim.tick, dx, dy); sim.setInput(1, dx, dy);
    while (sim.players[0].pending.length) { rec.act(sim.tick, 'choose', 0); sim.choose(1, 0); }
    sim.step();
    if (deadAt === null && sim.players[0].dead) deadAt = sim.tick;
  }
  return { sim, deadAt, log: JSON.parse(JSON.stringify(rec.finish(sim))) };
}

test('the watch window is 5 s of ticks at DT', () => {
  assert.equal(LAST_TICKS, 100);
  assert.equal(LAST_TICKS * DT, 5);
});

test('deathOf finds the tick the hero died on, the same as the recorded run', () => {
  const { sim, deadAt, log } = diedRun();
  assert.equal(sim.players[0].dead, true, 'the test run ended by death');
  const d = deathOf(log);
  assert.equal(d.tick, deadAt);
  assert.ok(d.killer, 'a killer is derived');
});

test('the derived killer is a bestiary monster, a boss or a hazard kind', () => {
  const { log } = diedRun();
  const k = deathOf(log).killer;
  if (k.kid) {
    assert.ok(k.kid.startsWith('b:') ? true : BESTIARY[k.kid] || k.kid === 'imp', 'known monster id: ' + k.kid);
  } else {
    assert.ok(k.hz, 'a hazard kind');
  }
});

test('a silent fast-forward to the start of the watch, then play to the death: same hash, ok', () => {
  const { sim, deadAt, log } = diedRun({ move: true, seed: 11, mods: null, max: 20 * 1500 });
  const { tick } = deathOf(log);
  assert.equal(tick, deadAt);
  assert.ok(sim.players[0].dead);
  const rp = new Replayer(log);
  const from = Math.max(0, tick - LAST_TICKS);
  while (rp.sim.tick < from && rp.next());
  assert.equal(rp.sim.tick, from);
  let frames = 0;
  while (rp.next()) frames++;
  assert.equal(rp.finish(), true);
  assert.equal(stateHash(rp.sim), log.hash);
  assert.ok(frames <= LAST_TICKS + 1, 'only the last 5 s is played');
});

test('a log that never ends by death (quit) has no death tick', () => {
  const meta = runMeta({ seed: 3, dun: 's1', char: { ...newChar(1, 'Test', 'bohatyr'), level: 4, talents: {}, companion: '' } });
  const sim = makeSim(meta), rec = new Recorder(meta);
  for (let i = 0; i < 200; i++) { rec.dir(sim.tick, 0, 0); sim.setInput(1, 0, 0); sim.step(); }
  const log = JSON.parse(JSON.stringify(rec.finish(sim)));
  assert.equal(sim.players[0].dead, false);
  assert.deepEqual(deathOf(log), { tick: null, killer: null });
});

test('hitSource: a hazard about to hit the hero is named by its kind; nothing near gives null', () => {
  const sim = makeSim(runMeta({ seed: 1, dun: 's1', char: { ...newChar(1, 'T', 'bohatyr'), level: 1, talents: {}, companion: '' } }));
  const p = sim.players[0];
  sim.enemies = []; sim.hazards = [];
  assert.equal(hitSource(sim, p), null);
  sim.hazards.push({ x: p.x, y: p.y, r: 20, dmg: 3, fuse: 0, lava: true });
  assert.deepEqual(hitSource(sim, p), { hz: 'lava' });
  sim.hazards = [{ x: p.x + 500, y: p.y, r: 20, dmg: 3, fuse: 0, lava: true }];
  assert.equal(hitSource(sim, p), null);
  // the pool he has stood in long enough: s1 has water
  let c = null; for (let i = 1; !c; i++) c = sim.terr.cell(i, 0) || sim.terr.cell(i, i);
  [p.x, p.y] = c[0]; assert.equal(hitSource(sim, p), null); p.lavAcc = 1.99; assert.deepEqual(hitSource(sim, p), { hz: 'water' });
});

// the new labels exist in both languages (the hint and the result button)
globalThis.document ??= { documentElement: {} };
const { t, setLang } = await import('../public/js/i18n.js');
test('watch labels: cs and en, none falls back to its key', () => {
  const keys = ['watch_last', 'killed_by', 'src_unknown', 'src_any', 'src_lava', 'src_fire', 'src_poison', 'src_thicket', 'src_quake', 'src_bolt', 'src_water'];
  for (const lang of ['cs', 'en']) {
    setLang(lang);
    for (const k of keys) assert.notEqual(t(k), k, `${lang}: ${k}`);
  }
  setLang('cs');
});
