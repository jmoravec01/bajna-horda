// PLAN B4 "weapon evolutions 6 -> 12": 12 pairs, one per in-run weapon kind; the eight new ones are checked one by one.
// The Rust twin is `the_twelve_evolutions_are_configured_and_offered` in server-rs/src/sim.rs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, weaponStats, applyEvolution } from '../shared/sim.js';
import { MAX_ITEM_LVL, EVOLUTIONS, EVOLUTION_CONFIG, WEAPONS, WEAPON, PASSIVES } from '../shared/data.js';

const NEW = ['peklo', 'kyj', 'jed', 'cepice', 'chaloupka', 'duch', 'zvon', 'led'];
const mk = (seed = 3) => new Sim({ seed, dungeonId: 's1', players: [{ name: 'a', cls: 'bohatyr', level: 1, equip: { armor: 1, ring: 1, boots: 1 }, arms: {}, held: 'club1' }] });

test('twelve evolutions, unique weapons, each with a real passive and a config', () => {
  assert.equal(EVOLUTIONS.length, 12);
  assert.equal(new Set(EVOLUTIONS.map((e) => e.w)).size, 12, 'one evolution per weapon');
  for (const e of EVOLUTIONS) {
    assert.ok(WEAPON[e.w], `${e.w} exists`);
    assert.ok(!WEAPON[e.w].held, `${e.w} is an in-run weapon`);
    assert.ok(PASSIVES.some((p) => p.id === e.p), `${e.p} exists`);
    assert.ok(EVOLUTION_CONFIG[e.w], `${e.w} has a config`);
  }
  assert.equal(Object.keys(EVOLUTION_CONFIG).length, 12);
});

test('every in-run weapon kind has an evolution', () => {
  const kinds = new Set(WEAPONS.filter((w) => !w.held).map((w) => w.kind));
  const covered = new Set(EVOLUTIONS.map((e) => WEAPON[e.w].kind));
  assert.deepEqual([...kinds].filter((k) => !covered.has(k)), [], 'no kind without an evolution');
  assert.equal(kinds.size, 10);
});

test('the eight new evolutions: Czech and English suffixes, a tint, and a stronger faster second form', () => {
  const max = MAX_ITEM_LVL;
  for (const id of NEW) {
    const c = EVOLUTION_CONFIG[id];
    assert.match(c.tint, /^#[0-9a-f]{6}$/i, `${id} tint`);
    assert.ok(c.nameSuffix.startsWith(': ') && c.nameSuffix.length > 2, `${id} cs suffix`);
    assert.ok(c.nameSuffixEn.startsWith(': ') && c.nameSuffixEn.length > 2, `${id} en suffix`);
    const evo = applyEvolution(id, max + 1);
    assert.ok(evo && evo.evolved, `${id} evolves at max+1`);
    assert.equal(evo.tint, c.tint);
    assert.equal(evo.nameSuffix, c.nameSuffix);
    assert.equal(evo.nameSuffixEn, c.nameSuffixEn);
    assert.equal(applyEvolution(id, max), null, `${id} not before the max level`);
    const a = weaponStats(id, max), b = weaponStats(id, max + 1);
    assert.ok(b.dmg > a.dmg * 1.6, `${id} second form hits harder`);
    assert.ok(b.cd < a.cd, `${id} second form fires faster`);
  }
});

test('the chest offers each evolution with its partner passive, first in the draw', () => {
  for (const e of EVOLUTIONS) {
    const s = mk(), p = s.players[0];
    p.weapons = [{ id: e.w, lvl: MAX_ITEM_LVL, cd: 0.3, ang: 0 }];
    assert.ok(!s.choices(p, true).some((c) => c[2] > MAX_ITEM_LVL), `${e.w}: no partner passive, no offer`);
    p.passives[e.p] = 1;
    assert.deepEqual(s.choices(p, true)[0], ['w', e.w, MAX_ITEM_LVL + 1], `${e.w}: offered with ${e.p}`);
    assert.ok(!s.choices(p, false).some((c) => c[2] > MAX_ITEM_LVL), `${e.w}: a level-up never offers it`);
  }
});

test('the chest event flags a new evolution, and choosing it levels the weapon up', () => {
  const s = mk(), p = s.players[0];
  p.weapons = [{ id: 'zvon', lvl: MAX_ITEM_LVL, cd: 1, ang: 0 }];
  p.passives.moudrost = 1;
  s.ev = [];
  s.take(p, { id: 99, tier: 6, x: p.x, y: p.y, v: 0, mag: false }, [p]);
  assert.deepEqual(s.ev.filter((v) => v[0] === 'C'), [['C', p.id, 1]]);
  assert.ok(s.choose(1, 0));
  assert.equal(p.weapons[0].lvl, MAX_ITEM_LVL + 1);
});

test('kopi (proj, no pair) still has no evolution; led now has one', () => {
  assert.equal(applyEvolution('kopi', MAX_ITEM_LVL + 1), null);
  assert.ok(applyEvolution('led', MAX_ITEM_LVL + 1));
});
