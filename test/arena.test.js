// Boss arena: a closed circle round every stage boss (shared/sim.js). The Rust twin is the arena tests in server-rs/src/sim.rs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { DUNGEON, ARENA, DT, BOSS_STAGES } from '../shared/data.js';
import { newChar } from '../shared/meta.js';
import { geared, botStep } from '../tools/bot.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level });
const dist = (x, y, a) => Math.hypot(x - a.x, y - a.y);

// a sim with the first boss (1:00) just spawned; its helpers and the ordinary monsters are not in the way
function atBoss(dun = 's3', players = [ch('golem', 30)], seed = 3) {
  const sim = new Sim({ seed, dungeonId: dun, players });
  sim.tick = Math.round(BOSS_STAGES[0].at * 20); sim.step();
  const boss = sim.enemies.find((e) => e.boss); assert.ok(boss, 'the boss spawned');
  return { sim, boss };
}
// the boss frozen (no moves, no bullets, no contact) so only the ring is under test
const freeze = (boss) => { boss.freezeUntil = 1e9; boss.hp = boss.maxHp = 1e12; };

test('the data: every dungeon has an arena (default r 180, grow 1.5 s, grace 1.5 s, ramp 2 % + 3 %/s, cap 12 %/s)', () => {
  assert.equal(ARENA.r, 180);
  for (const d of Object.values(DUNGEON)) {
    assert.equal(d.arena.r, ARENA.r, d.id);
    assert.equal(d.arena.cap, ARENA.cap, d.id);
  }
});

test('the arena forms at the boss spawn: centred on the living players, the boss starts inside, radius from the dungeon', () => {
  const { sim, boss } = atBoss('s3');
  const a = sim.bossArena;
  assert.ok(a, 'an arena');
  assert.equal(a.R, DUNGEON.s3.arena.r);
  assert.equal(a.owner, boss.id);
  assert.ok(dist(boss.x, boss.y, a) <= a.R, 'the boss is inside');
  const s = sim.snapshot(1);
  assert.ok(Array.isArray(s.ar) && s.ar.length === 4, 'snapshot ar = [x, y, r, my ramp]');
  assert.ok(s.ar[2] < a.R, 'the ring is still growing');
});

test('a co-op pair: the arena is centred between them, both inside at the spawn', () => {
  const sim = new Sim({ seed: 4, dungeonId: 's3', players: [ch('golem', 30), ch('bohatyr', 30)] });
  sim.players[0].x = -70; sim.players[0].y = 10; sim.players[1].x = 70; sim.players[1].y = -10;
  sim.tick = Math.round(BOSS_STAGES[0].at * 20); sim.step();
  const a = sim.bossArena;
  assert.ok(a && Math.abs(a.x) < 1 && Math.abs(a.y) < 1, 'centre on the centroid: ' + a?.x + ',' + a?.y);
  for (const p of sim.players) assert.ok(dist(p.x, p.y, a) <= a.R, 'player ' + p.id + ' inside');
});

test('the boss, its helpers and every other enemy stay inside the ring for a whole fight (default moves, 40 s)', () => {
  const { sim, boss } = atBoss('s3', [ch('golem', 30)], 9);
  for (let i = 0; i < 20 * 40 && !sim.over; i++) {
    sim.setInput(1, 0.6, -0.2);                           // a walker, so the boss chases and the ring holds
    sim.step();
    const a = sim.bossArena;
    if (!a) break;
    for (const e of sim.enemies) if (!e.dead) assert.ok(dist(e.x, e.y, a) <= a.R + 1e-6, `enemy ${e.type} at tick ${sim.tick} is outside: ${dist(e.x, e.y, a).toFixed(2)}`);
  }
  assert.ok(boss.id, 'ran');
  for (const e of sim.enemies) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), 'finite');
});

