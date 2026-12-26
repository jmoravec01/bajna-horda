// The two bosses that use the terrain: Vodník (the last boss of s14) floods, Čert (the last boss of s13) pours lava. shared/sim.js spill, shared/terrain.js spilt.
// The Rust twins are in server-rs/src/sim.rs, mod terrain_boss_tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { Terrain, CELL, BLOCK, SPILL_FROM, SWELL, BREATH, DROWN, SCORCH, BRIDGE_R, LAVA_EVERY } = await import('../shared/terrain.js');
const { DUNGEON, DT, BOSS_MOVES, POOLS } = await import('../shared/data.js');
const { Sim } = await import('../shared/sim.js');
const { newChar } = await import('../shared/meta.js');
const { stateHash, hitSource } = await import('../shared/replay.js');
const { botStep, geared } = await import('../tools/bot.js');
const { TerrainView, groundUnder, terText } = await import('../public/js/terrain-view.js');
globalThis.document.documentElement ??= {};
const { Scene } = await import('../public/js/render.js');
const { t: tr, setLang } = await import('../public/js/i18n.js');
const { bossSprite } = await import('../public/js/bosses.js');

const LAST = [['s14', 'Vodník', 'flood'], ['s13', 'Čert', 'pour']];
const poolOf = (t, min = 0) => { for (let i = 1; ; i++) for (let j = -i; j <= i; j++) { const s = t.spot(i, j); if (s?.k === 'pool' && s.d[0][2] >= min) return s; } };
// the last boss of a map comes to a hero who stands `dx` px west of a pool; only the move given, no helpers, no weapons
const fight = (dun, dx = 60, move = null, cls = 'bohatyr') => {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [newChar(1, 'T', cls)] }), p = sim.players[0], s = poolOf(sim.terr, BRIDGE_R);
  p.x = s.d[0][0] - dx; p.y = s.d[0][1]; sim.startPractice(2); p.weapons = []; sim.step();
  const e = sim.enemies.find((q) => q.boss); sim.enemies = [e];
  if (move) { e.mlist = e.mlist.filter((m) => m[0] === move); e.mt = [4]; }
  return { sim, p, e, s };
};
const quiet = (sim, e) => { sim.enemies = [e]; sim.ebul = []; e.bs = e.bt = 9; e.hp = e.maxHp; sim.players[0].inv = 9; };   // the boss alone, without his ring of bullets and helpers, and a hero whom only the ground can hurt

test('Vodník is the last boss of s14 and Čert the last boss of s13, on maps whose pools are water and lava', () => {
  for (const [id, name, move] of LAST) {
    const b = DUNGEON[id].boss; assert.equal(b.names[2], name); assert.ok(b.moves[2].some((m) => m[0] === move)); assert.ok(bossSprite(b.designs[2]).length === 2);
    for (const other of Object.values(DUNGEON)) for (const [i, st] of other.boss.moves.entries()) if (other.id !== id || i !== 2) assert.ok(!st.some((m) => m[0] === move), `${other.id} ${i}`);
  }
  assert.equal(DUNGEON.s14.terrain.pool, 'water'); assert.equal(DUNGEON.s13.terrain.pool, 'lava');
  for (const l of ['cs', 'en']) { setLang(l); for (const k of ['bm_flood', 'bm_pour', 'ter_flood']) assert.notEqual(tr(k), k, `${l} ${k}`); assert.ok(terText(tr, 'flood').length <= 26); }
});

test('the flood: the pool of the arena swells first, then water comes up under the hero; it spreads, dries up and never exceeds its count', () => {
  const { sim, p, e, s } = fight('s14', 60, 'flood'), T = sim.terr, m = { ...BOSS_MOVES.flood }, [x, y, r] = s.d[0]; let first = null, second = null, most = 0;
  for (let i = 0; i < 20 * 40; i++) {
    quiet(sim, e); p.hp = p.maxHp; sim.step(); most = Math.max(most, T.spill.length);
    if (!first && T.spill.length) { first = T.spill[0]; assert.ok(first.r <= SPILL_FROM + 1, 'it starts small'); assert.deepEqual([first.x, first.y, first.R], [x, y, r * SWELL], 'over the natural pool'); assert.deepEqual(first.b, s.b, 'along its footbridge'); }
    if (first && !second && T.spill.some((q) => q !== first && q.x === p.x)) { second = T.spill.at(-1); assert.equal(second.y, p.y); assert.equal(second.R, m.r); assert.ok(first.r > r, 'the first one has left its banks'); }
    for (const q of T.spill) assert.ok(q.r >= 0 && q.r <= q.R);
  }
  assert.ok(first && second); assert.ok(most >= 2 && most <= m.n, `${most}`); assert.ok(!T.spill.includes(first), 'it dried up');
  sim.bossArena = null; sim.step(); assert.equal(T.spill.length, 0, 'gone with the arena');
});

