// Wave 4 step 1: s14 Bog (mud), s15 Bell tower (bell ring), s16 Glass mountain (shards, mirror bolts).
// The same runs are pinned in server-rs/src/sim.rs (`s14-16 ...`), so a change here has to change there too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { DUNGEON, DUNGEONS, BOSS_MOVES, LEGEND_OF, ARM, ARMS } from '../shared/data.js';
import { newChar, newProfile, unlocked } from '../shared/meta.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level, held: 'staff1', arms: { staff1: 0 } });
const idle = (sim, n) => { for (let i = 0; i < n && !sim.over; i++) { sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step(); } };

test('s14-s16 follow s13 in the single list: each one opens after the one before it', () => {
  const ids = DUNGEONS.single.map((d) => d.id);
  assert.deepEqual(ids.slice(12, 16), ['s13', 's14', 's15', 's16']);   // s17-s20 follow in test/dungeons-s17-20.test.js
  const p = newProfile();
  p.progress.single = 13; assert.ok(unlocked(p, DUNGEON.s13)); assert.ok(!unlocked(p, DUNGEON.s14));
  p.progress.single = 14; assert.ok(unlocked(p, DUNGEON.s14)); assert.ok(!unlocked(p, DUNGEON.s15));
  p.progress.single = 16; assert.ok(unlocked(p, DUNGEON.s16));
  for (const id of ['s14', 's15', 's16']) {
    assert.ok(DUNGEON[id].cs && DUNGEON[id].en && DUNGEON[id].boss.names.length === 3, id);
    assert.ok(BOSS_MOVES.sink && BOSS_MOVES.toll && BOSS_MOVES.mirror);
    assert.ok(ARM[LEGEND_OF[id]].legend === id && ARM[LEGEND_OF[id]].dmg > ARM.sword4.dmg, id + ' legend');
  }
  assert.equal(new Set(ARMS.map((w) => w.id)).size, ARMS.length);
});

test('s14 mud: a patch every 5 s, at most three; it slows a player and a monster inside, never hurts', () => {
  const free = new Sim({ seed: 3, dungeonId: 's14', players: [ch('bohatyr')] });
  const mud = new Sim({ seed: 3, dungeonId: 's14', players: [ch('bohatyr')] });
  for (const s of [free, mud]) { s.players[0].x = 0; s.players[0].y = 0; }
  mud.hazard(0, 0, 26, 0, 0, 'zone', { life: 5, every: 0.5, slow: 0.5, mud: true });
  const e = mud.spawn(mud.players, 0, false); e.x = 4; e.y = 0; e.spd = 0;
  free.setInput(1, 1, 0); mud.setInput(1, 1, 0); free.step(); mud.step();
  const ratio = (mud.players[0].x) / (free.players[0].x);
  assert.ok(Math.abs(ratio - 0.5) < 0.05, 'the mud halves the step: ' + ratio);
  assert.ok(e.slowF > 0 && e.slowUntil > mud.tick * 0.05, 'a monster in the mud is slowed');
  assert.ok(!e.boss);

  const run = new Sim({ seed: 3, dungeonId: 's14', players: [ch('bohatyr')] });
  let most = 0, hurt = false;
  for (let i = 0; i < 700 && !run.over; i++) {
    run.setInput(1, 0, 0); run.step();
    most = Math.max(most, run.hazards.filter((h) => h.mud).length);
    if (run.tick === 100) assert.ok(run.hazards.some((h) => h.mud), 'the first patch comes at 5 s');
    if (run.tick <= 100 && run.players[0].hp < run.players[0].maxHp) hurt = true;   // before any monster can walk in from its spawn ring
  }
  assert.ok(most >= 1 && most <= 3, 'at most three alive: ' + most);
  assert.ok(!hurt, 'mud never hurts');
});

test('s15 bell: the ring hurts the players in its band only, not the middle', () => {
  const inside = new Sim({ seed: 3, dungeonId: 's15', players: [ch('bohatyr')] });
  const band = new Sim({ seed: 3, dungeonId: 's15', players: [ch('bohatyr')] });
  inside.players[0].x = 0; inside.players[0].y = 0;
  band.players[0].x = 190; band.players[0].y = 0;
  for (const s of [inside, band]) s.hazard(0, 0, 200, 0, 14, 'aoe', { inner: 178 });
  inside.step(); band.step();
  assert.equal(inside.players[0].hp, inside.players[0].maxHp, 'the middle is safe');
  assert.ok(band.players[0].hp < band.players[0].maxHp, 'the band hurts');
  const every = new Sim({ seed: 3, dungeonId: 's15', players: [ch('bohatyr')] });
  idle(every, 160);
  assert.ok(every.hazards.some((h) => h.inner === 178 && h.r === 200), 'the bell rings every 8 s');
});

test('s16 shards: a small telegraph lands near a player every 3 s and hurts when it fires', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's16', players: [ch('bohatyr')] });
  const shards = new Set();
  for (let i = 0; i < 121 && !sim.over; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step();
    for (const h of sim.hazards) if (h.kind === 'aoe' && h.r === 14 && h.fuse > 0.9) shards.add(h.id);
  }
  assert.equal(shards.size, 2, 'a shard at 3 s and at 6 s');
  const hit = new Sim({ seed: 3, dungeonId: 's16', players: [ch('bohatyr')] });
  hit.players[0].x = 0; hit.players[0].y = 0;
  hit.hazard(0, 0, 14, 0.05, 10, 'aoe');
  hit.step();
  assert.ok(hit.players[0].hp < hit.players[0].maxHp, 'a shard on the player hurts');
});

test('s16 mirror bolts bounce once off the arena wall and fly on', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's16', players: [ch('bohatyr')] });
  sim.players[0].x = -300; sim.players[0].y = -300;
  sim.bossArena = { x: 0, y: 0, R: 180, t0: 0, owner: -1 };
  sim.ebul.push({ id: 900001, x: 170, y: 0, vx: 60, vy: 0, dmg: 1, life: 5, col: 2, bounce: true });
  for (let i = 0; i < 4; i++) sim.step();
  const b = sim.ebul.find((q) => q.id === 900001);
  assert.ok(b, 'the bolt is still flying');
  assert.ok(b.vx < 0 && Math.abs(b.vx + 60) < 1e-9, 'it turned back: vx ' + b.vx);
  assert.equal(b.bounce, false);
  assert.ok(Math.hypot(b.x, b.y) <= 180 + 1e-9);
});
