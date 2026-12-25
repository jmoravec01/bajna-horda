// Terrain (shared/terrain.js, server-rs/src/terrain.rs): heights and pools are a pure function of the dungeon id and the place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { Terrain, SAFE_R, CELL, UP, DOWN, BLOCK } = await import('../shared/terrain.js');
const { DUNGEONS, DUNGEON, DT, POOLS } = await import('../shared/data.js');
const { Sim } = await import('../shared/sim.js');
const { newChar } = await import('../shared/meta.js');
const { stateHash } = await import('../shared/replay.js');
const { TerrainView, POOL_COL, HOLLOW } = await import('../public/js/terrain-view.js');
const { ground, PICK_COLS } = await import('../public/js/sprites.js');
const { BULLET_COL, HAZARD_COL } = await import('../public/js/render.js');
const { contrast, groundAvg } = await import('../tools/contrast.mjs');
const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
const run = (dun) => new Sim({ seed: 3, dungeonId: dun, players: [newChar(1, 'T', 'bohatyr')] });
// the middle of the first pool outside the safe area, and the first spot of a height
const poolOf = (t) => { for (let i = 1; ; i++) for (let j = -i; j <= i; j++) { const c = t.cell(i, j); if (c) return c[0]; } };
const spotOf = (t, lvl) => { for (let x = 330; ; x += BLOCK) if (t.level(x, 0) === lvl && t.level(x + 40, 0) === lvl && t.level(x - 40, 0) === lvl) return [x, 0]; };

// PIN_TERRAIN: the Rust test in server-rs/src/terrain.rs folds the same samples and must get the same number
const PIN_TERRAIN = 141294408;
test('JS and Rust see the same ground (400 points on every map)', () => {
  let h = 7;
  for (const d of ALL) {
    const t = new Terrain(d);
    for (let k = 0; k < 400; k++) {
      const x = (k * 37) % 2003 - 1001.7, y = (k * 91) % 1999 - 999.3, a = k * 0.25 - 50;
      h = (h * 31 + (t.level(x, y) + 1) * 2 + (t.pool(x, y) ? 1 : 0)) % 1000000007;
      h = (h * 31 + Math.floor(t.walk(x, y, a / 50, 1 - Math.abs(a / 50)) * 1000 + 0.5)) % 1000000007;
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
    const a = t.level(x - 16, 0), b = t.level(x + 16, 0); if (t.pool(x, 0)) continue;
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
test('lava burns a hero 4 hp every half second, not in a boss arena; water never hurts', () => {
  const sim = run('s3'), p = sim.players[0], [x, y] = poolOf(sim.terr), hp = p.hp;
  assert.equal(stand(sim, x, y, 2.05), 4); assert.equal(p.hp, hp - 16); assert.equal(p.inv, 0, 'the burn gives no invulnerability');
  assert.equal(stand(sim, x, y, 2, true), 0); assert.equal(p.hp, hp - 16);
  const wet = run('s1'), [wx, wy] = poolOf(wet.terr), h0 = wet.players[0].hp;
  stand(wet, wx, wy, 2); assert.equal(wet.players[0].hp, h0);
});

// PIN_WALK: the Rust test the_same_walk_over_lava_and_hills_as_js runs the same steps and must end in the same state
const PIN_WALK = '7996ee8f';
test('a walk over lava and hills ends in the same state in both sims', () => {
  const sim = run('s3'), p = sim.players[0], [x, y] = poolOf(sim.terr); let burns = 0, hills = 0;
  p.x = x - 120; p.y = y;
  for (let i = 0; i < 900; i++) {
    const hp = p.hp;
    sim.setInput(1, i < 100 ? 1 : i < 200 ? 0 : 0.8, i < 200 ? 0 : i < 550 ? 0.6 : -0.6);
    while (p.pending.length) sim.choose(1, 0);
    sim.step();
    if (hp - p.hp === 4) burns++; if (p.hill) hills++;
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
  assert.equal(pick(hx, hy, d), true); assert.equal(p.hill, true);
  assert.equal(pick(fx, fy, d), false); assert.equal(p.hill, false);
});

test('a pool slows a walking monster but not a flier or a boss, and hurts none', () => {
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
  const ctx = { fillStyle: '', globalAlpha: 1, drawImage() { images++; }, fillRect() { rects++; } }, id = (n) => n;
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
  for (const d of ALL) { const a = groundAvg(d); check(over(a, new TerrainView(d).hill), d.id + ' hill'); check(over(a, HOLLOW), d.id + ' hollow'); }
  for (const [k, p] of Object.entries(POOL_COL)) for (const t of ['rim', 'deep', 'core']) check(hex(p[t]), k + ' ' + t);
});
