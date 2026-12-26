// Terrain (shared/terrain.js, server-rs/src/terrain.rs): heights and pools are a pure function of the dungeon id and the place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { Terrain, SAFE_R, CELL, UP, DOWN, BLOCK, HILL_RANGE, DOWNHILL, WET_SHOCK, ICE_BLOW, MELEE, LAVA_FOE } = await import('../shared/terrain.js');
const { DUNGEONS, DUNGEON, DT, POOLS, WEAPONS, WEAPON_IDX } = await import('../shared/data.js');
const { Sim } = await import('../shared/sim.js');
const { newChar } = await import('../shared/meta.js');
const { stateHash } = await import('../shared/replay.js');
const { TerrainView, POOL_COL, groundUnder, terText } = await import('../public/js/terrain-view.js');
globalThis.document.documentElement ??= {};
const { t, setLang } = await import('../public/js/i18n.js');
const { ground, PICK_COLS } = await import('../public/js/sprites.js');
const { BULLET_COL, HAZARD_COL } = await import('../public/js/render.js');
const { contrast, groundAvg } = await import('../tools/contrast.mjs');
const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
const run = (dun) => new Sim({ seed: 3, dungeonId: dun, players: [newChar(1, 'T', 'bohatyr')] });
// the middle of the first pool outside the safe area, and the first spot of a height
const poolOf = (t) => { for (let i = 1; ; i++) for (let j = -i; j <= i; j++) { const c = t.cell(i, j); if (c) return c[0]; } };
const spotOf = (t, lvl) => { for (let x = 330; ; x += BLOCK) if (!t.under(x, 0) && !t.road(x, 0) && t.level(x, 0) === lvl && t.level(x + 40, 0) === lvl && t.level(x - 40, 0) === lvl) return [x, 0]; };

// PIN_TERRAIN: the Rust test in server-rs/src/terrain.rs folds the same samples and must get the same number
const PIN_TERRAIN = 428064229;
const KINDS = ['', 'pool', 'wood', 'skulls', 'spring', 'circle', 'ring', 'holy', 'bridge'];   // = enum Kind in terrain.rs
test('JS and Rust see the same ground (400 points on every map)', () => {
  let h = 7;
  for (const d of ALL) {
    const t = new Terrain(d);
    for (let k = 0; k < 400; k++) {
      const x = (k * 37) % 2003 - 1001.7, y = (k * 91) % 1999 - 999.3, a = k * 0.25 - 50;
      h = (h * 31 + (t.level(x, y) + 1) * 16 + KINDS.indexOf(t.under(x, y)) * 2 + (t.road(x, y) ? 1 : 0)) % 1000000007;
      for (const foe of [false, true]) h = (h * 31 + Math.floor(t.walk(x, y, a / 50, 1 - Math.abs(a / 50), foe) * 1000 + 0.5)) % 1000000007;
    }
  }
  assert.equal(h, PIN_TERRAIN);
});

test('every map has terrain, the same on every call, and differs from its neighbour', () => {
  for (const d of ALL) {
    assert.ok(POOLS[d.terrain.pool] && POOL_COL[d.terrain.pool], d.id);
    const a = new Terrain(d), b = new Terrain(d); let hill = 0, low = 0, pool = 0, n = 0;
    for (let x = -1200; x < 1200; x += 16) for (let y = -1200; y < 1200; y += 16) {
      const l = a.level(x, y), p = a.pool(x, y); n++;
      assert.ok(l === b.level(x, y) && p === b.pool(x, y));
      if (l > 0) hill++; if (l < 0) low++; if (p) pool++;
      if (p) assert.equal(l, 0, 'a pool lies on flat ground');
    }
    for (const [k, v, lo, hi] of [['hills', hill, 0.05, 0.35], ['hollows', low, 0.05, 0.35], ['pools', pool, 0.01, 0.08]]) assert.ok(v / n > lo && v / n < hi, `${d.id} ${k} ${(v / n).toFixed(3)}`);
  }
  assert.notDeepEqual(new Terrain(DUNGEON.s1).cell(3, 3), new Terrain(DUNGEON.s4).cell(3, 3));
});

