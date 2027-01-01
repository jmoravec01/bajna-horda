// s29 Říp: from the start over a river valley and a plain up one mountain; the last boss waits on its top until a hero climbs it.
// The Rust twins are in server-rs/src/sim.rs, mod s29.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { DT, DUNGEONS, DUNGEON, BOSS_LORE, ARM, LEGEND_OF, RISE } from '../shared/data.js';
import { Terrain, CELL } from '../shared/terrain.js';
import { newChar, newProfile, unlocked } from '../shared/meta.js';
import { stateHash } from '../shared/replay.js';
import { botStep } from '../tools/bot.js';

const TOP = RISE.s29;
const run = (seed = 3) => new Sim({ seed, dungeonId: 's29', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
const last = (sim) => sim.enemies.find((e) => e.boss && !e.dead);

test('s29 closes the single list, opens after s28 and has its texts, legend and elite mod', () => {
  assert.equal(DUNGEONS.single.at(-1).id, 's29');
  const p = newProfile(), d = DUNGEON.s29;
  p.progress.single = 28; assert.ok(!unlocked(p, d)); p.progress.single = 29; assert.ok(unlocked(p, d));
  assert.ok(BOSS_LORE.s29.cs && BOSS_LORE.s29.en); assert.equal(LEGEND_OF.s29, 'staff6'); assert.equal(ARM.staff6.legend, 's29'); assert.equal(d.em, 'guard');
  for (const o of [...DUNGEONS.single, ...DUNGEONS.multi]) assert.equal(!!o.terrain.rise, o === d, o.id);
});

test('the way north: valley, plain, mountain, in this order on every line; the river lies in the valley, no pool on the mountain, a stone circle on the top', () => {
  const t = new Terrain(DUNGEON.s29);
  for (let x = TOP.x - 160; x <= TOP.x + 160; x += 16) {
    let way = ''; for (let y = -210; y >= TOP.y + 40; y -= 4) { if (t.lies(x, y)) continue; const l = '_.^'[t.level(x, y) + 1]; if (l !== way.at(-1)) way += l; }
    assert.match(way, /^\.?(_\.)+\^$/, `x ${x}: ${way}`);
  }
  for (let i = -8; i < 8; i++) { assert.equal(t.spot(i, -2)?.k, 'pool', 'a pool in every cell of the valley'); }
  for (let x = TOP.x - 460; x <= TOP.x + 460; x += 8) for (let y = TOP.y - 460; y <= TOP.y + 460; y += 8) if (t.level(x, y) > 0) assert.ok(!t.pool(x, y));
  assert.equal(t.under(TOP.x, TOP.y), 'circle'); assert.equal(t.level(TOP.x, TOP.y), 1);
  assert.deepEqual(t.spot(Math.floor(TOP.x / CELL), Math.floor(TOP.y / CELL)).d[0].slice(0, 2), [TOP.x, TOP.y]);
});

test('the first two bosses come to the hero, the last one waits on the top until he is up there', () => {
  const at = (n, x, y, secs) => { const sim = run(), p = sim.players[0]; sim.tick = [60, 180, 300][n] / DT; sim.bossN = n; sim.miniDone = sim.eliteDone = 2; for (let i = 0; i < secs / DT; i++) { p.x = x; p.y = y; p.hp = p.maxHp; sim.step(); } return sim; };
  for (const n of [0, 1]) { const sim = at(n, 300, 40, 1); assert.equal(sim.bossN, n + 1); assert.deepEqual([sim.bossArena.x, sim.bossArena.y], [300, 40]); }
  const below = at(2, 300, 40, 5); assert.equal(below.bossN, 2); assert.ok(!last(below) && !below.bossArena);
  assert.ok(!last(at(2, TOP.x, TOP.y + 146, 1)), 'just out of reach');
  const up = at(2, TOP.x, TOP.y + 142, 1); assert.equal(up.bossN, 3); assert.equal(last(up).stage, 2);
  assert.deepEqual([up.bossArena.x, up.bossArena.y], [TOP.x, TOP.y]); assert.equal(up.players[0].arOut, 0, 'he stands inside the ring');
});

test('a hero who never climbs loses the run at the time limit; the practice of the last boss starts on the top', () => {
  const sim = run(), p = sim.players[0]; sim.tick = 479 / DT; sim.bossN = 2; sim.miniDone = sim.eliteDone = 2;
  for (let i = 0; i < 25 && !sim.over; i++) { p.hp = p.maxHp; sim.step(); }
  assert.equal(sim.over?.cleared, false);
  const pr = run(); pr.startPractice(2); pr.step(); assert.equal(last(pr).stage, 2); assert.equal(pr.bossArena.y, TOP.y);
  const p0 = run(); p0.startPractice(0); assert.deepEqual([p0.players[0].x, p0.players[0].y], [0, 0]);
});

test('the bot goes up on its own', () => {
  const sim = run(), p = sim.players[0]; sim.tick = 290 / DT; sim.bossN = 2; sim.miniDone = sim.eliteDone = 2;
  let i = 0; for (; i < 60 / DT && sim.bossN < 3; i++) { p.hp = 1e6; botStep(sim, p); sim.step(); }
  assert.equal(sim.bossN, 3, 'up in a minute'); assert.ok(i * DT > 15);
});

// PIN_CLIMB: a hero walks from the start to the top and fights there for 5 s; the Rust test s29_the_same_climb_as_js must end in the same state
const PIN_CLIMB = '6a50eeb9';   // re-pinned for E11 (s29 roster: the šotek takes the wolf's slot; was 4c9c6e6f)
test('the climb: the same state in both sims', () => {
  const sim = run(7), p = sim.players[0]; sim.tick = 280 / DT; sim.bossN = 2; sim.miniDone = sim.eliteDone = 2;
  let end = -1;
  for (let i = 0; i < 1400 && i !== end; i++) {
    sim.setInput(1, sim.bossN < 3 ? TOP.x - p.x : 0, sim.bossN < 3 ? TOP.y - p.y : 0);
    while (p.pending.length) sim.choose(1, 0);
    p.hp = 1e6; sim.step();
    if (sim.bossN === 3 && end < 0) end = i + 100;
  }
  assert.equal(sim.bossN, 3); assert.equal(stateHash(sim), PIN_CLIMB);
});
