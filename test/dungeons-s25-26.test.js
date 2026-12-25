// Content batch s25-s26 (Dec 2026 plan, PLAN B4 slice 3): s25 Geyser vale (vents erupt and throw the heroes out) and s26 Thicket grove
// (thicket zones grow near the heroes, slow them and prick). The same runs are pinned in server-rs/src/sim.rs (`s25_26 ...`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, GEY_EVERY, GEY_R, GEY_FUSE, GEY_DMG, GEY_PUSH, GEY_VENTS, THICKET_EVERY, THICKET_SPREAD, THICKET_R, THICKET_LIFE, THICKET_DMG, THICKET_SLOW, THICKET_MAX } from '../shared/sim.js';
import { DT, DUNGEONS, DUNGEON, BOSS_LORE, ARM, ARMS, LEGEND_OF } from '../shared/data.js';
import { newChar, newProfile, unlocked } from '../shared/meta.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level, held: 'staff1', arms: { staff1: 0 } });
const at = (sim, x, y) => { sim.players[0].x = x; sim.players[0].y = y; return sim.players[0]; };
const keepAlive = (sim) => { sim.players[0].hp = sim.players[0].maxHp; };

test('s25-s26 follow s24 in the single list and open one after the other', () => {
  const ids = DUNGEONS.single.map((d) => d.id);
  assert.deepEqual(ids.slice(23, 26), ['s24', 's25', 's26']);   // s27-s28 follow in test/dungeons-s27-28.test.js
  const p = newProfile();
  for (const id of ['s25', 's26']) {
    const k = DUNGEONS.single.indexOf(DUNGEON[id]);
    p.progress.single = k; assert.ok(!unlocked(p, DUNGEON[id]), id + ' stays locked until the one before is cleared');
    p.progress.single = k + 1; assert.ok(unlocked(p, DUNGEON[id]), id + ' opens after the one before');
  }
  for (const id of ['s25', 's26']) {
    const d = DUNGEON[id];
    assert.ok(d.cs && d.en, id + ' names');
    assert.ok(BOSS_LORE[id].cs && BOSS_LORE[id].en, id + ' lore');
    assert.equal(d.boss.names.length, 3, id + ' three bosses');
    assert.equal(d.boss.moves.length, 3, id + ' three stages');
    assert.ok(ARM[LEGEND_OF[id]].legend === id && ARM[LEGEND_OF[id]].dmg > ARM.sword4.dmg, id + ' legend');
  }
  assert.equal(ARM.glaive7.legend, 's25');
  assert.equal(ARM.bow7.legend, 's26');
  assert.equal(new Set(ARMS.map((w) => w.id)).size, ARMS.length);
});

test('s25 and s26 take their own elite mods; older dungeons keep theirs (checked in test/elite-variants.test.js)', () => {
  assert.equal(DUNGEON.s25.em, 'summon');
  assert.equal(DUNGEON.s26.em, 'shield');
});

test('s25 geyser: a vent is marked every 3 s (60 ticks), 1 s telegraph, 6 damage and a 80 px throw inside 34 px', () => {
  assert.deepEqual([GEY_EVERY, GEY_R, GEY_FUSE, GEY_DMG, GEY_PUSH], [60, 34, 1.0, 6, 80]);
  assert.equal(GEY_VENTS.length, 4);
  const sim = new Sim({ seed: 3, dungeonId: 's25', players: [ch('bohatyr')] });
  at(sim, 0, 0);
  for (let i = 0; i < GEY_EVERY && !sim.over; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
  const marks = sim.hazards.filter((h) => h.push);
  assert.equal(marks.length, 1, 'one vent marked at tick ' + GEY_EVERY);
  const v = marks[0];
  assert.ok(GEY_VENTS.some(([x, y]) => x === v.x && y === v.y), 'the mark sits on a vent');
  assert.ok(Math.abs(v.fuse - GEY_FUSE) < DT + 1e-9 && v.r === GEY_R && v.dmg === GEY_DMG && v.kind === 'aoe');
  assert.equal(sim.snapshot(1).hz.find((r) => r[0] === v.id)[5], 0, 'drawn as a plain telegraph circle (kind 0)');
  assert.equal(new Sim({ seed: 3, dungeonId: 's24', players: [ch('bohatyr')] }).hazards.length, 0);
});

test('s25 geyser: an eruption hurts a hero on the vent and throws him straight out, inside the arena', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's25', players: [ch('bohatyr')] });
  const p = at(sim, 20, 0);
  sim.hazard(0, 0, GEY_R, DT, GEY_DMG, 'aoe', { push: GEY_PUSH });   // fuse = one step: it erupts this step
  const hp0 = p.hp;
  sim.step();
  assert.ok(p.hp < hp0, 'the eruption hurts');
  assert.ok(Math.abs(p.x - (20 + GEY_PUSH)) < 1e-6 && Math.abs(p.y) < 1e-9, 'thrown straight out by 80 px: x ' + p.x);
  const far = new Sim({ seed: 3, dungeonId: 's25', players: [ch('bohatyr')] });
  const q = at(far, 100, 0);
  far.hazard(0, 0, GEY_R, DT, GEY_DMG, 'aoe', { push: GEY_PUSH });
  far.step();
  assert.equal(q.x, 100, 'a hero outside the 34 px reach is not thrown');
  const edge = new Sim({ seed: 3, dungeonId: 's25', players: [ch('bohatyr')] });
  const r = at(edge, 880, 0);
  edge.hazard(860, 0, GEY_R, DT, 0, 'aoe', { push: GEY_PUSH });   // a dud (no damage) at the rim: the throw is held inside the arena (900 px)
  edge.step();
  assert.ok(Math.hypot(r.x, r.y) <= 900 + 1e-9, 'held inside the arena: ' + Math.hypot(r.x, r.y));
});

