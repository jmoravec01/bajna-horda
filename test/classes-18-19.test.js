import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { CLASS, CLASSES, ARCH, DT, starterOf } from '../shared/data.js';
import { newChar, newProfile, createChar, classUnlocked } from '../shared/meta.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level });
const foe = (sim, x, y, extra = {}) => {
  const e = { id: -(sim.enemies.length + 10), type: 0, arch: ARCH.slime, beh: 'chase', x, y, hp: 1e6, maxHp: 1e6, dmg: 0, spd: 0, r: 5, xp: 0, kx: 0, ky: 0, t: 0, dead: false, flash: 0, slowUntil: 0, slowF: 0, freezeUntil: 0, hm: null, boss: false, elite: false, big: false, st: 0, dashX: 0, dashY: 0, ...extra };
  sim.enemies.push(e); return e;
};

test('the two new classes are in the data with their traits, unlocks and starters', () => {
  assert.equal(CLASSES.length, 22);   // 18 + the Svarožič and the Leší (classes 19 and 22)
  const u = CLASS.utopenec, h = CLASS.hejkal;
  assert.deepEqual(u.minion, { hp: 60, dmg: 8, cd: 0.9, range: 110, speed: 150, bite: 3, respawn: 10 });
  assert.deepEqual(h.lure, { every: 6, r: 120, pull: 24 });
  assert.deepEqual(u.need, { dun: 's9', coins: 4000 });
  assert.deepEqual(h.need, { dun: 's12', coins: 7000 });
  assert.equal(starterOf('utopenec'), 'whip1');
  assert.equal(starterOf('hejkal'), 'gusle1');
  for (const c of [u, h]) assert.ok(/^#[0-9a-f]{6}$/.test(c.col) && c.cs && c.en && c.cs_d && c.en_d, `${c.id} has a colour and names`);
});

test('utopenec and hejkal unlock by clearing their dungeon or by coins, like vodyanoy', () => {
  const fresh = newProfile();
  assert.equal(classUnlocked(fresh, 'utopenec'), false);
  assert.equal(classUnlocked(fresh, 'hejkal'), false);
  assert.equal(createChar(fresh, 'Utop', 'utopenec', 2), 'locked');
  assert.equal(createChar(fresh, 'Hejk', 'hejkal', 3), 'locked');
  assert.equal(fresh.chars.length, 0, 'a locked class creates nothing');
  const s9 = newProfile(); s9.progress.single = 8;                   // s1..s8 cleared: s9 still open
  assert.equal(classUnlocked(s9, 'utopenec'), false);
  s9.progress.single = 9;                                            // s9 cleared
  assert.equal(classUnlocked(s9, 'utopenec'), true);
  assert.equal(classUnlocked(s9, 'hejkal'), false);
  const coins = newProfile(); coins.coins = 7000;
  assert.equal(classUnlocked(coins, 'hejkal'), true);
  assert.equal(classUnlocked(coins, 'utopenec'), true);
  assert.equal(createChar(coins, 'Hejk', 'hejkal', 3), null);
  assert.equal(coins.chars[0].cls, 'hejkal');
});

test('utopenec: the minion follows him, strikes the nearest foe in range and wears down under contact', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('utopenec', 5)] });
  const p = sim.players[0], C = p.cl.minion;
  p.weapons = []; p.x = 100; p.y = 100;
  sim.step();
  assert.ok(p.mn && p.mn.hp === C.hp, 'the minion is summoned at full HP');
  const far = foe(sim, 160, 100);                                    // 60 px from the hero: in range (110), not touching the minion
  const hp0 = far.hp;
  for (let i = 0; i < 40; i++) { sim.setInput(1, 0, 0); p.hp = p.maxHp; sim.step(); }
  assert.ok(far.hp < hp0, 'the minion hit the foe');
  assert.ok(p.dmgDone > 0, 'the minion hits are credited to the hero');
  const m = p.mn; m.x = p.x - 18; m.y = p.y + 10;                      // it stands just behind him
  const pos = { x: p.x, y: p.y };
  for (let i = 0; i < 40; i++) { sim.setInput(1, 1, 0); p.hp = p.maxHp; sim.step(); }
  assert.ok(p.x > pos.x + 30 && m.x > pos.x - 18 + 20, 'the minion follows the hero');
  const touch = foe(sim, m.x, m.y);                                  // a foe on the minion
  const hpM = m.hp;
  for (let i = 0; i < 20; i++) { p.hp = p.maxHp; sim.step(); }
  assert.ok(m.hp < hpM && m.hp > hpM - 2 * C.bite, `contact costs ${C.bite} HP per second (lost ${hpM - m.hp})`);
  touch.dead = true;
  // falling: a foe on it at 0.01 HP finishes it; at 0 HP it stops fighting, is missing from the snapshot, and comes back after respawn seconds
  m.hp = 0.01; foe(sim, m.x, m.y); p.hp = p.maxHp; sim.step();
  assert.equal(m.hp, 0); assert.equal(m.rt, C.respawn);
  assert.equal(sim.snapshot(1).mn, undefined, 'a fallen minion is not drawn');
  for (let i = 0; i < 190; i++) { p.hp = p.maxHp; sim.step(); }
  assert.equal(m.hp, 0, 'still down after 9.5 s');
  for (let i = 0; i < 25; i++) { p.hp = p.maxHp; sim.step(); }
  assert.equal(m.hp, C.hp, 'back at full HP after the respawn time');
});