test('the start is flat and dry, and no pool can wall a hero in', () => {
  for (const d of ALL) {
    const t = new Terrain(d);
    for (let x = -SAFE_R; x <= SAFE_R; x += 4) for (let y = -SAFE_R; y <= SAFE_R; y += 4) if (x * x + y * y < (SAFE_R - 4) ** 2) assert.ok(!t.pool(x, y) && t.level(x, y) === 0, `${d.id} ${x},${y}`);
    for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) for (const [x, y, r] of t.cell(i, j) || []) {   // a pool keeps 22 px from the edges of its cell: a dry way round it on every side
      assert.ok(x - r >= i * CELL + 21.9 && x + r <= (i + 1) * CELL - 21.9 && y - r >= j * CELL + 21.9 && y + r <= (j + 1) * CELL - 21.9, d.id);
    }
  }
});

test('slopes and pools change the walk: uphill slower, downhill faster, a pool slower', () => {
  const t = new Terrain(DUNGEON.s1), [px, py] = poolOf(t);
  assert.equal(t.walk(px, py, 0.01, 0), 1 - POOLS.water.slow);
  let up = 0, down = 0;
  for (let x = 330; x < 1500; x += 4) {
    const a = t.level(x - 16, 0), b = t.level(x + 16, 0); if (t.under(x, 0) || t.road(x, 0)) continue;
    const w = t.walk(x, 0, 1, 0), back = t.walk(x, 0, -1, 0);
    if (b > a) { up++; assert.equal(w, UP); assert.equal(back, DOWN); } else if (b < a) { down++; assert.equal(w, DOWN); assert.equal(back, UP); } else assert.equal(w, 1);
  }
  assert.ok(up > 3 && down > 3);
});

// a hero who stands on a spot for `secs`, with no monsters
const stand = (sim, x, y, secs, arena = false) => {
  const p = sim.players[0]; let hits = 0;
  for (let i = 0; i < secs / DT; i++) { p.x = x; p.y = y; sim.enemies = []; sim.ebul = []; sim.spawnAcc = 0; sim.bossArena = arena ? { x, y, R: 180, t0: 0, owner: 1 } : null; sim.step(); hits += sim.ev.filter((v) => v[0] === 'u').length; }
  return hits;
};
test('lava burns a hero 4 hp every half second, not in a boss arena', () => {
  const sim = run('s3'), p = sim.players[0], [x, y] = poolOf(sim.terr), hp = p.hp;
  assert.equal(stand(sim, x, y, 2.05), 4); assert.equal(p.hp, hp - 16); assert.equal(p.inv, 0, 'the burn gives no invulnerability');
  assert.equal(stand(sim, x, y, 2, true), 0); assert.equal(p.hp, hp - 16);
});

const POOL_MAPS = [['s1', 'water', 2, 2], ['s9', 'ice', 2, 1.5], ['s5', 'bog', 2, 1], ['s18', 'tar', 2, 1], ['s2', 'bones', 2, 1], ['s3', 'lava', 4, 0.5]];   // map, kind, hp, s until it starts
test('every pool hurts the same whatever the hero wears: a while without harm, then a hit each half second; leaving it or a boss arena starts the while anew', () => {
  for (const [dun, kind, hp, after] of POOL_MAPS) for (const tough of [false, true]) {
    const lab = () => { const sim = run(dun), p = sim.players[0]; sim.dun = { ...sim.dun, mech: '' }; assert.equal(sim.dun.terrain.pool, kind);
      if (tough) { p.cl = { ...p.cl, armor: 0.3, dodge: 1, blink: true }; p.passives = { rytina: 5, plast: 5 }; p.relics = ['kikimora', 'bulwark']; p.relShield = 1; p.inv = 1e9; }
      return [sim, p, ...poolOf(sim.terr)]; };
    const [a, p, x, y] = lab(), h0 = p.hp, shot = a.rnd;
    assert.equal(stand(a, x, y, after - 0.05), 0, `${kind} too soon`);
    assert.equal(stand(a, x, y, 1.6), 4, kind); assert.equal(p.hp, h0 - 4 * hp, `${kind} ${tough}`); assert.equal(p.relShield, tough ? 1 : 0, 'the shield stays'); assert.equal(a.rnd, shot);
    const [b, q] = lab(), t0 = after - 0.05;
    stand(b, x, y, t0); stand(b, 0, 0, 0.05); assert.equal(stand(b, x, y, t0), 0, `${kind} after a step out`);
    b.spawn([q], 6, true); assert.equal(q.lavAcc, 0); assert.equal(stand(b, x, y, 3, true), 0, `${kind} in an arena`); assert.equal(q.hp, h0);
  }
});
test('no harm on a footbridge, none for a swimmer in water', () => {
  const swim = (dun) => { const sim = new Sim({ seed: 3, dungeonId: dun, players: [newChar(1, 'T', 'hastrman')] }), [x, y] = poolOf(sim.terr); return stand(sim, x, y, 4); };
  assert.equal(swim('s1'), 0); assert.ok(swim('s5') > 0, 'a bog poisons him too');
  const sim = run('s1'); let at = null;
  for (let i = 1; !at; i++) for (let j = -i; j <= i; j++) { const s = sim.terr.spot(i, j); if (s?.b) { at = s.b[0] ? [s.b[1], s.d[0][1]] : [s.d[0][0], s.b[1]]; break; } }
  assert.equal(sim.terr.under(...at), 'bridge'); assert.equal(stand(sim, ...at, 4), 0);
});

