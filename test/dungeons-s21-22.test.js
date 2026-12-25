// Wave 4 PLAN B4 slice 1: s21 Echo cave (every monster comes back 3 s later at half hp), s22 Rising flood (the water line falls and pushes and slows the heroes outside it).
// The same runs are pinned in server-rs/src/sim.rs (`s21_22 ...`), so a change here has to change there too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, ECHO_TICKS, ECHO_HP, FLOOD_R0, FLOOD_RATE, FLOOD_MIN, FLOOD_PUSH, FLOOD_SLOW, floodR } from '../shared/sim.js';
import { DT, DUNGEONS, DUNGEON, BOSS_LORE, ARCH, ARM, ARMS, LEGEND_OF } from '../shared/data.js';
import { newChar, newProfile, unlocked } from '../shared/meta.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level, held: 'staff1', arms: { staff1: 0 } });
const at = (sim, x, y) => { sim.players[0].x = x; sim.players[0].y = y; return sim.players[0]; };
const keepAlive = (sim) => { sim.players[0].hp = sim.players[0].maxHp; };

test('s21-s22 follow s20 in the single list: each one opens after the one before it', () => {
  const ids = DUNGEONS.single.map((d) => d.id);
  assert.deepEqual(ids.slice(12, 22), ['s13', 's14', 's15', 's16', 's17', 's18', 's19', 's20', 's21', 's22']);   // s23-s24 follow in test/dungeons-s23-24.test.js
  const p = newProfile();
  for (const id of ['s21', 's22']) {
    const k = DUNGEONS.single.indexOf(DUNGEON[id]);
    p.progress.single = k; assert.ok(!unlocked(p, DUNGEON[id]), id + ' stays locked until the one before is cleared');
    p.progress.single = k + 1; assert.ok(unlocked(p, DUNGEON[id]), id + ' opens after the one before');
  }
  for (const id of ['s21', 's22']) {
    const d = DUNGEON[id];
    assert.ok(d.cs && d.en, id + ' names');
    assert.ok(BOSS_LORE[id].cs && BOSS_LORE[id].en, id + ' lore');
    assert.equal(d.boss.names.length, 3, id + ' three bosses');
    assert.equal(d.boss.moves.length, 3, id + ' three stages');
    assert.ok(ARM[LEGEND_OF[id]].legend === id && ARM[LEGEND_OF[id]].dmg > ARM.sword4.dmg, id + ' legend');
  }
  assert.equal(new Set(ARMS.map((w) => w.id)).size, ARMS.length);
  assert.equal(ARMS.filter((w) => w.legend).length, 38);
});

// ---- s21 echo ----
test('s21 echo: a monster spawned comes back ECHO_TICKS later on its spawn spot, at half hp, with no xp; the copy does not echo again', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's21', players: [ch('bohatyr')] });
  at(sim, 0, 0);
  const orig = sim.spawn(sim.players, 0, false); orig.x = 120; orig.y = -40;
  assert.equal(sim.echoQ.length, 1, 'one echo waits');
  assert.equal(sim.echoQ[0].at, ECHO_TICKS);
  for (let i = 0; i < ECHO_TICKS && !sim.over; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
  const echoes = sim.enemies.filter((e) => e.echo);
  assert.equal(echoes.length, 1, 'the echo is out');
  assert.ok(sim.echoQ.every((q) => q.at > ECHO_TICKS), 'nothing due is left waiting: a copy does not queue its own echo');
  const e = echoes[0];
  assert.equal(e.kid, orig.kid, 'the same monster');
  assert.equal(e.xp, 0, 'no xp');
  assert.equal(e.hp, e.maxHp, 'full, at its own half hp');
  const tsHp = 1 + (ECHO_TICKS * DT) * DUNGEON.s21.pace / 60 * 0.6;   // the clock when the copy comes out
  const want = ARCH[orig.kid].hp * sim.eMul * DUNGEON.s21.diff * tsHp * ECHO_HP;
  assert.ok(Math.abs(e.maxHp - want) < 1e-6, 'echo hp ' + e.maxHp + ' want ' + want);
  assert.ok(Math.abs(ECHO_HP - 0.5) < 1e-12 && Math.abs(ECHO_TICKS * DT - 3) < 1e-12, 'half hp after 3 s');
  const s = sim.snapshot(1);
  const row = s.e.find((r) => r[0] === e.id);
  assert.ok(row && (row[5] & 2048) === 2048, 'the snapshot flags the echo (2048)');
});

test('s21 echo: only the ordinary spawns echo; the same spawn in another dungeon does not', () => {
  const plain = new Sim({ seed: 3, dungeonId: 's20', players: [ch('bohatyr')] });
  plain.spawn(plain.players, 0, false);
  assert.equal(plain.echoQ.length, 0, 'no echo outside s21');
  const sim = new Sim({ seed: 3, dungeonId: 's21', players: [ch('bohatyr')] });
  sim.spawn(sim.players, 5, true);   // the elite
  sim.spawn(sim.players, 6, true);   // a stage boss
  assert.equal(sim.echoQ.length, 0, 'an elite and a boss do not echo');
  assert.equal(new Sim({ seed: 3, dungeonId: 's21', players: [ch('bohatyr')] }).snapshot(1).fg, undefined, 'no murk in s21');
});

