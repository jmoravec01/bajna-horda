import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { CLASS, CLASSES, WEAPON, WEAPON_IDX, ARCH, DT, starterOf } from '../shared/data.js';
import { newChar, newProfile, createChar, classUnlocked } from '../shared/meta.js';

const ch = (cls, level = 5) => ({ ...newChar(1, 't', cls), level });
const foe = (sim, x, y, extra = {}) => {
  const e = { id: -(sim.enemies.length + 10), type: 0, arch: ARCH.slime, beh: 'chase', x, y, hp: 1e6, maxHp: 1e6, dmg: 0, spd: 0, r: 5, xp: 0, kx: 0, ky: 0, t: 0, dead: false, flash: 0, slowUntil: 0, slowF: 0, freezeUntil: 0, hm: null, boss: false, elite: false, big: false, st: 0, dashX: 0, dashY: 0, ...extra };
  sim.enemies.push(e); return e;
};
const rings = (sim) => sim.ev.filter((e) => e[0] === 'r');

test('the Svarožič and the Leší are classes 19 and 20: traits, weapons, starters, unlocks', () => {
  assert.equal(CLASSES.length, 22);
  assert.equal(CLASSES[18].id, 'svarozic'); assert.equal(CLASSES[19].id, 'lesij');
  const s = CLASS.svarozic, l = CLASS.lesij;
  assert.deepEqual(s.anvil, { every: 8, r: 70, dmg: 12, knock: 4 });
  assert.deepEqual(l.mark, { every: 4, r: 220, dur: 5, f: 0.3 });
  assert.equal(s.weapon, 'kovadlo'); assert.equal(l.weapon, 'stopa');
  assert.equal(WEAPON.kovadlo.kind, 'sweep'); assert.equal(WEAPON.stopa.kind, 'homing');
  assert.equal(WEAPON_IDX.kovadlo, 41); assert.equal(WEAPON_IDX.stopa, 42);
  assert.equal(starterOf('svarozic'), 'hammer1'); assert.equal(starterOf('lesij'), 'bow1');
  for (const c of [s, l]) assert.ok(/^#[0-9a-f]{6}$/.test(c.col) && c.cs && c.en && c.cs_d && c.en_d);
  assert.deepEqual(s.need, { dun: 's20', coins: 9000 });
  assert.deepEqual(l.need, { dun: 's21', coins: 9500 });
  const fresh = newProfile();
  assert.equal(createChar(fresh, 'Kovar', 'svarozic', 1), 'locked');
  assert.equal(createChar(fresh, 'Les', 'lesij', 1), 'locked');
  const cleared = newProfile(); cleared.progress.single = 20;
  assert.equal(classUnlocked(cleared, 'svarozic'), true);
  assert.equal(classUnlocked(cleared, 'lesij'), false);
  const rich = newProfile(); rich.coins = 9500;
  assert.equal(classUnlocked(rich, 'lesij'), true);
});

test('the anvil: every 8 s a ring of 70 px hurts and knocks back the foes inside it, and not the ones outside', () => {
  const sim = new Sim({ seed: 2, dungeonId: 's1', players: [ch('svarozic')] });
  const p = sim.players[0];
  p.x = 0; p.y = 0; p.weapons = []; p.anvilCd = 0;
  const near = foe(sim, 40, 0), far = foe(sim, 100, 0);
  const d0 = Math.hypot(near.x - p.x, near.y - p.y);
  sim.setInput(1, 0, 0); sim.step();
  const want = sim.dmgMul(p) * CLASS.svarozic.anvil.dmg;
  assert.ok(Math.abs((1e6 - near.hp) - want) < 1e-6, `the near foe takes 12 x the dmg multiplier (${1e6 - near.hp} vs ${want})`);
  assert.equal(far.hp, 1e6, 'the far foe (100 px, outside the 70 px ring) is untouched');
  assert.ok(Math.hypot(near.x - p.x, near.y - p.y) > d0, 'the near foe is knocked back');
  assert.equal(rings(sim).filter((e) => e[3] === 70).length, 1, 'one ring event of 70 px');
  // the next strike is 8 s later, not before
  let strikes = 0;
  for (let i = 0; i < Math.round(8.5 / DT); i++) { p.hp = p.maxHp; sim.step(); strikes += rings(sim).filter((e) => e[3] === 70).length; }
  assert.equal(strikes, 1, 'one more strike in the next 8.5 s');
});

test('the anvil does not hit a boss with a knock', () => {
  const sim = new Sim({ seed: 2, dungeonId: 's1', players: [ch('svarozic')] });
  const p = sim.players[0];
  p.x = 0; p.y = 0; p.weapons = []; p.anvilCd = 0;
  const boss = foe(sim, 30, 0, { boss: true, r: 20, maxHp: 1e6 });
  sim.setInput(1, 0, 0); sim.step();
  assert.ok(boss.hp < 1e6, 'the boss takes the hit');
  assert.equal(boss.kx, 0, 'and is not knocked');
});

test('the mark: every 4 s the nearest non-boss foe within 220 px is marked for 5 s; its hits take +30 % from every hero', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [ch('lesij')] });
  const p = sim.players[0];
  p.x = 0; p.y = 0; p.weapons = []; p.markCd = 0;
  const far = foe(sim, 100, 0), near = foe(sim, 50, 0), outside = foe(sim, 260, 0), boss = foe(sim, 10, 0, { boss: true, r: 20 });
  sim.setInput(1, 0, 0); sim.step();
  assert.ok(near.markUntil > sim.tick * DT, 'the nearest non-boss foe is marked');
  assert.equal(near.markF, 0.3);
  assert.ok(!far.markUntil && !outside.markUntil && !boss.markUntil, 'no other foe, and never a boss');
  // a hit on the marked foe: 10 dmg becomes 13 (any hero, here no hero)
  const before = near.hp; sim.hurtEnemy(near, 10, null, true);
  assert.ok(Math.abs((before - near.hp) - 13) < 1e-9, 'a marked foe takes 30 % more');
  const other = far.hp; sim.hurtEnemy(far, 10, null, true);
  assert.equal(far.hp, other - 10, 'an unmarked foe takes the plain damage');
  // the mark ends after 5 s (no new mark is set meanwhile: the timer is held back)
  p.markCd = 1e9;
  for (let i = 0; i < Math.round(5.5 / DT); i++) { p.hp = p.maxHp; sim.step(); }
  assert.ok(!(near.markUntil > sim.tick * DT), 'the mark is gone after 5 s');
});

