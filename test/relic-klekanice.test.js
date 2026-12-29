// Klekánice, the 26th relic: 2 s without moving rings the evening bell, the monsters within 80 px stand for 1.5 s, at most every 30 s.
// Rust twins: server-rs/src/sim.rs (klekanice_*); the scene at the end is pinned there with the same number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';

const hero = (sim) => sim.players[0];
const fresh = (relic = 'klekanice') => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  if (relic) sim.gainRelic(hero(sim), relic);
  return sim;
};
const rings = (sim) => sim.ev.filter((v) => v[0] === 'r' && v[3] === 80).length;
const foe = (sim, dx, o = {}) => { const e = sim.spawn([hero(sim)], 0, false); Object.assign(e, { x: hero(sim).x + dx, y: hero(sim).y, hp: 1e6, maxHp: 1e6, spd: 0, dmg: 0, big: false }, o); return e; };
// `n` steps with the move key `dx`; how often the bell rang
const run = (sim, n, dx = 0) => { let c = 0; for (let i = 0; i < n; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, dx, 0); sim.step(); c += rings(sim); } return c; };

test('2 s without moving rings the bell: the monster within 80 px stands 1.5 s; the far one and the boss do not', () => {
  const sim = fresh(); sim.enemies = [];
  const near = foe(sim, 60), far = foe(sim, 150), boss = foe(sim, -60, { boss: true });
  assert.equal(run(sim, 39), 0, 'not before 2 s');
  assert.equal(run(sim, 1), 1);
  assert.ok(Math.abs(near.freezeUntil - (sim.tick * 0.05 + 1.5)) < 1e-9, `${near.freezeUntil}`);
  assert.equal(far.freezeUntil, 0); assert.equal(boss.freezeUntil, 0);
});

test('only after 2 s without a move, only with the relic and with a monster near', () => {
  const walk = fresh(); walk.enemies = []; foe(walk, 60);
  assert.equal(run(walk, 39) + run(walk, 1, 1) + run(walk, 39), 0, 'a step starts the 2 s again');
  const none = fresh(''); none.enemies = []; foe(none, 60);
  assert.equal(run(none, 40), 0, 'no relic');
  const empty = fresh(); empty.enemies = []; foe(empty, 400);
  assert.equal(run(empty, 40), 0, 'nothing near: the bell waits');
  Object.assign(empty.enemies[0], { x: hero(empty).x + 60, y: hero(empty).y });
  assert.equal(run(empty, 1), 1, 'and rings as soon as one is near');
});

test('the bell rests 30 s after it rang', () => {
  const sim = fresh(); sim.enemies = []; const e = foe(sim, 60);
  const step = () => { sim.enemies = [e]; Object.assign(e, { x: hero(sim).x + 60, y: hero(sim).y, hp: 1e6 }); return run(sim, 1); };
  const at = []; for (let i = 0; i < 700; i++) if (step()) at.push(sim.tick);
  assert.deepEqual(at, [40, 640]);
});

// s1 for 90 s, the hero standing still in the crowd: where every monster is, folded once a second
test('the bell scene: the same monsters in the same places as in the Rust sim (checksum pinned)', () => {
  const sim = fresh(); let h = 0, n = 0;
  const fold = (v) => { h = (h * 31 + (((Math.round(v) % 1000000007) + 1000000007) % 1000000007)) % 1000000007; };
  for (let i = 1; i <= 1800; i++) {
    n += run(sim, 1);
    if (i % 20 === 0) for (const e of sim.enemies) { fold(e.x * 100); fold(e.y * 100); }
  }
  console.log('BELL', h, n);
  assert.equal(n, BELLS); assert.equal(h, BELL_CHECKSUM);
});
const BELLS = 3, BELL_CHECKSUM = 274586321;   // the Rust twin pins the same two numbers