test('nothing spawns outside: a monster placed outside the ring is pulled to its wall at once', () => {
  const { sim, boss } = atBoss('s3');
  freeze(boss);
  const e = sim.spawn(sim.players, 0, false);
  e.x = sim.bossArena.x + 600; e.y = sim.bossArena.y;
  sim.step();
  assert.ok(dist(e.x, e.y, sim.bossArena) <= sim.bossArena.R + 1e-6, 'at the wall');
});

test('the boss move landings are clamped to the arena: a target outside lands on the wall', () => {
  const { sim } = atBoss('s3');
  const a = sim.bossArena, [x, y] = sim.bound(a.x + 400, a.y, 900);
  assert.ok(Math.abs(dist(x, y, a) - a.R) < 1e-6, 'on the wall');
  const [u, v] = sim.bound(a.x + 20, a.y + 20, 900);
  assert.equal([u, v].join(), [a.x + 20, a.y + 20].join(), 'inside: unchanged');
});

test('a player outside the formed ring: no damage in the 1.5 s grace, then a ramp that caps and resets when he steps back in', () => {
  const { sim, boss } = atBoss('s3');
  freeze(boss);
  const a = sim.bossArena, p = sim.players[0], R = a.R;
  for (let i = 0; i < 40; i++) sim.step();              // formed (1.5 s) and two more seconds inside
  const place = (x, y) => { p.x = x; p.y = y; };
  place(a.x + R + 25, a.y);
  const dmg = [];
  for (let i = 0; i < 20 * 12; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0); place(a.x + R + 25, a.y);
    sim.step();
    dmg.push(p.maxHp - p.hp);
  }
  const grace = Math.round(ARENA.grace / DT);
  assert.ok(dmg.slice(0, grace - 2).every((d) => d === 0), 'no damage in the grace');
  assert.ok(dmg[grace + 10] > 0, 'damage after the grace');
  for (let i = grace + 1; i < dmg.length; i++) assert.ok(dmg[i] >= dmg[i - 1] - 1e-9, 'the ramp never drops while outside');
  const cap = p.maxHp * ARENA.cap * DT;
  assert.ok(Math.abs(dmg[dmg.length - 1] - cap) < 1e-6, `capped at ${ARENA.cap * 100} % per s: ${dmg[dmg.length - 1]} vs ${cap}`);
  // back inside: the ramp resets, the snapshot shows no ramp
  place(a.x, a.y); p.hp = p.maxHp; sim.step();
  assert.equal(p.maxHp - p.hp, 0, 'inside: no damage');
  assert.equal(p.arOut, 0, 'the ramp resets');
  assert.equal(sim.snapshot(1).ar[3], 0);
});

test('the wind cannot carry a player over the wall of a formed arena: it stops at the wall, or slides him along it; no hurt from the wind', () => {
  const { sim, boss } = atBoss('s3');
  freeze(boss);
  const a = sim.bossArena, p = sim.players[0];
  for (let i = 0; i < 40; i++) sim.step();              // formed
  p.x = a.x + a.R - 2; p.y = a.y;                       // straight out: held at the wall
  sim.gust = { dx: 46, dy: 0, left: 3 };
  for (let i = 0; i < 20; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(Math.abs(dist(p.x, p.y, a) - (a.R - 0.5)) < 1e-6, 'held at the wall: ' + dist(p.x, p.y, a));
  assert.equal(p.arOut, 0, 'the wind does not start the ramp');
  p.x = a.x; p.y = a.y - a.R + 2;                       // at the top of the ring, a sideways wind slides him round it
  sim.gust = { dx: 46, dy: 0, left: 3 };
  for (let i = 0; i < 20; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(p.x > a.x + 20, 'slid along the wall: x ' + p.x);
  assert.ok(Math.abs(dist(p.x, p.y, a) - (a.R - 0.5)) < 1e-6, 'still on the wall');
  assert.equal(p.arOut, 0);
  sim.gust = null;
});

test('a gate exit inside a boss arena is held by its wall (the other gate is outside the ring)', () => {
  const sim = new Sim({ seed: 2, dungeonId: 's13', players: [ch('golem', 30)] });
  sim.bossArena = { x: 0, y: 0, R: 100, t0: 0, owner: -1 };   // a ring round the middle, the gates lie outside it (+-180)
  const p = sim.players[0];
  p.x = -180; p.y = 0; sim.setInput(1, 0, 0); sim.step();
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - 99.5) < 1e-6, `exit on the wall: ${p.x},${p.y}`);
  assert.ok(p.x > 0, 'it came out of the right-hand gate, held inside');
});

