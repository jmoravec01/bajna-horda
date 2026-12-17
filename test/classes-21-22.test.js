// The two classes of the r5 batch: Mokoš (the thread mends the heroes near her every 10 s) and Ježibaba (the brew: a poison pool under the nearest foe every 10 s).
// Rust twins: server-rs/src/sim.rs (classes_21_22_*); the scripted scene is pinned in test/parity-r5.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { CLASSES, CLASS, WEAPON, WEAPON_IDX, ARM, starterOf } from '../shared/data.js';

const hero = (id) => ({ ...newChar(1, 't', id), level: 1, held: 'staff1', arms: { staff1: 0 } });

test('the two classes are in the data: Mokoš (mend) and Ježibaba (brew), each with its own weapon and an unlock', () => {
  assert.equal(CLASSES.length, 22);
  assert.equal(CLASS.mokos.weapon, 'vreteno');
  assert.equal(CLASS.jezibaba.weapon, 'kotel');
  assert.equal(WEAPON.vreteno.kind, 'orbit');
  assert.equal(WEAPON.kotel.kind, 'bomb');
  assert.equal(WEAPON_IDX.vreteno, 43);
  assert.equal(WEAPON_IDX.kotel, 44);
  assert.equal(CLASS.mokos.need.dun, 's23');
  assert.equal(CLASS.jezibaba.need.dun, 's24');
  assert.equal(starterOf('mokos'), 'staff1');     // shared with Morana
  assert.equal(starterOf('jezibaba'), 'wand1');   // shared with Vedma
  assert.ok(ARM.wand1 && ARM.staff1);
});

test('mokos: every 10 s the thread mends each hero within 150 px by 4 % of max hp, herself included, not the far ones', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero('mokos'), hero('bohatyr'), hero('bohatyr')] });
  sim.spawnAcc = -1e9;
  const [m, near, far] = sim.players;
  m.x = 0; m.y = 0; near.x = 100; near.y = 0; far.x = 400; far.y = 0;
  for (const p of sim.players) p.hp = p.maxHp * 0.5;
  for (let i = 0; i < 205; i++) { sim.setInput(0, 0, 0); sim.step(); sim.enemies = []; }   // 10 s and a little over (float drift on the timer)
  assert.ok(Math.abs(near.hp - (near.maxHp * 0.5 + near.maxHp * 0.04)) < 1, `near ${near.hp} of ${near.maxHp}`);
  assert.ok(Math.abs(m.hp - (m.maxHp * 0.5 + m.maxHp * 0.04)) < 1, `self ${m.hp}`);
  assert.ok(Math.abs(far.hp - far.maxHp * 0.5) < 1e-9, `far ${far.hp}`);
});

test('jezibaba: every 10 s a brew (a poison zone) lands under the nearest foe; no foe, no brew', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero('jezibaba')] });
  sim.spawnAcc = -1e9;
  sim.enemies = [];
  for (let i = 0; i < 150; i++) { sim.setInput(0, 0, 0); sim.step(); }
  assert.equal(sim.objs.filter((o) => o.kind === 'z' && o.wid === 'kotel').length, 0, 'no foe within 240 px, no brew');
  sim.spawn([sim.players[0]], 0, false);
  for (let i = 0; i < 60; i++) { sim.setInput(0, 0, 0); sim.step(); }
  const z = sim.objs.filter((o) => o.kind === 'z' && o.wid === 'kotel');
  assert.equal(z.length, 1, 'one brew after the first 10 s with a foe near');
  assert.equal(z[0].r, 40); assert.equal(z[0].every, 0.5);
});
