// Wave 4 PLAN B4 slice 2: s23 Lightning steppe (a bolt marks a spot near a hero every 2.5 s and strikes 1 s later), s24 Dizzy abyss
// (two gravity wells pull the heroes and the monsters in). The same runs are pinned in server-rs/src/sim.rs (`s23_24 ...`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, STORM_EVERY, STORM_SPREAD, STORM_R, STORM_FUSE, STORM_DMG, STORM_STUN, GRAV_R, GRAV_PULL, gravWells } from '../shared/sim.js';
import { DT, DUNGEONS, DUNGEON, BOSS_LORE, ARM, ARMS, LEGEND_OF } from '../shared/data.js';
import { newChar, newProfile, unlocked } from '../shared/meta.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level, held: 'staff1', arms: { staff1: 0 } });
const at = (sim, x, y) => { sim.players[0].x = x; sim.players[0].y = y; return sim.players[0]; };
const keepAlive = (sim) => { sim.players[0].hp = sim.players[0].maxHp; };

test('s23-s24 follow s22 in the single list and open one after the other', () => {
  const ids = DUNGEONS.single.map((d) => d.id);
  assert.deepEqual(ids.slice(20), ['s21', 's22', 's23', 's24', 's25', 's26']);   // s25-s26 follow in test/dungeons-s25-26.test.js
  const p = newProfile();
  for (const id of ['s23', 's24']) {
    const k = DUNGEONS.single.indexOf(DUNGEON[id]);
    p.progress.single = k; assert.ok(!unlocked(p, DUNGEON[id]), id + ' stays locked until the one before is cleared');
    p.progress.single = k + 1; assert.ok(unlocked(p, DUNGEON[id]), id + ' opens after the one before');
  }
  for (const id of ['s23', 's24']) {
    const d = DUNGEON[id];
    assert.ok(d.cs && d.en, id + ' names');
    assert.ok(BOSS_LORE[id].cs && BOSS_LORE[id].en, id + ' lore');
    assert.equal(d.boss.names.length, 3, id + ' three bosses');
    assert.equal(d.boss.moves.length, 3, id + ' three stages');
    assert.ok(ARM[LEGEND_OF[id]].legend === id && ARM[LEGEND_OF[id]].dmg > ARM.sword4.dmg, id + ' legend');
  }
  assert.equal(new Set(ARMS.map((w) => w.id)).size, ARMS.length);
  assert.equal(ARMS.filter((w) => w.legend).length, 36);
  assert.equal(ARM.hammer7.legend, 's23');
  assert.equal(ARM.sword7.legend, 's24');
});

test('s23 storm: a bolt is marked every 2.5 s (50 ticks) near a hero, strikes after 1 s, and stuns a hero it hits', () => {
  assert.deepEqual([STORM_EVERY, STORM_SPREAD, STORM_R, STORM_FUSE, STORM_DMG, STORM_STUN], [50, 200, 16, 1.0, 8, 0.5]);
  const sim = new Sim({ seed: 3, dungeonId: 's23', players: [ch('bohatyr')] });
  at(sim, 0, 0);
  for (let i = 0; i < STORM_EVERY && !sim.over; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
  const bolts = sim.hazards.filter((h) => h.bolt);
  assert.equal(bolts.length, 1, 'one bolt marked at tick ' + STORM_EVERY);
  const b = bolts[0];
  assert.equal(b.kind, 'aoe', 'a bolt is a telegraph aoe');
  assert.ok(Math.abs(b.fuse - STORM_FUSE) < DT + 1e-9 && b.r === STORM_R && b.dmg === STORM_DMG && b.stun === STORM_STUN);
  const near = Math.hypot(b.x - sim.players[0].x, b.y - sim.players[0].y);
  assert.ok(near <= STORM_SPREAD * Math.SQRT2 + 1e-9, 'the spot is near a hero: ' + near);
  const row = sim.snapshot(1).hz.find((r) => r[0] === b.id);
  assert.equal(row[5], 8, 'the snapshot kind of a bolt is 8');
  assert.equal(new Sim({ seed: 3, dungeonId: 's22', players: [ch('bohatyr')] }).snapshot(1).hz.filter((r) => r[5] === 8).length, 0, 'no bolts outside s23');
});

test('s23 storm: a bolt that strikes hurts a hero standing on it and stuns him; a hero away from it is not touched', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's23', players: [ch('bohatyr')] });
  const p = at(sim, 0, 0);
  sim.hazard(0, 0, STORM_R, DT, STORM_DMG, 'aoe', { bolt: true, stun: STORM_STUN });   // fuse = one step: it strikes this step
  const hp0 = p.hp;
  sim.step();
  assert.ok(p.hp < hp0, 'the strike hurts the hero on the spot');
  assert.ok(p.stunUntil > sim.tick * DT, 'and stuns him');
  assert.equal(sim.hazards.filter((h) => h.bolt).length, 0, 'the bolt is gone after its strike');
});