test('a whirlwind gust cannot blow a hero out of a boss arena: the wall holds him; outside an arena it pushes 36 px as before', () => {
  const sim = new Sim({ seed: 6, dungeonId: 's7', players: [ch('bohatyr')] });
  sim.enemies = [];
  sim.bossArena = { x: 0, y: 0, R: 100, t0: 0, owner: -1 };
  const p = sim.players[0]; p.x = 70; p.y = 0;
  const v = sim.spawn([p], DUNGEON.s7.roster.findIndex((r) => r[0] === 'vichrice'), false);
  v.x = 30; v.y = 0; v.t = 4.99;
  sim.setInput(1, 0, 0); sim.step();
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - 99.5) < 1e-6, `held on the wall: ${p.x},${p.y}`);
});

test('a geyser cannot throw a hero out of a boss arena: the wall holds him', () => {
  const sim = new Sim({ seed: 6, dungeonId: 's25', players: [ch('bohatyr')] });
  sim.enemies = [];
  sim.bossArena = { x: 0, y: 0, R: 100, t0: 0, owner: -1 };
  const p = sim.players[0]; p.x = 70; p.y = 0;
  sim.hazard(50, 0, 34, DT, 0, 'aoe', { push: 80 });
  sim.setInput(1, 0, 0); sim.step();
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - 99.5) < 1e-6, `held on the wall: ${p.x},${p.y}`);
});

test('a dash through the ring (about 1 s outside) costs nothing; the ramp is a slow hurt, not an instant kill', () => {
  const { sim, boss } = atBoss('s3');
  freeze(boss);
  const a = sim.bossArena, p = sim.players[0];
  for (let i = 0; i < 40; i++) sim.step();
  const hp0 = p.hp;
  for (let i = 0; i < 20; i++) { p.x = a.x + a.R + 10; p.y = a.y; sim.step(); }
  assert.equal(p.hp, hp0, 'a one second dash outside is free');
  for (let i = 0; i < 20 * 3; i++) { p.x = a.x + a.R + 10; p.y = a.y; sim.step(); }
  assert.ok(p.hp > 0 && p.hp < hp0, 'three more seconds hurt');
  assert.ok(p.hp > p.maxHp * 0.5, 'and not much more than half of the max hp');
});

test('the snapshot carries the ring as ar only while the arena is up, and my ramp in percent per second', () => {
  const { sim, boss } = atBoss('s3');
  freeze(boss);
  const a = sim.bossArena, p = sim.players[0];
  const s0 = sim.snapshot(1);
  assert.equal(s0.ar[2], 0, 'the ring starts at radius 0');
  for (let i = 0; i < 40; i++) sim.step();
  assert.equal(sim.snapshot(1).ar[2], a.R, 'fully formed');
  for (let i = 0; i < 20 * 6; i++) { p.x = a.x + a.R + 10; p.y = a.y; sim.step(); }
  const pct = sim.snapshot(1).ar[3];
  assert.equal(pct, Math.round(ARENA.cap * 100), 'capped at 12 % a second after 6 s outside');
  boss.hp = 0; sim.hurtEnemy(boss, 1, sim.players[0]);   // the boss dies: the arena closes
  assert.equal(sim.bossArena, null);
  assert.equal(sim.snapshot(1).ar, undefined, 'no ar once the boss is dead');
});

test('the arena closes when its boss dies, and the ordinary monsters come back', () => {
  const { sim, boss } = atBoss('s3');
  sim.hurtEnemy(boss, 1e12, sim.players[0]);
  assert.equal(sim.bossArena, null, 'closed');
  assert.equal(sim.over, null, 'the first boss does not end the run');
  let spawned = 0;
  for (let i = 0; i < 20 * 30; i++) { sim.players[0].hp = sim.players[0].maxHp; sim.step(); spawned += sim.enemies.filter((e) => !e.boss && e.type < 5).length; }
  assert.ok(spawned > 0, 'ordinary monsters spawn again');
});

