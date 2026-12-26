// What a run changes on the ground (felled trees, broken skull heaps) and the footbridges: shared/terrain.js, server-rs/src/terrain.rs.
// The Rust twins are in server-rs/src/sim.rs, mod terrain_bonus_tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { Terrain, CELL, TOUGH, PATCH, BLOCK, BRIDGE_R } = await import('../shared/terrain.js');
const { DUNGEONS, DUNGEON } = await import('../shared/data.js');
const { Sim } = await import('../shared/sim.js');
const { newChar } = await import('../shared/meta.js');
const { stateHash } = await import('../shared/replay.js');
const { TerrainView, groundUnder } = await import('../public/js/terrain-view.js');
globalThis.document.documentElement ??= {};
const { PICK_COLS } = await import('../public/js/sprites.js');
const { BULLET_COL, HAZARD_COL, Scene } = await import('../public/js/render.js');
const { contrast } = await import('../tools/contrast.mjs');
const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
const run = (dun) => new Sim({ seed: 3, dungeonId: dun, players: [newChar(1, 'T', 'bohatyr')] });
const siteOf = (t, k) => { for (let i = 1; ; i++) for (let j = -i; j <= i; j++) { const s = t.spot(i, j); if (s?.k === k) return s.d[0].slice(0, 2); } };
const cellOf = ([x, y]) => [Math.floor(x / CELL), Math.floor(y / CELL)];

// one shot along the x axis into a site from the west, a monster's ('foe') or a hero's; how far from the site's middle it got
const into = (sim, [x, y], who) => {
  const p = sim.players[0]; p.x = x - 200; p.y = y + 90; p.weapons = []; sim.enemies = []; let far = -999;
  if (who === 'foe') {
    sim.ebul = [{ id: 9e6, x: x - 100, y, vx: 60, vy: 0, dmg: 5, life: 5, col: 0 }];
    for (let i = 0; i < 90 && sim.ebul.length; i++) { sim.updateEnemies(1, [p]); if (sim.ebul.length) far = sim.ebul[0].x - x; }
    return far;
  }
  sim.objs = [{ id: 9e6, kind: 'p', wid: 'luk', wix: 0, x: x - 100, y, vx: 120, vy: 0, ang: 0, r: 3, dmg: 1, pierce: 0, life: 2, owner: p, hit: [] }]; sim.gridBuild();
  for (let i = 0; i < 50 && sim.objs.length; i++) { sim.updateObjs(1); if (sim.objs.length) far = sim.objs[0].x - x; }
  return far;
};

test('a skull heap breaks after TOUGH hits of a hero or a monster: no cover, no slow, no badge, and shots fly over it', () => {
  for (const who of ['foe', 'hero']) {
    const sim = run('s11'), t = sim.terr, at = siteOf(t, 'skulls');
    for (let i = 1; i <= TOUGH.skulls; i++) { assert.equal(t.under(...at), 'skulls', `${who} ${i}`); const far = into(sim, at, who); assert.ok(who === 'foe' ? far < 0 : far > 90, `${who} ${far}: a monster's shot stops, a hero's flies on`); }
    assert.equal(t.under(...at), ''); assert.equal(t.gone.size, 1); assert.ok(!t.cover(...at)); assert.equal(t.walk(...at, 0.01, 0), 1); assert.equal(groundUnder(t, ...at, false), '');
    assert.ok(into(sim, at, 'foe') > 90, 'open ground now'); assert.equal(t.level(...at), 0); assert.ok(t.spot(...cellOf(at)), 'the roads still go round the place');
    assert.equal(new Terrain(DUNGEON.s11).under(...at), 'skulls', 'the next run starts whole');
  }
});

test('a wood falls tree by tree: TOUGH hits open one 12 px patch and the next shot gets farther', () => {
  const sim = run('s4'), t = sim.terr, at = siteOf(t, 'wood'), y = at[1]; let edge = at[0]; while (t.cover(edge - BLOCK, y)) edge -= BLOCK;
  const area = () => { let n = 0; for (let x = -100; x < 100; x += BLOCK) for (let q = -100; q < 100; q += BLOCK) if (t.cover(at[0] + x, y + q)) n++; return n; }, a0 = area();
  let far; for (let i = 0; i < TOUGH.wood; i++) { assert.equal(t.gone.size, 0); far = into(sim, at, 'foe'); }
  assert.equal(t.gone.size, 1); assert.ok(!t.cover(edge, y)); const cut = a0 - area(); assert.ok(cut > 0 && cut <= (PATCH / BLOCK) ** 2, `${cut} blocks`);
  assert.ok(into(sim, at, 'foe') > far, 'deeper than before'); assert.ok(t.cover(...at), 'the rest stands');
});

