import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, weaponStats } from '../shared/sim.js';
import { MAX_ITEM_LVL } from '../shared/data.js';

const mk = () => new Sim({ seed: 3, dungeonId: 's1', players: [{ name: 'a', cls: 'bohatyr', level: 1, equip: { armor: 1, ring: 1, boots: 1 }, arms: {}, held: 'club1' }] });

test('a chest offers the evolution of a maxed weapon with its partner passive; a level-up does not', () => {
  const s = mk(), p = s.players[0];
  p.weapons = [{ id: 'kosa', lvl: MAX_ITEM_LVL, cd: 0.3, ang: 0 }];
  assert.ok(!s.choices(p, true).some((c) => c[2] > MAX_ITEM_LVL), 'no partner passive, no evolution');
  p.passives.magnet = 1;
  assert.ok(!s.choices(p, false).some((c) => c[2] > MAX_ITEM_LVL));
  assert.deepEqual(s.choices(p, true)[0], ['w', 'kosa', MAX_ITEM_LVL + 1]);
  const a = weaponStats('kosa', MAX_ITEM_LVL), b = weaponStats('kosa', MAX_ITEM_LVL + 1);
  assert.ok(b.dmg > a.dmg * 1.6 && b.cd < a.cd);
});

test('a reroll of a chest draw keeps the evolution', () => {
  const s = mk(), p = s.players[0];
  p.weapons = [{ id: 'kosa', lvl: MAX_ITEM_LVL, cd: 0.3, ang: 0 }]; p.passives.magnet = 1;
  p.pending.push(s.choices(p, true));
  assert.ok(s.reroll(1));
  assert.equal(p.pending[0][0][2], MAX_ITEM_LVL + 1);
  s.choose(1, 0);
  assert.equal(p.weapons[0].lvl, MAX_ITEM_LVL + 1);
});