test('utopenec: the snapshot carries the minion only while it stands, with its HP in percent', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('utopenec', 5)] });
  const p = sim.players[0]; p.weapons = [];
  sim.step();
  const s = sim.snapshot(1);
  assert.ok(Array.isArray(s.mn) && s.mn.length === 1, 'one minion in view');
  assert.deepEqual(s.mn[0].slice(0, 1), [1]);
  assert.equal(s.mn[0][3], 100);
  p.mn.hp = 30; assert.equal(sim.snapshot(1).mn[0][3], 50);   // 30 of 60
  p.dead = true; assert.equal(sim.snapshot(1).mn, undefined, 'no minion of a dead hero');
});

test('hejkal: every 6 s the foes near him step toward him (not past him, not bosses, not far ones)', () => {
  const sim = new Sim({ seed: 6, dungeonId: 's1', players: [ch('hejkal', 5)] });
  const p = sim.players[0]; p.weapons = []; p.x = 100; p.y = 100;
  const near = foe(sim, 180, 100);                                   // 80 px: pulled 24 px
  const close = foe(sim, 115, 100);                                  // 15 px: pulled only 5 px, stops 10 px short
  const far = foe(sim, 260, 100);                                    // 160 px: out of the 120 px call
  const boss = foe(sim, 100, 180, { boss: true });                   // a boss stays where it is
  const at = [near.x, close.x, far.x, boss.x];
  for (let i = 0; i < 100; i++) { p.hp = p.maxHp; sim.step(); }
  assert.deepEqual([near.x, close.x, far.x, boss.x], at, 'nothing moves before the first call (6 s)');
  for (let i = 0; i < 25; i++) { p.hp = p.maxHp; sim.step(); }
  assert.ok(Math.abs(near.x - 156) < 0.5, `the near foe is pulled 24 px (at ${near.x})`);
  assert.ok(Math.abs(close.x - 110) < 0.5, `the close foe is pulled 5 px, not past the 10 px rim (at ${close.x})`);
  assert.equal(far.x, 260, 'the far foe is not called');
  assert.equal(boss.y, 180, 'the boss is not pulled');
  for (let i = 0; i < 60; i++) { p.hp = p.maxHp; sim.step(); }
  assert.equal(Math.round(near.x), 156, 'no second call within 6 s of the first');
});

test('the lure ring is announced to the client (a ring event at the hero, every call)', () => {
  const sim = new Sim({ seed: 6, dungeonId: 's1', players: [ch('hejkal', 5)] });
  const p = sim.players[0]; p.weapons = []; p.x = 100; p.y = 100;
  let rings = 0;
  for (let i = 0; i < 260; i++) { p.hp = p.maxHp; sim.step(); rings += sim.ev.filter((e) => e[0] === 'r' && e[3] === CLASS.hejkal.lure.r).length; }
  assert.equal(rings, 2, 'two calls in 13 s');
  assert.ok(DT > 0);
});

// the parity checksum of the two new mechanics: the same scene as the Rust test `the_same_minion_and_lure_checksum_as_the_js_sim`
// (seed 7, s1, a level-1 utopenec holding staff1 who stands still for 600 ticks, snapshots at 100, 200, ..., 500 and 599; the sims share the floats only to about 1e-13, so a run is kept short of the first tick where they drift apart). Folds the hero
// positions, the enemies in view and the minion (present flag, then [owner, x, y, hp %]); the Rust twin is fp_minion.
const foldMinion = (h, s) => {
  const push = (v) => { h = (h * 31 + v) % 1000000007; };
  const num = (v) => Math.round(v * 100);
  const flat = (a) => { for (const x of a) { if (Array.isArray(x)) flat(x); else push(num(x)); } };
  push(num(s.k)); flat(s.p); flat(s.e);
  push(s.mn ? 1 : 0); if (s.mn) flat(s.mn);
  return h;
};
const MINION_CHECKSUM = 253620664;   // the same number as the Rust test the_same_minion_and_lure_checksum_as_the_js_sim
test('the minion scene: the two sims produce the same snapshots (checksum pinned)', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'utopenec'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  const p = sim.players[0];
  let h = 0, minionSeen = 0;
  for (let i = 1; i <= 600; i++) {
    sim.setInput(1, 0, 0); p.hp = p.maxHp; sim.step();
    if (sim.snapshot(1).mn) minionSeen++;
    if (i % 100 === 0 || i === 599) h = foldMinion(h, sim.snapshot(1));
  }
  assert.ok(minionSeen > 300, `the minion stood in view for ${minionSeen} of 600 ticks`);
  assert.equal(h, MINION_CHECKSUM);
});