test('blows and bombs fell trees too: a sweep in its direction, a pulse and an orbit on four sides, a bomb where it lands', () => {
  const hits = (id, dx) => {
    const sim = run('s4'), p = sim.players[0], [x, y] = siteOf(sim.terr, 'wood'); let e = x; while (sim.terr.cover(e - BLOCK, y)) e -= BLOCK;
    p.x = e - 10; p.y = y; p.weapons = [{ id, lvl: 3, cd: 0, ang: 6.28 }];
    const m = sim.spawn([p], 0, false); Object.assign(m, { x: p.x + dx, y, hp: 1e9, maxHp: 1e9 }); sim.enemies = [m]; sim.gridBuild();
    sim.fire(p, 1); for (let i = 0; i < 40; i++) sim.updateObjs(1);
    return [...sim.terr.hits.values()].reduce((a, b) => a + b, 0);
  };
  assert.equal(hits('kosa', 20), 1); assert.equal(hits('kosa', -20), 0, 'away from the trees');
  for (const [id, dx] of [['poledne', -20], ['hul', -20], ['kotel', 30]]) assert.equal(hits(id, dx) >= 1, true, id);
});

test('a footbridge over every wide water pool and nowhere else: dry from bank to bank, for the hero and the monsters', () => {
  for (const d of ALL) {
    const t = new Terrain(d); let n = 0;
    for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) {
      const s = t.spot(i, j); if (!s?.b) { assert.ok(s?.k !== 'pool' || d.terrain.pool !== 'water' || s.d[0][2] < BRIDGE_R); continue; }
      n++; const [axis, line] = s.b, [x, y, r] = s.d[0], p = (q) => (axis ? [line, y + q] : [x + q, line]); let long = 0;
      assert.ok(t.pool(x, y), 'the middle stays wet');
      for (let q = -90; q <= 90; q += BLOCK) {
        assert.ok(!t.pool(...p(q)), `${d.id} wet on the bridge`);
        if (t.under(...p(q)) === 'bridge') { long++; assert.equal(t.walk(...p(q), 0.01, 0), 1); assert.equal(t.walk(...p(q), 0.01, 0, true), 1); }
      }
      assert.ok(long * BLOCK > 1.4 * r, `it spans the pool: ${long * BLOCK} of ${2 * r}`); assert.equal(groundUnder(t, ...p(0), false), 'bridge');
    }
    assert.ok(d.terrain.pool === 'water' ? n > 20 : n === 0, `${d.id} ${n}`);
  }
});

test('a hero crosses a pool faster over the footbridge than beside it', () => {
  const cross = (over) => {
    const sim = run('s1'), p = sim.players[0], t = sim.terr; let s; for (let i = 1; !s; i++) for (let j = -i; j <= i && !s; j++) if (t.spot(i, j)?.b) s = t.spot(i, j);
    const [axis, line] = s.b, [x, y] = s.d[0]; [p.x, p.y] = axis ? [over ? line : x, y - 60] : [x - 60, over ? line : y]; let n = 0;
    for (; n < 400 && (axis ? p.y < y + 60 : p.x < x + 60); n++) { sim.enemies = []; sim.ebul = []; sim.spawnAcc = 0; sim.setInput(1, axis ? 0 : 1, axis ? 1 : 0); sim.step(); }
    return n;
  };
  const dry = cross(true), wet = cross(false); assert.ok(dry < wet * 0.85, `${dry} ${wet} ticks`);
});

test('a snapshot carries what is gone near the hero (tb), and only then', () => {
  const sim = run('s11'), p = sim.players[0], at = siteOf(sim.terr, 'skulls'); [p.x, p.y] = at; assert.equal(sim.snapshot(1).tb, undefined);
  for (let i = 0; i < TOUGH.skulls; i++) sim.terr.strike(...at);
  assert.deepEqual(sim.snapshot(1).tb, at.map((v) => Math.floor(v / PATCH))); p.x += 400; assert.equal(sim.snapshot(1).tb, undefined);
});

// PIN_FELL: the Rust test the_same_felling_scene_as_js runs the same steps and must fell the same trees and heaps in the same order
const PIN_FELL = [['7ed14b22', 43, 330656106], ['7f30e15e', 1, 40147]];
test('a fight with every kind of weapon beside a wood and a skull heap fells the same in both sims', () => {
  assert.deepEqual([['s4', 'wood'], ['s11', 'skulls']].map(([dun, k]) => {
    const sim = run(dun), p = sim.players[0], [x, y] = siteOf(sim.terr, k); p.x = x - 50; p.y = y;
    p.weapons = ['luk', 'cepice', 'duch', 'kosa', 'poledne', 'hul', 'kotel', 'chaloupka'].map((id) => ({ id, lvl: 3, cd: 0.4, ang: 0 }));
    for (let i = 0; i < 900; i++) {
      sim.setInput(1, i % 80 < 40 ? 0.6 : -0.6, i % 60 < 30 ? 0.3 : -0.3);
      if (i % 15 === 0) sim.ebul.push({ id: sim.nid++, x: p.x + 90, y: p.y + (i / 15) % 7 * 3 - 9, vx: -60, vy: 0, dmg: 3, life: 5, col: 0 });
      while (p.pending.length) sim.choose(1, 0);
      p.hp = p.maxHp; sim.step();
    }
    let h = 7; for (const [a, b] of sim.terr.gone.values()) h = ((h * 31 + a + 1000) * 31 + b + 1000) % 1000000007;
    return [stateHash(sim), sim.terr.gone.size, h];
  }), PIN_FELL);
});

