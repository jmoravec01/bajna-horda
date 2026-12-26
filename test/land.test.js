// The bestiary and the achievements of the terrain, the map events and the two terrain bosses: the marks of a run (sim.js mark_),
// the account keeping them (achievements.js recordSeen). The Rust twins are in server-rs/src/sim.rs, mod land_tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { ACHIEVEMENTS, DUNGEONS, DUNGEON, LAND_LORE, EVENT_LORE, SEEN_KEYS, TERRA_KEYS } = await import('../shared/data.js');
const { Sim } = await import('../shared/sim.js');
const { TOUGH, BLOCK, BRIDGE_R } = await import('../shared/terrain.js');
const { EV_LEN } = await import('../shared/events.js');
const { achStats, checkAchievements, recordSeen } = await import('../shared/achievements.js');
const { newChar, newProfile } = await import('../shared/meta.js');

const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
const run = (dun) => { const s = new Sim({ seed: 3, dungeonId: dun, players: [newChar(1, 'T', 'bohatyr')] }); s.players[0].weapons = []; return s; };
const step = (sim) => { sim.enemies = []; sim.ebul = []; sim.players[0].hp = sim.players[0].maxHp; sim.players[0].pending = []; sim.step(); };
const spot = (t, want) => { for (let i = 1; ; i++) for (let j = -i; j <= i; j++) { const s = t.spot(i, j); if (s && want(s)) return s; } };
const NEW_IDS = ACHIEVEMENTS.slice(ACHIEVEMENTS.findIndex((a) => a.id === 'ter_hill')).map((a) => a.id);

test('every kind of ground and every event has a map, a bestiary entry and an achievement', () => {
  const kinds = new Set(['hill', 'hollow', 'bridge', 'road', ...ALL.map((d) => d.terrain.pool), ...ALL.flatMap((d) => d.terrain.sites.map((s) => s[0]))]);
  assert.deepEqual([...kinds].sort(), Object.keys(LAND_LORE).sort());
  assert.deepEqual([...new Set(ALL.flatMap((d) => d.events))].sort(), Object.keys(EVENT_LORE).sort());
  for (const e of [...Object.values(LAND_LORE), ...Object.values(EVENT_LORE)]) for (const s of [e.cs, e.en, e.lore.cs, e.lore.en]) assert.ok(s);
  assert.equal(NEW_IDS.length, 27);
  const needed = new Set(ACHIEVEMENTS.flatMap((a) => Object.keys(a.need)));
  for (const k of [...TERRA_KEYS, ...Object.keys(EVENT_LORE).map((e) => 'sv_' + e), 'b_flood', 'b_pour', 'terra', 'survived']) assert.ok(needed.has(k), k);
});

test('standing on a pool, a site, a road, a hill or in a hollow gives its mark', () => {
  const walkTo = (dun, x, y, want) => { const sim = run(dun), p = sim.players[0]; p.x = x; p.y = y; step(sim); assert.ok(p.seen.has(want), `${dun} ${want}: ${[...p.seen]}`); };
  for (const kind of Object.keys(LAND_LORE).filter((k) => !['hill', 'hollow', 'bridge', 'road'].includes(k))) {
    const pool = ALL.find((d) => d.terrain.pool === kind), d = pool || ALL.find((q) => q.terrain.sites.some((s) => s[0] === kind));
    const [x, y] = spot(run(d.id).terr, (s) => s.k === (pool ? 'pool' : kind)).d[0];
    walkTo(d.id, x, y, kind);
  }
  for (const [want, ok] of [['hill', (t, x) => t.level(x, 0) > 0], ['hollow', (t, x) => t.level(x, 0) < 0], ['road', (t, x) => !t.under(x, 0) && t.road(x, 0)]]) {
    const t = run('s1').terr; let x = 210; while (![0, 8, -8].every((d) => ok(t, x + d))) x += BLOCK;
    walkTo('s1', x, 0, want);
  }
});

test('a footbridge: stepping on opens its entry, only walking off the far side is a crossing', () => {
  for (const through of [false, true]) {
    const sim = run('s1'), p = sim.players[0], s = spot(sim.terr, (q) => q.k === 'pool' && q.b && q.b[0] === 0 && q.d[0][2] >= BRIDGE_R), [x, , r] = s.d[0];
    p.x = x - 1.7 * r; p.y = s.b[1];
    let on = 0;
    for (let i = 0; i < 400 && p.x < x + 1.7 * r; i++) { sim.setInput(1, on >= 2 && !through ? -1 : 1, 0); step(sim); if (p.site === 'bridge') on++; if (!through && on >= 2 && p.site !== 'bridge') break; }
    assert.ok(p.seen.has('bridge')); assert.equal(p.seen.has('x_bridge'), through, `through ${through}`);
  }
});