// what a hero loses who stands still at (x, y) for `secs` with one full pool of the boss over (cx, cy)
const stand = (dun, x, y, cx, cy, R, secs, cls = 'bohatyr') => {
  const { sim, p, e } = fight(dun, 60, null, cls); e.mlist = []; e.mt = []; e.x = sim.bossArena.x + 150; e.freezeUntil = 1e9;
  sim.bossArena.x = x; sim.bossArena.y = y; sim.terr.spill = [{ x: cx, y: cy, r: R, R, t: 5, grow: 4, life: 1e3, b: sim.terr.plank(cx, cy, R, 0) }];
  p.x = x; p.y = y; p.cl = { ...p.cl, regen: 0 }; const hp = p.hp = p.maxHp, log = [];
  for (let i = 1; i <= secs / DT; i++) { quiet(sim, e); sim.hazards = []; const a = p.hp; sim.step(); if (p.hp < a) log.push(i); }
  return { lost: (hp - p.hp) / p.maxHp, log, sim, p };
};
test('deep water drowns after a breath, lava burns at once, a swimmer does not drown, and a footbridge, a hill and a wood stay dry', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
  const w = stand('s14', 0, 0, 0, 0, 44, 3); near(w.lost, DROWN * 4); assert.ok(Math.abs(w.log[0] - BREATH / DT) <= 1, `${w.log}`);
  const l = stand('s13', 0, 0, 0, 0, 20, 3); near(l.lost, SCORCH * Math.floor(3 / LAVA_EVERY - 1e-9) + (l.log.length === 6 ? SCORCH : 0)); assert.ok(l.log[0] <= LAVA_EVERY / DT + 1 && l.log.length >= 5, `${l.log}`);
  assert.equal(stand('s14', 0, 0, 0, 0, 44, 3, 'hastrman').lost, 0, 'Hastrman swims'); assert.ok(stand('s13', 0, 0, 0, 0, 20, 3, 'hastrman').lost > 0, 'nobody swims in lava');
  assert.equal(stand('s14', 0, 22, 0, 0, 44, 3).lost, 0, 'on the footbridge'); assert.equal(stand('s14', 0, 60, 0, 0, 44, 3).lost, 0, 'on the bank');
  for (const id of ['s13', 's14']) {
    const t = new Terrain(DUNGEON[id]); let hill = null, wood = null; for (let x = 330; !hill; x += BLOCK) if (t.level(x, 0) > 0 && !t.under(x, 0)) hill = [x, 0];
    for (let i = 1; !wood; i++) for (let j = -i; j <= i && !wood; j++) { const s = t.spot(i, j); if (s && s.k !== 'pool') wood = s.d[0]; }
    for (const [x, y] of [hill, wood]) { const was = t.under(x, y), v = t.walk(x, y, 0.01, 0); t.spill = [{ x, y: y + 30, r: 60, b: null }]; assert.equal(t.under(x, y), was); assert.equal(t.walk(x, y, 0.01, 0), v); assert.ok(!t.deep(x, y)); }
    const [x, y] = poolOf(t).d[0]; t.spill = [{ x, y, r: 40, b: [0, y] }]; assert.equal(t.under(x, y), 'bridge', 'a footbridge of the risen water lies over the old pool too');
    t.spill = [{ x: 0, y: 0, r: 40, b: null }]; assert.equal(t.under(0, 0), 'pool'); assert.equal(t.walk(0, 0, 0.01, 0), 1 - POOLS[t.cfg.pool].slow); assert.equal(t.under(0, 44), '');
  }
});