// PIN_HARM: the Rust test the_same_harm_in_every_pool_as_js runs the same steps and must end in the same states
const PIN_HARM = ['eaf80209', '2175ed76', 'a9403c51', '819a32e4', 'b491dfe5', 'c58f5b63'];
test('ten seconds in a pool of every kind, with the monsters round, end in the same state in both sims', () => {
  assert.deepEqual(POOL_MAPS.map(([dun]) => {
    const sim = run(dun), p = sim.players[0], [x, y] = poolOf(sim.terr); let hits = 0;
    for (let i = 0; i < 200; i++) { p.hp = p.maxHp; p.x = x; p.y = y; while (p.pending.length) sim.choose(1, 0); sim.step(); hits += sim.ev.filter((v) => v[0] === 'u').length; }
    assert.ok(!p.dead && hits > 15, `${dun} ${hits}`);
    return stateHash(sim);
  }), PIN_HARM);
});

// PIN_WALK: the Rust test the_same_walk_over_lava_and_hills_as_js runs the same steps and must end in the same state
const PIN_WALK = 'ece3c696';
test('a walk over lava and hills ends in the same state in both sims', () => {
  const sim = run('s3'), p = sim.players[0], [x, y] = poolOf(sim.terr); let burns = 0, hills = 0;
  p.x = x - 120; p.y = y;
  for (let i = 0; i < 900; i++) {
    const hp = p.hp;
    sim.setInput(1, i < 100 ? 1 : i < 200 ? 0 : 0.8, i < 200 ? 0 : i < 550 ? 0.6 : -0.6);
    while (p.pending.length) sim.choose(1, 0);
    sim.step();
    if (hp - p.hp === 4) burns++; if (p.ground > 0) hills++;
    if (i % 20 === 0) p.hp = p.maxHp;
  }
  assert.ok(burns >= 4 && hills > 50 && !p.dead, `${burns} ${hills}`);
  assert.equal(stateHash(sim), PIN_WALK);
});

test('lava kills: the hero falls once and the run ends', () => {
  const sim = run('s3'), p = sim.players[0], [x, y] = poolOf(sim.terr);
  p.hp = 3; stand(sim, x, y, 0.55);
  assert.ok(p.dead && p.hp === 0); sim.step(); assert.ok(sim.over);
});

test('a hero on a hill reaches farther', () => {
  const sim = run('s1'), p = sim.players[0], pick = (x, y, d) => { p.x = x; p.y = y; sim.step(); sim.picks = [{ id: 9e6, tier: 0, x: x + d, y, v: 1, mag: false }]; sim.updatePicks([p]); return sim.picks.length ? sim.picks[0].mag : true; };
  const [hx, hy] = spotOf(sim.terr, 1), [fx, fy] = spotOf(sim.terr, 0), d = 26 * p.st.magnet * 1.1;
  assert.equal(pick(hx, hy, d), true); assert.equal(p.ground, 1);
  assert.equal(pick(fx, fy, d), false); assert.equal(p.ground, 0);
});

test('a pool slows a walking monster but not a flier or a boss', () => {
  const step = (tweak) => {
    const sim = run('s3'), [x, y] = poolOf(sim.terr), p = sim.players[0];
    p.x = x + 100; p.y = y; const e = sim.spawn([p], 0, false); Object.assign(e, { x, y, beh: 'chase', spd: 20 }); tweak(e);
    const hp = e.hp; sim.updateEnemies(1, [p]); assert.equal(e.hp, hp); return e.x - x;
  };
  const walk = step(() => {}), fly = step((e) => { e.arch = { ...e.arch, fly: true }; }), boss = step((e) => { e.boss = true; });
  assert.ok(Math.abs(walk / fly - (1 - POOLS.lava.slow)) < 1e-9); assert.equal(boss, fly);
});