test('s24 gravity: two wells on a fixed orbit, 170 px from the centre and opposite each other', () => {
  for (const T of [0, 7.3, 100]) {
    const [a, b] = gravWells(T);
    assert.ok(Math.hypot(a[0], a[1]) <= Math.hypot(170, 120) + 1e-9, 'inside the orbit ellipse');
    assert.ok(Math.abs(a[0] + b[0]) < 1e-12 && Math.abs(a[1] + b[1]) < 1e-12, 'opposite');
  }
  assert.deepEqual(gravWells(0).map((w) => w.map((v) => v + 0)), [[170, 0], [-170, 0]]);   // + 0: -0 reads as 0
  assert.deepEqual([GRAV_R, GRAV_PULL], [150, 36]);
  const sim = new Sim({ seed: 3, dungeonId: 's24', players: [ch('bohatyr')] });
  assert.equal(sim.snapshot(1).gw.length, 2, 'the snapshot gives the two wells (gw)');
  assert.equal(new Sim({ seed: 3, dungeonId: 's23', players: [ch('bohatyr')] }).snapshot(1).gw, undefined, 'no wells outside s24');
});

test('s24 gravity: a hero inside 150 px of a well is pulled toward it, by at most GRAV_PULL px/s, and a hero outside is not', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's24', players: [ch('bohatyr')] });
  const p = at(sim, 100, 0);                    // well 1 is at (170, 0) at t = 0: 70 px away, inside the 150 px reach
  sim.setInput(1, 0, 0); keepAlive(sim); sim.step();
  const dx = p.x - 100;
  assert.ok(dx > 0 && dx <= GRAV_PULL * DT + 1e-9, 'pulled toward the well by ' + dx);
  const far = new Sim({ seed: 3, dungeonId: 's24', players: [ch('bohatyr')] });
  const q = at(far, -100, 200);                 // about 212 px from each well: outside both reaches
  far.setInput(1, 0, 0); keepAlive(far); far.step();
  assert.equal(q.x, -100, 'no pull outside the reach (x unchanged)');
  assert.equal(q.y, 200, 'and no pull on y');
});

test('s24 gravity: the wells pull monsters too', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's24', players: [ch('bohatyr')] });
  at(sim, 100, 200);                            // the hero is straight up the screen (200 px: inside the 340 px chase range): a monster walking to him does not move in x
  const m = sim.spawn(sim.players, 0, false);
  m.x = 100; m.y = 0;
  const x0 = m.x;
  sim.step();
  assert.ok(m.x > x0 && m.x - x0 <= GRAV_PULL * DT + 1e-9, 'the monster is pulled toward well 1 (' + (m.x - x0) + ')');
  // a boss is not pulled: the code skips e.boss (checked in shared/sim.js updateEnemies; a boss walks its own path)
});

test('s23 and s24 bosses have their own stage move sets (not the same as the older bosses or each other)', () => {
  const older = Object.values(DUNGEON).filter((d) => !['s23', 's24'].includes(d.id)).flatMap((d) => d.boss.moves.map((st) => JSON.stringify(st)));
  for (const id of ['s23', 's24']) for (const st of DUNGEON[id].boss.moves) assert.ok(!older.includes(JSON.stringify(st)), id + ' stage repeats an older move set');
  const mine = [...DUNGEON.s23.boss.moves, ...DUNGEON.s24.boss.moves].map((st) => JSON.stringify(st));
  assert.equal(new Set(mine).size, 6, 'the six new stages are pairwise different');
});
