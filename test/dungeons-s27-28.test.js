// Content batch s27-s28 (Dec 2026 plan, PLAN B4 slice 4): s27 Kolovratova dráha (a sun-wheel with four arms hurts the heroes they touch)
// and s28 Rozštěpená skála (fissures open near the heroes every 5 s: five telegraph circles in a line, 6 damage and a stun).
// The same runs are pinned in server-rs/src/sim.rs (`s27_28 ...`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, SPOKE_W, SPOKE_LEN, SPOKE_HALF, SPOKE_DMG, QUAKE_EVERY, QUAKE_STEP, QUAKE_R, QUAKE_FUSE, QUAKE_DMG, QUAKE_STUN, QUAKE_MAX } from '../shared/sim.js';
import { DT, DUNGEONS, DUNGEON, BOSS_LORE, ARM, ARMS, LEGEND_OF } from '../shared/data.js';
import { newChar, newProfile, unlocked } from '../shared/meta.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level, held: 'staff1', arms: { staff1: 0 } });
const at = (sim, x, y) => { sim.players[0].x = x; sim.players[0].y = y; return sim.players[0]; };
const keepAlive = (sim) => { sim.players[0].hp = sim.players[0].maxHp; };

test('s27-s28 follow s26 in the single list and open one after the other', () => {
  const ids = DUNGEONS.single.map((d) => d.id);
  assert.deepEqual(ids.slice(25, 28), ['s26', 's27', 's28']);   // s29 follows in test/dungeon-s29.test.js
  const p = newProfile();
  for (const id of ['s27', 's28']) {
    const k = DUNGEONS.single.indexOf(DUNGEON[id]);
    p.progress.single = k; assert.ok(!unlocked(p, DUNGEON[id]), id + ' stays locked until the one before is cleared');
    p.progress.single = k + 1; assert.ok(unlocked(p, DUNGEON[id]), id + ' opens after the one before');
  }
  for (const id of ['s27', 's28']) {
    const d = DUNGEON[id];
    assert.ok(d.cs && d.en, id + ' names');
    assert.ok(BOSS_LORE[id].cs && BOSS_LORE[id].en, id + ' lore');
    assert.equal(d.boss.names.length, 3, id + ' three bosses');
    assert.equal(d.boss.moves.length, 3, id + ' three stages');
    assert.ok(ARM[LEGEND_OF[id]].legend === id && ARM[LEGEND_OF[id]].dmg > ARM.sword4.dmg, id + ' legend');
  }
  assert.equal(ARM.spear7.legend, 's27');
  assert.equal(ARM.scythe7.legend, 's28');
  assert.equal(new Set(ARMS.map((w) => w.id)).size, ARMS.length);
});

test('s27 and s28 take their own elite mods', () => {
  assert.equal(DUNGEON.s27.em, 'pull');
  assert.equal(DUNGEON.s28.em, 'plague');
});

test('s27 spoke: four arms of 240 px turn at 0.4 rad/s; a hero within 10 px of an arm takes 4', () => {
  assert.deepEqual([SPOKE_W, SPOKE_LEN, SPOKE_HALF, SPOKE_DMG], [0.4, 240, 10, 4]);
  const sim = new Sim({ seed: 3, dungeonId: 's27', players: [ch('bohatyr')] });
  const p = at(sim, 120, 0);
  sim.spokeHurt(0, sim.players.filter((q) => !q.dead));   // the arm along +x at angle 0
  assert.ok(p.hp < p.maxHp, 'the arm on the hero hurts');
  const q = at(new Sim({ seed: 3, dungeonId: 's27', players: [ch('bohatyr')] }), 120, 30);
  const s2 = new Sim({ seed: 3, dungeonId: 's27', players: [ch('bohatyr')] });
  const r = at(s2, 120, 30);
  s2.spokeHurt(0, [r]);
  assert.equal(r.hp, r.maxHp, 'a hero 30 px off every arm is not hurt');
  assert.equal(q.hp, q.maxHp);
  // a quarter turn later (angle pi/2) the arm points along +y: the hero at (0, 120) is hit, the one at (120, 0) is not
  const s3 = new Sim({ seed: 3, dungeonId: 's27', players: [ch('bohatyr')] });
  const up = at(s3, 0, 120);
  s3.spokeHurt(Math.PI / 2 / SPOKE_W, [up]);
  assert.ok(up.hp < up.maxHp, 'the arm turned a quarter and now touches the hero above the centre');
  const beyond = new Sim({ seed: 3, dungeonId: 's27', players: [ch('bohatyr')] });
  const far = at(beyond, 0, 260);
  beyond.spokeHurt(Math.PI / 2 / SPOKE_W, [far]);
  assert.equal(far.hp, far.maxHp, 'past the 240 px end of the arm');
});

test('s27 snapshot: the arms angle is sent as thousandths of a radian (sp), no other dungeon has it', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's27', players: [ch('bohatyr')] });
  for (let i = 0; i < 40 && !sim.over; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
  assert.equal(sim.snapshot(1).sp, Math.round(SPOKE_W * (40 * DT) * 1000));
  assert.equal(new Sim({ seed: 3, dungeonId: 's28', players: [ch('bohatyr')] }).snapshot(1).sp, undefined);
});