test('the view paints chunks and pools once, then only copies them; low graphics have no glints', () => {
  const v = new TerrainView(DUNGEON.s3), [x, y] = poolOf(v.t); let images = 0, rects = 0;
  const ctx = { fillStyle: '', globalAlpha: 1, drawImage() { images++; }, fillRect() { if (this.fillStyle === POOL_COL.lava.glint) rects++; } }, id = (n) => n;
  const frame = (o) => { images = rects = 0; v.draw(ctx, x - 90, y - 200, 180, 400, id, id, 1300, o); return [images, rects]; };
  for (let i = 0; i < 30; i++) frame({});
  const made = v.chunks.size, [img, gl] = frame({});
  assert.equal(v.chunks.size, made); assert.ok(img < 30 && gl > 0 && gl < 120, `${img} ${gl}`);
  assert.equal(frame({ low: true })[1], 0); assert.equal(frame({ cold: true })[1], 0);
  assert.equal(ctx.globalAlpha, 1);
});

// the rule of test/readability.test.js for the flat floor: bullets, gems and the hazard red differ by 0.25 in some channel, white by 3:1
test('bullets, gems and hazards stand out on hills, in hollows and on every pool', () => {
  const hex = (h) => (h.length < 5 ? [1, 2, 3].map((i) => h[i] + h[i]) : [1, 3, 5].map((i) => h.substr(i, 2))).map((v) => parseInt(v, 16) / 255);
  const rgba = (s) => s.match(/[\d.]+/g).map(Number), over = (a, s) => { const [r, g, b, al] = rgba(s); return [r, g, b].map((v, i) => a[i] * (1 - al) + v / 255 * al); };
  const check = (bg, what) => {
    for (const c of [...BULLET_COL, ...PICK_COLS, HAZARD_COL]) { const k = Math.max(...hex(c).map((v, i) => Math.abs(v - bg[i]))); assert.ok(k >= 0.25, `${c} on ${what}: ${k.toFixed(2)}`); }
    const w = contrast('#ffffff', bg); assert.ok(w >= 3, `white on ${what}: ${w.toFixed(2)}`);
  };
  for (const d of ALL) { const a = groundAvg(d); const T = new TerrainView(d).tone; check(over(a, T.hill), d.id + ' hill'); check(over(a, T.hollow), d.id + ' hollow'); }
  for (const [k, p] of Object.entries(POOL_COL)) for (const t of ['rim', 'deep', 'core']) check(hex(p[t]), k + ' ' + t);
});

// ---- the bonuses of the ground (the Rust twins are in server-rs/src/sim.rs, mod terrain_bonus_tests) ----
// a monster with a lot of hp, alone on the map at (x, y)
const foe = (sim, x, y, more = {}) => { sim.enemies = []; const e = sim.spawn(sim.players, 0, false); Object.assign(e, { x, y, hp: 1e6, maxHp: 1e6, ...more }); return e; };
// how far from the hero's place a weapon still finds a target, and how far its shot then flies
const reach = (id, ground) => {
  const sim = run('s1'), p = sim.players[0]; p.weapons = [{ id, lvl: 1, cd: 0, ang: 0 }]; p.ground = ground;
  let aim = 0, far = 0;
  for (let d = 60; d < 260; d++) { foe(sim, d, 0); sim.objs = []; p.weapons[0].cd = 0; sim.gridBuild(); sim.fire(p, 1); if (p.weapons[0].cd <= 0) break; aim = d; }
  foe(sim, 60, 0); sim.objs = []; p.weapons[0].cd = 0; sim.gridBuild(); sim.fire(p, 1); sim.enemies = []; sim.gridBuild();
  for (let i = 0; i < 200 && sim.objs.length; i++) { sim.updateObjs(1); for (const o of sim.objs) far = Math.max(far, Math.sqrt(o.x * o.x + o.y * o.y)); }
  return [aim, far];
};
test('from a hill every ranged weapon aims and flies 25 % farther', () => {
  assert.equal(HILL_RANGE, 1.25);
  for (const w of WEAPONS.filter((w) => ['proj', 'boomerang', 'homing'].includes(w.kind))) {
    const [a0, f0] = reach(w.id, 0), [a1, f1] = reach(w.id, 1), step = w.speed * DT * 1.2;
    assert.equal(a1, Math.floor(a0 * 1.25), `${w.id} aim ${a0} -> ${a1}`);
    assert.ok(Math.abs(f1 - f0 * 1.25) <= step * 1.25, `${w.id} flight ${f0.toFixed(0)} -> ${f1.toFixed(0)}`);
  }
  for (const id of ['blesk', 'h_gusle', 'peklo', 'kotel', 'jed', 'louze']) { const [a0] = reach(id, 0), [a1] = reach(id, 1); assert.equal(a1, Math.floor(a0 * 1.25), `${id} aim ${a0} -> ${a1}`); }
  assert.deepEqual(reach('luk', -1), reach('luk', 0), 'a hollow changes nothing');
});