test('from the middle of the widest pool a hero walks out before it kills him: a tenth of his life in water, a sixth in lava', () => {
  for (const [dun, R] of [['s14', 38 * SWELL], ['s13', 38 * SWELL]]) {
    const { sim, p, e } = fight(dun); e.mlist = []; e.mt = []; sim.bossArena.x = 0; sim.bossArena.y = 0; p.x = p.y = 0; p.cl = { ...p.cl, regen: 0 }; e.freezeUntil = 1e9; e.x = 0; e.y = -150;
    sim.terr.spill = [{ x: 0, y: 0, r: R, R, t: 5, grow: 4, life: 1e3, b: null }]; const hp = p.hp = p.maxHp; let n = 0;
    while (sim.terr.deep(p.x, p.y) && n++ < 200) { quiet(sim, e); sim.setInput(1, 0.7, 0.7); sim.step(); }
    assert.ok(n < 45 && (hp - p.hp) / p.maxHp <= (dun === 's14' ? 0.1 : 0.17), `${dun} ${n} ticks, ${((hp - p.hp) / p.maxHp).toFixed(3)}`);
  }
});

test('the pour: Čert wakes the cold pool, charges and leaves a streak of lava behind; cold lava alone burns nobody', () => {
  const { sim, p, e, s } = fight('s13', 100, 'pour'), T = sim.terr, [x, y] = s.d[0]; e.x = p.x; e.y = p.y - 120; let woke = false, streak = 0, x0 = null;
  assert.ok(T.pool(x, y) && !T.deep(x, y), 'cold before the move');
  for (let i = 0; i < 20 * 9; i++) { quiet(sim, e); p.hp = p.maxHp; sim.step(); woke ||= T.spill.some((q) => q.x === x && q.y === y); if (T.spill.length > streak) { streak = T.spill.length; x0 ??= [e.x, e.y]; } }
  assert.ok(woke); assert.ok(streak >= 6, `${streak} pools`); const own = T.spill.filter((q) => q.x !== x); const len = Math.hypot(own.at(-1).x - own[0].x, own.at(-1).y - own[0].y);
  assert.ok(len > 80, `a streak of ${len.toFixed(0)} px`); for (let i = 1; i < own.length; i++) assert.ok(Math.hypot(own[i].x - own[i - 1].x, own[i].y - own[i - 1].y) < 2 * own[i].R, 'without gaps');
  assert.ok(T.deep(x, y), 'the woken pool is hot');
});

test('Čert does not heal from his bite (Dracula does)', () => {
  for (const [stage, heals] of [[1, true], [2, false]]) {
    const sim = new Sim({ seed: 7, dungeonId: 's13', players: [newChar(1, 'T', 'bohatyr')] }), p = sim.players[0]; sim.startPractice(stage); p.weapons = []; sim.step();
    const e = sim.enemies.find((q) => q.boss); sim.enemies = [e]; sim.ebul = []; e.hp = e.maxHp / 2; e.ph2 = true; const hp = e.hp; e.x = p.x; e.y = p.y; p.inv = 0; sim.step(); assert.equal(e.hp > hp, heals, `stage ${stage}`);
  }
});

test('a snapshot carries the pools near the hero (fl), and only then; the source of the hit is the water or the lava', () => {
  const { sim, p } = fight('s14'); assert.equal(sim.snapshot(1).fl, undefined);
  sim.terr.spill = [{ x: p.x, y: p.y, r: 20.04, R: 44, t: 1, grow: 4, life: 14, b: [1, p.x + 22] }, { x: p.x + 20, y: p.y, r: 9, R: 9, t: 1, grow: 4, life: 14, b: null }];
  const { fl } = sim.snapshot(1); assert.equal(fl.length, 2); assert.equal(fl[0].length, 5); assert.equal(fl[0][2], 20); assert.equal(fl[1].length, 3);
  p.lavAcc = BREATH; assert.deepEqual(hitSource(sim, p), { hz: 'water' }); p.x += 900; assert.equal(sim.snapshot(1).fl, undefined);
});

// PIN_SPILL: the Rust test the_same_terrain_bosses_as_js runs the same steps: [state hash, a fold of every fl row]
const PIN_SPILL = [['s14', '6266e81d', 571113408], ['s13', 'e9ad0949', 265513038]];
test('the fights with Vodník and Čert are the same in both sims', () => {
  assert.deepEqual(['s14', 's13'].map((dun) => {
    const sim = new Sim({ seed: 11, dungeonId: dun, players: [newChar(1, 'T', 'bohatyr')] }), p = sim.players[0], c = poolOf(sim.terr).d[0]; p.x = c[0] - 60; p.y = c[1]; p.inv = 9; sim.startPractice(2);
    let h = 7;
    for (let i = 0; i < 20 * 45; i++) {
      sim.setInput(1, i % 160 < 80 ? 0.7 : -0.7, i % 100 < 50 ? 0.5 : -0.5); while (p.pending.length) sim.choose(1, 0);
      for (const e of sim.enemies) if (e.boss) e.hp = Math.max(e.hp, e.maxHp * 0.3);
      sim.step(); if (i % 10 === 0) for (const row of sim.snapshot(1).fl || []) for (const v of row) h = (h * 31 + Math.round(v * 10) + 100000) % 1000000007;
      p.hp = p.maxHp; p.inv = 9;
    }
    return [dun, stateHash(sim), h];
  }), PIN_SPILL);
});