test('s28 quake: a fissure of five telegraph circles opens every 5 s (100 ticks), on one line 37.5 px apart', () => {
  assert.deepEqual([QUAKE_EVERY, QUAKE_STEP, QUAKE_R, QUAKE_FUSE, QUAKE_DMG, QUAKE_STUN, QUAKE_MAX], [100, 37.5, 16, 1.2, 6, 0.5, 2]);
  const sim = new Sim({ seed: 3, dungeonId: 's28', players: [ch('bohatyr')] });
  at(sim, 0, 0);
  for (let i = 0; i < QUAKE_EVERY && !sim.over; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
  const f = sim.hazards.filter((h) => h.quake);
  assert.equal(f.length, 5, 'five circles at tick ' + QUAKE_EVERY);
  assert.ok(f.every((h) => h.kind === 'aoe' && h.r === QUAKE_R && h.dmg === QUAKE_DMG && h.stun === QUAKE_STUN));
  for (let i = 1; i < 5; i++) assert.ok(Math.abs(Math.hypot(f[i].x - f[i - 1].x, f[i].y - f[i - 1].y) - QUAKE_STEP) < 1e-9, 'spaced 37.5 px');
  const cross = (a, b) => (b.x - a.x) * (f[4].y - a.y) - (b.y - a.y) * (f[4].x - a.x);
  assert.ok(f.every((h) => Math.abs(cross(f[0], h)) < 1e-6), 'on one line');
  // the cap: two fissures alive, the third does not open
  const capped = new Sim({ seed: 3, dungeonId: 's28', players: [ch('bohatyr')] });
  for (let k = 0; k < QUAKE_MAX * 5; k++) capped.hazard(900, 900, QUAKE_R, 100, 0, 'aoe', { quake: true });
  for (let i = 0; i < QUAKE_EVERY && !capped.over; i++) { capped.setInput(1, 0, 0); keepAlive(capped); capped.step(); }
  assert.equal(capped.hazards.filter((h) => h.quake).length, QUAKE_MAX * 5, 'no third fissure');
});

test('s28 quake: a hero standing on a circle is hurt and stunned, a hero between two circles is not', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's28', players: [ch('bohatyr')] });
  const p = at(sim, 0, 0);
  sim.hazard(0, 0, QUAKE_R, DT, QUAKE_DMG, 'aoe', { stun: QUAKE_STUN, quake: true });   // erupts this step
  sim.step();
  assert.ok(p.hp < p.maxHp, 'hurt');
  assert.ok(p.stunUntil > 0, 'stunned');
  const gap = new Sim({ seed: 3, dungeonId: 's28', players: [ch('bohatyr')] });
  const g = at(gap, 0, 0);
  gap.hazard(-QUAKE_STEP / 2, 0, QUAKE_R, DT, QUAKE_DMG, 'aoe', { stun: QUAKE_STUN, quake: true });
  gap.hazard(QUAKE_STEP / 2, 0, QUAKE_R, DT, QUAKE_DMG, 'aoe', { stun: QUAKE_STUN, quake: true });
  gap.step();
  assert.equal(g.hp, g.maxHp, 'the hero between two circles is safe (18.75 px from each, r 16)');
});

test('s27 and s28 scenes (seed 7, hero standing still): pinned, the Rust sim pins the same numbers', () => {
  const sum = (sim, k) => sim.enemies.reduce((a, e) => a + e[k], 0);
  {
    const sim = new Sim({ seed: 7, dungeonId: 's27', players: [ch('bohatyr')] });
    for (let i = 0; i < 300; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
    assert.equal(sim.enemies.length, 13);
    assert.equal(Math.round(sum(sim, 'x') * 10), 776);
    assert.equal(Math.round(sum(sim, 'y') * 10), -1171);
    assert.equal(sim.snapshot(1).sp, 6000);
  }
  {
    const sim = new Sim({ seed: 7, dungeonId: 's28', players: [ch('bohatyr')] });
    for (let i = 0; i < 205; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
    assert.equal(sim.enemies.length, 10);
    assert.equal(Math.round(sum(sim, 'x') * 10), 2549);
    assert.equal(Math.round(sum(sim, 'y') * 10), 4042);
    const f = sim.hazards.filter((r) => r.quake);
    assert.equal(f.length, 5);
    assert.equal(Math.round(f[0].x * 100), 1890);
    assert.equal(Math.round(f[0].y * 100), 15123);
  }
});

test('s27 and s28 bosses have their own stage move sets (not the same as the older bosses or each other)', () => {
  const older = Object.values(DUNGEON).filter((d) => !['s27', 's28'].includes(d.id)).flatMap((d) => d.boss.moves.map((st) => JSON.stringify(st)));
  for (const id of ['s27', 's28']) for (const st of DUNGEON[id].boss.moves) assert.ok(!older.includes(JSON.stringify(st)), id + ' stage repeats an older move set');
  const mine = [...DUNGEON.s27.boss.moves, ...DUNGEON.s28.boss.moves].map((st) => JSON.stringify(st));
  assert.equal(new Set(mine).size, 6, 'the six new stages are pairwise different');
});