test('s26 thicket: a zone grows near a hero every 4 s (80 ticks), slows him 50 % and pricks 2 every 0.5 s; at most 3 alive', () => {
  assert.deepEqual([THICKET_EVERY, THICKET_SPREAD, THICKET_R, THICKET_LIFE, THICKET_DMG, THICKET_SLOW, THICKET_MAX], [80, 180, 24, 6, 2, 0.5, 3]);
  const sim = new Sim({ seed: 3, dungeonId: 's26', players: [ch('bohatyr')] });
  at(sim, 0, 0);
  for (let i = 0; i < THICKET_EVERY && !sim.over; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
  const z = sim.hazards.filter((h) => h.thicket);
  assert.equal(z.length, 1, 'one zone at tick ' + THICKET_EVERY);
  assert.equal(z[0].kind, 'zone');
  assert.ok(Math.hypot(z[0].x, z[0].y) <= THICKET_SPREAD * Math.SQRT2 + 1e-9, 'near the hero');
  assert.equal(z[0].slow, THICKET_SLOW);
  assert.equal(sim.snapshot(1).hz.find((r) => r[0] === z[0].id)[5], 2, 'a slowing zone is drawn as kind 2');
  // the cap: three already alive, the fourth does not grow
  const capped = new Sim({ seed: 3, dungeonId: 's26', players: [ch('bohatyr')] });
  for (let k = 0; k < THICKET_MAX; k++) capped.hazard(900, 900, THICKET_R, 0, 0, 'zone', { life: 100, every: 0.5, slow: THICKET_SLOW, thicket: true });
  for (let i = 0; i < THICKET_EVERY && !capped.over; i++) { capped.setInput(1, 0, 0); keepAlive(capped); capped.step(); }
  assert.equal(capped.hazards.filter((h) => h.thicket).length, THICKET_MAX, 'no fourth zone');
});

test('s26 thicket: a hero inside a zone is slowed, outside he is not', () => {
  const a = new Sim({ seed: 3, dungeonId: 's26', players: [ch('bohatyr')] });
  const pa = at(a, 0, 0);
  a.hazard(0, 0, THICKET_R, 0, 0, 'zone', { life: 5, every: 0.5, slow: THICKET_SLOW, thicket: true });
  a.setInput(1, 1, 0); keepAlive(a); a.step();
  const b = new Sim({ seed: 3, dungeonId: 's26', players: [ch('bohatyr')] });
  const pb = at(b, 0, 0);
  b.setInput(1, 1, 0); keepAlive(b); b.step();
  assert.ok(pa.x > 0 && pb.x > 0, 'both walk');
  assert.ok(Math.abs(pa.x - pb.x * THICKET_SLOW) < 1e-6, 'the one in the zone walks half as far: ' + pa.x + ' vs ' + pb.x);
});

test('s25 and s26 scenes (seed 7, hero standing still): pinned, the Rust sim pins the same numbers', () => {
  const sum = (sim, k) => sim.enemies.reduce((a, e) => a + e[k], 0);
  {
    const sim = new Sim({ seed: 7, dungeonId: 's25', players: [ch('bohatyr')] });
    for (let i = 0; i < 190; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
    assert.equal(sim.enemies.length, 9);
    assert.equal(Math.round(sum(sim, 'x') * 10), 835);
    assert.equal(Math.round(sum(sim, 'y') * 10), -5207);
    const h = sim.hazards.filter((r) => r.push);
    assert.deepEqual(h.map((r) => [r.x, r.y]), [[150, 110]], 'the vent (150, 110) is marked (the one picked at tick 180)');
    assert.equal(h[0].push, GEY_PUSH);
  }
  {
    const sim = new Sim({ seed: 7, dungeonId: 's26', players: [ch('bohatyr')] });
    for (let i = 0; i < 300; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
    assert.equal(sim.enemies.length, 12);
    assert.equal(Math.round(sum(sim, 'x') * 10), 3632);
    assert.equal(Math.round(sum(sim, 'y') * 10), -1226);
    const z = sim.hazards.filter((r) => r.thicket);
    assert.equal(z.length, 1);
    assert.equal(Math.round(z[0].x * 100), -17482);
    assert.equal(Math.round(z[0].y * 100), 4280);
  }
});

test('s25 and s26 bosses have their own stage move sets (not the same as the older bosses or each other)', () => {
  const older = Object.values(DUNGEON).filter((d) => !['s25', 's26'].includes(d.id)).flatMap((d) => d.boss.moves.map((st) => JSON.stringify(st)));
  for (const id of ['s25', 's26']) for (const st of DUNGEON[id].boss.moves) assert.ok(!older.includes(JSON.stringify(st)), id + ' stage repeats an older move set');
  const mine = [...DUNGEON.s25.boss.moves, ...DUNGEON.s26.boss.moves].map((st) => JSON.stringify(st));
  assert.equal(new Set(mine).size, 6, 'the six new stages are pairwise different');
});