test('the hut shoots 25 % farther while its hero stands on a hill', () => {
  const shoots = (ground, d) => { const sim = run('s1'), p = sim.players[0]; p.ground = ground; foe(sim, d, 0); sim.gridBuild();
    sim.objs = [{ id: 1, kind: 't', wid: 'chaloupka', wix: WEAPON_IDX.chaloupka, x: 0, y: 0, r: 7, life: 9, cd: 0, rate: 1, dmg: 1, speed: 100, owner: p }]; sim.updateObjs(1); return sim.objs.find((o) => o.kind === 'p')?.life; };
  assert.ok(Math.abs(shoots(1, 109) - shoots(0, 109) - 0.3) < 1e-9, '1.2 s of flight becomes 1.5 s');
  assert.equal(shoots(0, 130), undefined); assert.ok(shoots(1, 130));
});

// the factor of one hit of weapon id on a monster at (x, y), the hero's ground set by hand
const factor = (dun, id, x, y, ground, more) => {
  const hit = (gx, gy, g) => { const sim = run(dun), p = sim.players[0]; p.ground = g; p.st.crit = 0; const e = foe(sim, gx, gy, more); sim.critChance = () => 0; sim.cw = WEAPON_IDX[id]; sim.hurtEnemy(e, 10, p); return 1e6 - e.hp; };
  return Math.round(hit(x, y, ground) / hit(0, 0, 0) * 1e6) / 1e6;
};
test('a ranged hit on lower ground deals 15 % more, a melee one does not; a boss and a flier do not mind', () => {
  const t = new Terrain(DUNGEON.s1), hill = spotOf(t, 1), flat = spotOf(t, 0), low = spotOf(t, -1);
  for (const w of WEAPONS) {
    const want = MELEE.has(w.kind) ? 1 : DOWNHILL;
    assert.equal(factor('s1', w.id, ...flat, 1), want, w.id); assert.equal(factor('s1', w.id, ...low, 0), want, w.id);
    assert.equal(factor('s1', w.id, ...hill, 1), 1); assert.equal(factor('s1', w.id, ...flat, 0), 1); assert.equal(factor('s1', w.id, ...hill, -1), 1);
  }
  assert.equal(factor('s1', 'luk', ...flat, 1, { boss: true, stage: 0 }), 1);
  assert.equal(factor('s1', 'luk', ...flat, 1, { arch: { fly: true } }), 1);
});

test('lightning deals 30 % more in water, a melee blow 20 % more on ice, and nothing else does', () => {
  for (const dun of ['s1', 's2', 's3', 's9', 's18']) {
    const t = new Terrain(DUNGEON[dun]), [x, y] = poolOf(t), pool = DUNGEON[dun].terrain.pool;
    for (const w of WEAPONS) assert.equal(factor(dun, w.id, x, y, 0), pool === 'water' && w.kind === 'chain' ? WET_SHOCK : pool === 'ice' && MELEE.has(w.kind) ? ICE_BLOW : 1, `${dun} ${w.id}`);
  }
  const [x, y] = poolOf(new Terrain(DUNGEON.s1)); assert.equal(factor('s1', 'blesk', x, y, 1), Math.round(DOWNHILL * WET_SHOCK * 1e6) / 1e6);
});