test('the bot walks out of the pools and does not get stuck between them', () => {
  for (const [dun] of LAST) for (const cls of ['bohatyr', 'perun', 'golem']) {
    const sim = new Sim({ seed: 3, dungeonId: dun, players: [geared(cls, 100, 1, dun)] }), p = sim.players[0], c = poolOf(sim.terr).d[0], q = []; p.x = c[0] - 60; p.y = c[1]; sim.startPractice(2); let deep = 0, n = 0, still = 0, run = 0;
    for (let i = 0; i < 20 * 60; i++) {
      botStep(sim, p); sim.step(); p.hp = p.maxHp; for (const e of sim.enemies) if (e.boss) e.hp = Math.max(e.hp, e.maxHp * 0.3);
      if (sim.terr.spill.length) { n++; if (sim.terr.deep(p.x, p.y)) deep++; }
      q.push([p.x, p.y]); if (q.length > 60) q.shift(); run = q.length === 60 && Math.hypot(p.x - q[0][0], p.y - q[0][1]) < 6 ? run + 1 : 0; still = Math.max(still, run);
    }
    assert.ok(n > 400 && deep / n < 0.25, `${dun} ${cls} in the pools ${(deep / n * 100).toFixed(1)} %`); assert.ok(still * DT < 5, `${dun} ${cls} stands still ${still * DT} s`);
  }
});

// ---- the client ----
test('the client paints the pools its Terrain counts, names them in the badge and forgets them with the snapshot', () => {
  for (const [dun, badge] of [['s14', 'flood'], ['s13', 'lava']]) {
    const { sim, p, s } = fight(dun, 60), [x, y, r] = s.d[0]; sim.terr.spill = [{ x, y, r: r * SWELL, R: r * SWELL, t: 5, grow: 4, life: 14, b: s.b || null }, { x: x - 60, y, r: 44, R: 44, t: 5, grow: 4, life: 14, b: sim.terr.plank(x - 60, y, 44, 1) }];
    const sc = new Scene(DUNGEON[dun], 1, []); sc.push(sim.snapshot(1), 0); const v = sc.land; assert.equal(v.t.spill.length, 2, 'the predicted walk knows them');
    assert.equal(groundUnder(v.t, p.x - 6, y - 10, true), badge); if (dun === 's14') assert.equal(groundUnder(v.t, x - 60 + 22, y, true), 'bridge');
    let wet = 0, wrong = 0;
    for (const q of v.t.spill) { const pic = v.makeSpill(q, v.t.spill), W = pic.c.width; for (let j = 0; j < W; j += BLOCK) for (let i = 0; i < W; i += BLOCK) {
      const X = pic.x + i + 2, Y = pic.y + j + 2; if (Math.hypot(X - q.x, Y - q.y) >= q.r - 0.2) continue; const on = pic.c.ctx.buf[((j + 1) * W + i + 1) * 4 + 3] > 200, k = v.t.under(X, Y);
      if (k === 'pool') { wet++; if (!on) wrong++; } else if (k !== 'bridge' && on && ![-BLOCK, BLOCK].some((o) => v.t.under(X + o, Y) === 'bridge' || v.t.under(X, Y + o) === 'bridge')) wrong++;   // a footbridge reaches one block onto the bank
    } }
    assert.ok(wet > 300); assert.equal(wrong, 0, `${dun} ${wrong} of ${wet}`);
    let n = 0; const ctx = { fillStyle: '', globalAlpha: 1, drawImage() { n++; }, fillRect() {} }, id = (q) => q, frame = () => { n = 0; v.draw(ctx, x - 90, y - 90, 180, 180, id, id, 500, { cold: true }); return n; };
    for (let i = 0; i < 30; i++) frame(); const full = frame(), made = v.spills.size; frame(); assert.equal(v.spills.size, made, 'painted once');
    sim.terr.spill = []; sc.push(sim.snapshot(1), 50); assert.equal(v.t.spill.length, 0); assert.equal(frame(), full - 2);
  }
});