// the tree or the heap one hit short of falling, then one shot into it from the west
const last = (dun, kind, who) => {
  const sim = run(dun), t = sim.terr, p = sim.players[0], [x, y] = spot(t, (s) => s.k === kind).d[0];
  let edge = x; while (t.cover(edge - BLOCK, y)) edge -= BLOCK;
  for (let i = 1; i < TOUGH[kind]; i++) t.strike(edge, y);
  p.x = x - 200; p.y = y + 90; sim.enemies = []; assert.equal(t.gone.size, 0);
  if (who === 'foe') { sim.ebul = [{ id: 9e6, x: edge - 12, y, vx: 60, vy: 0, dmg: 5, life: 5, col: 0 }]; for (let i = 0; i < 40 && sim.ebul.length; i++) sim.updateEnemies(1, [p]); }
  else { sim.objs = [{ id: 9e6, kind: 'p', wid: 'luk', wix: 0, x: edge - 12, y, vx: 120, vy: 0, ang: 0, r: 3, dmg: 1, pierce: 0, life: 1, owner: p, hit: [] }]; sim.gridBuild(); for (let i = 0; i < 20 && sim.objs.length; i++) sim.updateObjs(1); }
  assert.equal(t.gone.size, 1, `${dun} ${kind} ${who}`);
  return p.seen;
};
test('the tree or the skull heap is felled by the hero whose hit brought it down, not by a monster', () => {
  for (const [dun, kind] of [['s4', 'wood'], ['s11', 'skulls']]) {
    const marks = last(dun, kind, 'hero');
    assert.ok(marks.has('x_' + kind) && marks.has(kind), 'the entry of the wood or the heap opens with it');
    assert.ok(!last(dun, kind, 'foe').has('x_' + kind));
  }
});

test('an event is met while it runs and survived by a hero alive at its end', () => {
  for (const [dun, n, kind] of [['s1', 0, 'star'], ['s1', 1, 'storm'], ['s1', 2, 'hunt'], ['s1', 3, 'moon'], ['s2', 0, 'fog'], ['s2', 2, 'rocks']]) {
    for (const dies of [false, true]) {
      const sim = run(dun), p = sim.players[0], start = [110, 155, 225, 265][n] * 20;
      sim.tick = start + EV_LEN - 10; sim.bossN = 3; sim.miniDone = 2; sim.eliteDone = 2;
      step(sim);
      assert.ok(p.seen.has('ev_' + kind), kind); assert.ok(!p.seen.has('sv_' + kind), 'not before the end');
      if (dies) p.dead = true;
      for (let i = 0; i < 20; i++) step(sim);
      assert.equal(p.seen.has('sv_' + kind), !dies, `${kind} dies ${dies}`);
    }
  }
});

test('Vodník and Čert beaten: a mark for every hero still standing; the run hands its marks over', () => {
  for (const [dun, key] of [['s14', 'b_flood'], ['s13', 'b_pour']]) {
    const sim = run(dun), p = sim.players[0]; sim.startPractice(2); sim.step();
    const e = sim.enemies.find((q) => q.boss); sim.kill(e, p);
    assert.ok(p.seen.has(key), dun); sim.finish(false);
    assert.ok(sim.over.players[0].seen.includes(key));
  }
  const sim = run('s1'); sim.startPractice(2); sim.step(); sim.kill(sim.enemies.find((q) => q.boss), sim.players[0]);
  assert.ok(![...sim.players[0].seen].some((k) => k.startsWith('b_')), 'no other boss');
});

// the same sequence as the Rust test a_walk_gives_the_same_marks_as_js (parity)
test('a long walk gives the same marks in both sims', () => {
  const sim = run('s4'), p = sim.players[0];
  for (let i = 0; i < 3600; i++) { const k = Math.floor(i / 300) % 4; sim.setInput(1, [1, 0.3, -1, -0.2][k], [0.2, 1, -0.3, -1][k]); step(sim); }
  assert.deepEqual([...p.seen].sort(), WALK);
});
const WALK = ['bridge', 'hill', 'hollow', 'ring', 'road', 'water', 'wood'];

// the same sequence as the Rust test marks_and_achievements_match_the_js_recordseen (parity)
test('the account keeps each mark once; achievements read them; an old save without them is fine', () => {
  const p = newProfile();
  assert.equal(achStats(p).terra, 0); assert.equal(achStats(p).survived, 0);
  assert.deepEqual(checkAchievements(p), []);
  recordSeen(p, []); assert.equal(p.stats.seen, undefined);
  recordSeen(p, ['hill', 'water', 'wood', 'ev_storm', 'sv_storm', 'bogus']);
  recordSeen(p, ['hill', 'x_wood']);
  assert.deepEqual(p.stats.seen, ['hill', 'water', 'wood', 'ev_storm', 'sv_storm', 'x_wood']);
  assert.deepEqual(checkAchievements(p), ['ter_hill', 'ter_water', 'ter_wood', 'ev_storm']); assert.equal(p.coins, 150);
  recordSeen(p, SEEN_KEYS);
  const got = checkAchievements(p);
  assert.equal(got.length, 27 - 4); for (const id of ['terra_8', 'terra_all', 'events_all', 'boss_vodnik', 'boss_cert']) assert.ok(got.includes(id), id);
  assert.equal(achStats(p).terra, 16); assert.equal(achStats(p).survived, 6);
  assert.deepEqual(checkAchievements(p), []);
});