test('the mark ring is announced once per placed mark', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [ch('lesij')] });
  const p = sim.players[0];
  p.x = 0; p.y = 0; p.weapons = []; p.markCd = 0;
  foe(sim, 60, 0);
  let marks = 0;
  for (let i = 0; i < Math.round(12 / DT); i++) { p.hp = p.maxHp; sim.step(); marks += rings(sim).filter((e) => e[3] === 16).length; }
  assert.equal(marks, 3, 'marks at about 0, 4 and 8 s (the next one would come at 12 s)');
});

// the parity checksum: the same scene as the Rust test `the_same_anvil_and_mark_checksum_as_the_js_sim` (seed 11, s1, a svarozic and a lesij 30 px
// apart, both standing still for 600 ticks; the fold is every 100 ticks and at the end).
const foldAnvil = (h, sim) => {
  const push = (v) => { h = (h * 31 + v) % 1000000007; };
  const num = (v) => Math.round(v * 100);
  for (const p of sim.players) { push(num(p.x)); push(num(p.y)); push(num(p.dmgDone)); push(Math.round(p.hp)); }
  push(sim.enemies.filter((e) => !e.dead).length);
  return h;
};
const ANVIL_MARK_CHECKSUM = 748050089;   // the same number as the Rust test the_same_anvil_and_mark_checksum_as_the_js_sim
test('the anvil and mark scene: the two sims produce the same numbers (checksum pinned)', () => {
  const lvl1 = (cls) => ({ ...newChar(1, 't', cls), level: 1, held: 'staff1', arms: { staff1: 0 } });   // the same heroes as the Rust input(cls, 1)
  const sim = new Sim({ seed: 11, dungeonId: 's1', players: [lvl1('svarozic'), lvl1('lesij')] });
  const [s, b] = sim.players;
  s.x = 0; s.y = 0; b.x = 30; b.y = 0;
  let h = 0;
  for (let i = 1; i <= 600; i++) {
    sim.setInput(1, 0, 0); sim.setInput(2, 0, 0);
    s.hp = s.maxHp; b.hp = b.maxHp; sim.step();
    if (i % 100 === 0) h = foldAnvil(h, sim);
  }
  assert.ok(s.dmgDone > 0 && b.dmgDone > 0, 'both heroes fought');
  assert.equal(h, ANVIL_MARK_CHECKSUM);
});

test('the Svarožič and the Leší finish runs on every dungeon with the bot-free sim (no NaN)', () => {
  for (const dun of ['s1', 's20', 's24']) {
    const sim = new Sim({ seed: 4, dungeonId: dun, players: [ch('svarozic', 8), ch('lesij', 8)] });
    for (let i = 0; i < 400; i++) { for (const p of sim.players) p.hp = p.maxHp; sim.step(); }
    for (const p of sim.players) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.dmgDone), dun);
  }
});