// ---- the client ----
test('the client shows the fall once: the tree tips, the heap bursts, then stumps and bones lie there; with reduced motion nothing moves', () => {
  for (const [dun, k] of [['s4', 'wood'], ['s11', 'skulls']]) {
    const v = new TerrainView(DUNGEON[dun]), at = siteOf(v.t, k), cell = cellOf(at), sim = run(dun), p = sim.players[0]; let n = 0, turns = 0; [p.x, p.y] = at;
    const ctx = { fillStyle: '', globalAlpha: 1, drawImage() { n++; }, fillRect() { n++; }, save() {}, restore() {}, translate() {}, rotate() { turns++; } }, id = (q) => q;
    const frame = (now, o = {}, w = v) => { n = turns = 0; w.draw(ctx, at[0] - 90, at[1] - 90, 180, 180, id, id, now, o); return n; };
    for (let i = 0; i < 20; i++) frame(0);
    const pics = () => [...v.pool(...cell, false).c.ctx.buf].join(), before = pics(), calm = frame(0), made = v.chunks.size, foot = k === 'wood' ? v.pool(...cell, false).trees[3].slice(0, 2) : at;
    for (let i = 0; i < TOUGH[k]; i++) sim.terr.strike(...foot);
    const { tb } = sim.snapshot(1); assert.equal(tb.length, 2); v.fallen(tb, 1000); const f = v.falls.length;
    assert.ok(f >= 1 && v.chunks.size < made, 'its ground is baked again'); assert.equal(v.t.under(...foot), '', 'the predicted walk knows it');
    frame(1200); for (let i = 0; i < 9; i++) frame(1200); assert.ok(frame(1200) > calm + (k === 'wood' ? 0 : 10), k); assert.equal(turns > 0, k === 'wood'); assert.notEqual(pics(), before);
    v.fallen(tb, 1300); assert.equal(v.falls.length, f, 'the same row again does nothing');
    frame(1500); assert.equal(v.falls.length, 0); assert.equal(ctx.globalAlpha, 1); assert.equal(frame(1500), calm, 'nothing more to draw than before');
    const late = new TerrainView(DUNGEON[dun]); late.fallen(tb, 0, true); assert.ok(!late.falls.length && late.t.gone.size, 'it had fallen before I came');
    const still = new TerrainView(DUNGEON[dun]); still.fallen(tb, 0); frame(10, { still: true }, still); assert.equal(still.falls.length, 0);
  }
});

test('the scene hands tb to the ground, and the first snapshot falls quietly', () => {
  const sim = run('s11'), p = sim.players[0], at = siteOf(sim.terr, 'skulls'); [p.x, p.y] = at; const s0 = sim.snapshot(1); for (let i = 0; i < TOUGH.skulls; i++) sim.terr.strike(...at); const s1 = sim.snapshot(1);
  const a = new Scene(DUNGEON.s11, 1, []); a.push(s0, 0); a.push(s1, 50); assert.equal(a.land.falls.length, 1); assert.equal(a.land.t.under(...at), '');
  const b = new Scene(DUNGEON.s11, 1, []); b.push(s1, 0); assert.equal(b.land.falls.length, 0); assert.equal(b.land.t.under(...at), '');
});

test('shots and gems stand out on the planks', () => {
  const v = new TerrainView(DUNGEON.s1); let p, b; for (let i = 1; !b; i++) for (let j = -i; j <= i && !b; j++) { const s = v.t.spot(i, j); if (s?.b) { b = s.b; p = v.makePool(i, j, false); } }
  const s = [0, 0, 0], c = p.c, L = Math.round(b[1] - (b[0] ? p.x : p.y)); let n = 0;
  for (let q = 24; q < 60; q++) for (let o = -5; o < 5; o++) { const [x, y] = b[0] ? [L + o, q] : [q, L + o], i = (y * c.width + x) * 4; if (c.ctx.buf[i + 3] > 200) { n++; for (let e = 0; e < 3; e++) s[e] += c.ctx.buf[i + e] / 255; } }
  const bg = s.map((e) => e / n), hex = (h) => (h.length < 5 ? [1, 2, 3].map((i) => h[i] + h[i]) : [1, 3, 5].map((i) => h.substr(i, 2))).map((e) => parseInt(e, 16) / 255);
  for (const col of [...BULLET_COL, ...PICK_COLS, HAZARD_COL]) { const k = Math.max(...hex(col).map((e, i) => Math.abs(e - bg[i]))); assert.ok(k >= 0.25, `${col} ${k.toFixed(2)}`); }
  assert.ok(contrast('#ffffff', bg) >= 3, `white ${contrast('#ffffff', bg).toFixed(2)}`);
});