test('hot lava burns the monsters in it and pays the nearest hero; never in a boss arena, never a boss, a flier or a burrowed one', () => {
  const burn = (dun, more = {}, arena = false) => {
    const sim = new Sim({ seed: 3, dungeonId: dun, players: [newChar(1, 'A', 'bohatyr'), newChar(2, 'B', 'bohatyr')] }), [x, y] = poolOf(sim.terr), [a, b] = sim.players;
    a.x = x + 200; b.x = x + 90; a.y = b.y = y; const e = foe(sim, x, y, { hp: 100, maxHp: 100, shield: 50, ...more });
    if (arena) sim.bossArena = { x, y, R: 400, t0: 0, owner: 1 };
    let ticks = 0;
    for (; ticks < 300 && !e.dead; ticks++) { sim.tick++; if (sim.bossArena) sim.arenaHurt(sim.players); else sim.lavaHurt(sim.players); }
    return { hp: e.hp, dead: e.dead, ticks, kills: [a.kills, b.kills], kinds: b.kinds[e.kid], xp: sim.picks.reduce((s, g) => s + (g.tier < 3 ? g.v : 0), 0) };
  };
  const r = burn('s3');
  assert.ok(r.dead && r.ticks > 240 && r.ticks <= 250, `${r.ticks} ticks at ${LAVA_FOE} a half second`);
  assert.deepEqual(r.kills, [0, 1]); assert.equal(r.kinds, 1); assert.ok(r.xp > 0, 'it drops its xp');
  for (const [what, x] of [['arena', burn('s3', {}, true)], ['boss', burn('s3', { boss: true })], ['flier', burn('s3', { arch: { fly: true } })], ['burrowed', burn('s3', { under: true })]]) assert.equal(x.hp, 100, what);
  // a whole step: s3 has lava, s1 water
  for (const [dun, want] of [['s3', 96], ['s1', 100]]) {
    const sim = run(dun), p = sim.players[0], [x, y] = poolOf(sim.terr); p.weapons = []; p.x = x + 200; p.y = y;
    const e = foe(sim, x, y, { hp: 100, maxHp: 100, spd: 0 }); for (let i = 0; i < 10; i++) { e.x = x; e.y = y; sim.step(); } assert.equal(e.hp, want, dun);
  }
});

// PIN_BONUS: the Rust test the_same_bonus_scene_as_js runs the same steps and must end in the same states
const PIN_BONUS = ['aec25c2c', '0bd2f039', '30b6d38b'];
test('a fight on hills, in water, on ice and in lava ends in the same state in both sims', () => {
  assert.deepEqual(['s1', 's9', 's3'].map((dun) => {
    const sim = run(dun), p = sim.players[0], [x, y] = poolOf(sim.terr); let up = 0;
    for (const id of ['blesk', 'luk', 'cepice', 'duch', 'chaloupka', 'jed', 'kyj']) p.weapons.push({ id, lvl: 2, cd: 0.4, ang: 0 });
    p.x = x - 60; p.y = y;
    for (let i = 0; i < 1200; i++) {
      const k = Math.floor(i / 60) % 4;
      sim.setInput(1, i < 600 ? [1, 0, -1, 0][k] : 0.8, i < 600 ? [0, 1, 0, -1][k] : i < 900 ? 0.6 : -0.6);
      while (p.pending.length) sim.choose(1, 0);
      p.hp = p.maxHp; sim.step(); if (p.ground > 0) up++;
    }
    assert.ok(up > 50, `${dun} ${up}`);
    return stateHash(sim);
  }), PIN_BONUS);
});

test('the HUD badge names the ground: hill, the pool, lava cold in an arena, nothing on the flat', () => {
  for (const [dun, kind] of [['s1', 'water'], ['s2', 'bones'], ['s5', 'bog'], ['s3', 'lava'], ['s9', 'ice'], ['s18', 'tar']]) {
    const t = new Terrain(DUNGEON[dun]), [x, y] = poolOf(t);
    assert.equal(groundUnder(t, x, y, false), kind); assert.equal(groundUnder(t, x, y, true), kind === 'lava' ? 'cold' : kind);
    assert.equal(groundUnder(t, ...spotOf(t, 1), false), 'hill'); assert.equal(groundUnder(t, 0, 0, false), ''); assert.equal(groundUnder(t, ...spotOf(t, -1), false), '');
  }
});

test('the badge and the help line exist in all six languages, short, with the number where the badge has one', () => {
  const seen = {};
  for (const l of ['cs', 'en', 'sk', 'de', 'pl', 'ru']) {
    setLang(l);
    for (const k of ['hill', ...Object.keys(POOLS), 'cold']) { const s = t('ter_' + k); assert.ok(s !== 'ter_' + k && s.length <= 26, `${l} ${k} ${s}`); assert.equal(s.includes('{n}'), k !== 'lava', `${l} ${k}`); }
    for (const k of Object.keys(POOLS)) { const calm = terText(t, k, false), harm = terText(t, k, true); assert.ok(harm.length <= 26 && !/[{}]|harm_/.test(harm), `${l} ${harm}`); assert.equal(harm === calm, k === 'lava', `${l} ${k} says that it hurts`); }
    (seen[t('help_ter_d')] ||= []).push(l);
  }
  setLang('cs'); assert.equal(Object.keys(seen).length, 6, 'no language falls back to Czech');
});