// ---- s22 flood ----
test('s22 flood: the water line starts at 900 px, falls 2.5 px/s and stops at 300 px', () => {
  assert.equal(floodR(0), FLOOD_R0);
  assert.equal(floodR(240), 300);
  assert.equal(floodR(1000), FLOOD_MIN);
  assert.ok(Math.abs(floodR(40) - (900 - FLOOD_RATE * 40)) < 1e-12);
  const sim = new Sim({ seed: 3, dungeonId: 's22', players: [ch('bohatyr')] });
  assert.equal(sim.snapshot(1).tr, 900, 'the snapshot carries the line (drawn like the m5 shore)');
  assert.equal(new Sim({ seed: 3, dungeonId: 's21', players: [ch('bohatyr')] }).snapshot(1).tr, undefined, 'no line outside s22');
});

test('s22 flood: a monster is spawned inside the water line (20 px in), so nothing starts in the water', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's22', players: [ch('bohatyr')] });
  at(sim, 0, 0);
  for (let i = 0; i < 30; i++) { const m = sim.spawn(sim.players, 0, false); assert.ok(Math.hypot(m.x, m.y) <= FLOOD_R0 - 20 + 1e-9, 'spawn ' + Math.hypot(m.x, m.y)); }
});

test('s22 flood: a hero outside the line is slowed by FLOOD_SLOW and pushed in at FLOOD_PUSH px/s', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's22', players: [ch('bohatyr')] });
  const p = at(sim, 905, 0);
  sim.setInput(1, 1, 0); keepAlive(sim); sim.step();
  const R = floodR(DT), sp = p.spd * FLOOD_SLOW * sim.terr.walk(905, 0, 1, 0);   // the slope under him counts too
  const x1 = 905 + sp * DT;                                // walk, slowed (the hero is outside the line at 905 > 900)
  const k = Math.min(x1 - R, FLOOD_PUSH * DT) / x1;        // then pushed in, at most FLOOD_PUSH px/s
  assert.ok(Math.abs(p.x - x1 * (1 - k)) < 1e-9, 'x ' + p.x + ' want ' + x1 * (1 - k));
  assert.ok(p.x < 905, 'the push beats the walk: the hero ends further in');
  const unslowed = 905 + p.spd * DT;
  assert.ok(p.x < unslowed, 'and the slow applies (the walk alone would be further out)');
});

test('s22 flood: a hero who stands in the water is brought back to the line and stays inside it', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's22', players: [ch('bohatyr')] });
  const p = at(sim, 950, 0);
  for (let i = 0; i < 80 && !sim.over; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }
  const d = Math.hypot(p.x, p.y);
  assert.ok(d <= floodR(sim.tick * DT) + 1e-9, 'inside the line: ' + d);
  assert.ok(d > floodR(sim.tick * DT) - 5, 'and held at it, not far inside: ' + d);
  assert.equal(p.dead, false, 'the water does no damage');
});

test('s22 flood: the line keeps falling, so the same spot is in the water later and not at the start', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's22', players: [ch('bohatyr')] });
  const p = at(sim, 880, 0);
  sim.setInput(1, 0, 0); keepAlive(sim); sim.step();
  assert.ok(Math.hypot(p.x, p.y) <= 880 + 1e-9, 'inside at the start: no push');
  for (let i = 0; i < 20 * 20 && !sim.over; i++) { sim.setInput(1, 0, 0); keepAlive(sim); sim.step(); }   // 20 s: the line is at 850
  assert.ok(Math.hypot(p.x, p.y) <= floodR(sim.tick * DT) + 1e-9, 'pushed in once the line has moved past it');
});

test('s22 flood: the constants are the ones the Rust sim pins', () => {
  assert.deepEqual([FLOOD_R0, FLOOD_RATE, FLOOD_MIN, FLOOD_PUSH, FLOOD_SLOW], [900, 2.5, 300, 60, 0.5]);
});

test('s21 and s22 bosses have their own stage move sets (not the same as the older bosses)', () => {
  const keys = (d) => d.boss.moves.flat().map(([id, ov]) => JSON.stringify([id, ov]));
  const older = Object.values(DUNGEON).filter((d) => !['s21', 's22'].includes(d.id)).flatMap((d) => d.boss.moves.map((st) => JSON.stringify(st)));
  for (const id of ['s21', 's22']) for (const st of DUNGEON[id].boss.moves) assert.ok(!older.includes(JSON.stringify(st)), id + ' stage repeats an older move set');
  assert.equal(keys(DUNGEON.s21).length, 7, 's21 has seven moves over its three stages');
  assert.equal(keys(DUNGEON.s22).length, 7, 's22 has seven moves over its three stages');
});