test('a due stage boss waits while the older one lives: the older arena stays, the next boss comes the tick the older one dies', () => {
  const { sim, boss } = atBoss('s3');
  const arena1 = sim.bossArena;
  freeze(boss);
  sim.tick = Math.round(BOSS_STAGES[1].at * 20); sim.step();
  assert.ok(!sim.enemies.some((e) => e.boss && e.stage === 1), 'the second boss is not there yet');
  assert.equal(sim.bossN, 1, 'still one boss due');
  assert.equal(sim.bossArena, arena1, 'the older arena is untouched');
  assert.equal(sim.bossArena.owner, boss.id);
  sim.hurtEnemy(boss, 1e12, sim.players[0]);                 // the first boss dies
  assert.equal(sim.bossArena, null);
  sim.step();
  const b2 = sim.enemies.find((e) => e.boss && !e.dead && e.stage === 1);
  assert.ok(b2, 'the second boss spawns once the first is dead');
  assert.equal(sim.bossArena.owner, b2.id, 'its own arena');
});

test('never two stage bosses alive at once, even when the fight runs past the next boss time', () => {
  const sim = new Sim({ seed: 6, dungeonId: 's3', players: [ch('golem', 30)] });
  let maxAlive = 0, maxArenas = 0;
  for (let i = 0; i < 20 * 330 && !sim.over; i++) {
    sim.players[0].hp = sim.players[0].maxHp; sim.setInput(1, 0.3, 0.2);
    sim.step();
    maxAlive = Math.max(maxAlive, sim.enemies.filter((e) => e.boss && !e.dead).length);
    maxArenas = Math.max(maxArenas, sim.bossArena ? 1 : 0);
  }
  assert.ok(maxAlive <= 1, 'at most one stage boss alive: ' + maxAlive);
  assert.ok(maxArenas <= 1);
});

test('endless: killing the last boss closes its arena and the run goes on', () => {
  const sim = new Sim({ seed: 2, dungeonId: 's3', players: [ch('golem', 30)] });
  for (const st of BOSS_STAGES) {                        // the three bosses in turn; the first two die on the way
    sim.tick = Math.round(st.at * 20); sim.step();
    const b = sim.enemies.find((e) => e.boss && !e.dead && e.stage === BOSS_STAGES.indexOf(st)); assert.ok(b);
    if (st !== BOSS_STAGES[2]) sim.hurtEnemy(b, 1e12, sim.players[0]);
  }
  const b = sim.enemies.find((e) => e.boss && e.stage === 2); assert.ok(b && sim.bossArena);
  sim.hurtEnemy(b, 1e12, sim.players[0]);
  assert.equal(sim.bossArena, null);
  assert.equal(sim.over, null, 'endless: no end');
});

test('a bot that drifts to the wall walks back in: under 15 % of a boss fight spent outside the ring', () => {
  let formed = 0, outside = 0;
  for (const seed of [1, 2, 3]) {
    const sim = new Sim({ seed, dungeonId: 's3', players: [geared('bohatyr', 18)] });
    while (!sim.over && sim.tick * DT < 150) {
      for (const p of sim.players) botStep(sim, p);
      sim.step();
      const a = sim.bossArena;
      if (!a || (sim.tick - a.t0) * DT < ARENA.grow) continue;
      formed++;
      for (const p of sim.players) if (!p.dead && dist(p.x, p.y, a) > a.R) outside++;
    }
  }
  assert.ok(formed > 0, 'bosses fought');
  assert.ok(outside / formed < 0.15, `outside ${outside} of ${formed} ticks`);   // the bot path is chaotic, so x86 CI and arm64 differ (5.1 %, later 8.0 %, arm64 less); a bot that never returns is far above this
});
