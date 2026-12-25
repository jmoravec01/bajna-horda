// Roads and sites (woods, skull heaps, springs, stone circles, witch rings, holy ground) and the bone pits: shared/terrain.js, server-rs/src/terrain.rs.
// The Rust twins are in server-rs/src/sim.rs, mod terrain_bonus_tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { Terrain, CELL, SHORE, ROAD_FAST, COVER_SLOW, SPRING_TO, SPRING_HEAL, CIRCLE_DMG, RING_XP, HOLY_FOE } = await import('../shared/terrain.js');
const { DUNGEONS, DUNGEON, DT, SITES, ROADS, TERRAIN, ARCH } = await import('../shared/data.js');
const { Sim, THORNS, THORN_HURT, GATES } = await import('../shared/sim.js');
const { newChar } = await import('../shared/meta.js');
const { stateHash } = await import('../shared/replay.js');
const { TerrainView, HELP_KINDS, terText, groundUnder } = await import('../public/js/terrain-view.js');
const { roadCols } = await import('../public/js/terrain-sites.js');
const { miniDots, MM_COL } = await import('../public/js/minimap.js');
globalThis.document.documentElement ??= {};
const { t: tr, setLang } = await import('../public/js/i18n.js');
const { PICK_COLS } = await import('../public/js/sprites.js');
const { BULLET_COL, HAZARD_COL } = await import('../public/js/render.js');
const { contrast } = await import('../tools/contrast.mjs');
const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
const run = (dun, n = 1) => new Sim({ seed: 3, dungeonId: dun, players: Array.from({ length: n }, (_, i) => newChar(i + 1, 'T', 'bohatyr')) });
// the middle of the first site of a kind (the scan of site_of in the Rust tests), and the first road block east of the start
const siteOf = (t, k) => { for (let i = 1; ; i++) for (let j = -i; j <= i; j++) { const s = t.spot(i, j); if (s?.k === k) return s.d[0].slice(0, 2); } };
const roadOf = (t) => { for (let r = 210; ; r += 4) for (let q = -r; q <= r; q += 4) if (t.road(r, q) && t.level(r, q) === 0 && t.level(r + 16, q) === 0 && t.level(r - 16, q) === 0) return [r, q]; };

test('every map: the sites of its theme, one thing per cell, clear of the start, the roads, the thorns and the gates', () => {
  for (const d of ALL) {
    const t = new Terrain(d), seen = new Set(), c = d.terrain;
    assert.ok(c.n + c.sites.reduce((a, s) => a + s[1], 0) <= 1, d.id + ' shares');
    for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) {
      const s = t.spot(i, j); if (!s) continue; seen.add(s.k);
      for (const [x, y, r] of s.d) {                      // like the pools: a free way of 22 px on every side, so nothing walls a hero in
        assert.ok(x - r >= i * CELL + SHORE - 0.1 && x + r <= (i + 1) * CELL - SHORE + 0.1 && y - r >= j * CELL + SHORE - 0.1 && y + r <= (j + 1) * CELL - SHORE + 0.1, d.id);
        if (s.k !== 'pool') assert.ok(Math.hypot(x, y) - r >= c.clear, d.id + ' start');
        if (s.k !== 'pool' && d.mech === 'thorns') assert.ok(THORNS.every(([a, b]) => Math.hypot(a - x, b - y) >= r + THORN_HURT), 'thorns');
        if (s.k !== 'pool' && d.mech === 'gates') assert.ok(GATES.every(([a, b]) => Math.hypot(a - x, b - y) >= r + 14), 'gates');
      }
    }
    assert.deepEqual([...seen].sort(), ['pool', ...Object.keys(SITES[d.id])].sort(), d.id);
    let road = 0, n = 0;
    for (let x = -900; x < 900; x += 6) for (let y = -900; y < 900; y += 6) { n++; if (!t.road(x, y)) continue; road++; assert.equal(t.under(x, y), '', `${d.id} a road on a pool or a site at ${x},${y}`); assert.ok(Math.hypot(x, y) > c.clear - 6); }
    assert.ok(ROADS.includes(d.id) ? road / n > 0.04 && road / n < 0.1 : road === 0, `${d.id} roads ${(road / n).toFixed(3)}`);
  }
});

test('the theme: no road or wood in lava, glacier, cave and mine; the bone maps have pits and skulls', () => {
  for (const d of ALL) if (['s3', 's13', 's18', 's24', 's28', 'm1', 'm3', 'm4', 'r5'].includes(d.id)) assert.ok(!d.terrain.road && !SITES[d.id].wood, d.id);
  for (const id of ['s2', 's11', 'r1']) assert.ok(TERRAIN[id][0] === 'bones' && SITES[id].skulls && !SITES[id].wood, id);
  assert.ok(SITES.s2.holy && SITES.s11.holy);
});

test('the rare sites can be found: the nearest of each kind is within 820 px of the start, and a walk of one phone screen meets one often enough', () => {
  for (const d of ALL) {
    const t = new Terrain(d), all = [];
    for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) { const s = t.spot(i, j); if (s && ['spring', 'circle', 'ring', 'holy'].includes(s.k)) all.push([s.k, ...s.d[0]]); }
    for (const k of Object.keys(SITES[d.id])) if (!['wood', 'skulls'].includes(k)) assert.ok(Math.min(...all.filter((s) => s[0] === k).map((s) => Math.hypot(s[1], s[2]))) < 820, `${d.id} ${k}`);
  }
});

test('a road is 20 % faster for a hero only; cover slows him 10 %; a bone pit holds a monster twice as hard', () => {
  const t = new Terrain(DUNGEON.s1), [rx, ry] = roadOf(t), [wx, wy] = siteOf(t, 'wood');
  assert.equal(t.walk(rx, ry, 0.01, 0), ROAD_FAST); assert.equal(t.walk(rx, ry, 0.01, 0, true), 1);
  assert.equal(t.walk(wx, wy, 0.01, 0), 1 - COVER_SLOW); assert.equal(t.walk(wx, wy, 0.01, 0, true), 1);
  const b = new Terrain(DUNGEON.s11), [sx, sy] = siteOf(b, 'skulls'), [px, py] = siteOf(b, 'pool');
  assert.equal(b.walk(sx, sy, 0.01, 0), 1 - COVER_SLOW);
  assert.equal(b.walk(px, py, 0.01, 0), 0.7); assert.equal(b.walk(px, py, 0.01, 0, true), 0.4);
  // whole steps: the pit under a walking monster, a flier and a boss, and under the hero
  const step = (tweak) => { const sim = run('s11'), p = sim.players[0]; p.x = px + 100; p.y = py; const e = sim.spawn([p], 0, false); Object.assign(e, { x: px, y: py, beh: 'chase', spd: 20 }); tweak(e); sim.updateEnemies(1, [p]); return e.x - px; };
  const fly = step((e) => { e.arch = { ...e.arch, fly: true }; });
  assert.ok(Math.abs(step(() => {}) / fly - 0.4) < 1e-9); assert.equal(step((e) => { e.boss = true; }), fly);
  const sim = run('s11'), p = sim.players[0]; p.x = px; p.y = py; sim.setInput(1, 1, 0); sim.step(); assert.ok(Math.abs(p.x - px - p.spd * 0.7 * DT) < 1e-9);
});

// a hero alone at (x, y) for `secs`; the ground may only change what it should
const stand = (sim, x, y, secs, more = () => {}) => { const p = sim.players[0]; let hits = 0; for (let i = 0; i < Math.round(secs / DT); i++) { p.x = x; p.y = y; sim.enemies = []; sim.ebul = []; sim.spawnAcc = 0; more(sim); sim.step(); hits += sim.ev.filter((v) => v[0] === 'u').length; } return hits; };

test('trees and skulls stop a shot that flies in, not one fired from inside; without them it hits', () => {
  for (const [dun, k] of [['s4', 'wood'], ['s11', 'skulls']]) {
    const shoot = (from, to, at) => {                     // a bullet along the x axis through the middle of the site; how many ticks it lived and whether it hit
      const sim = run(dun), p = sim.players[0], [x, y] = siteOf(sim.terr, k); p.x = x + at; p.y = y; p.weapons = [];
      sim.ebul = [{ id: 9e6, x: x + from, y, vx: Math.sign(to - from) * 60, vy: 0, dmg: 5, life: 5, col: 0 }]; const hp = p.hp; let n = 0;
      for (; n < 90 && sim.ebul.some((b) => b.id === 9e6); n++) { sim.enemies = []; sim.updateEnemies(1, [p]); } return [n, p.hp < hp];
    };
    const [n, hit] = shoot(-130, 130, 110); assert.ok(!hit && n < 45, `${dun} stopped after ${n}`);
    assert.ok(!shoot(-130, 130, 0)[1], 'the hero inside is covered too');
    assert.ok(shoot(0, 130, 110)[1], 'a shot fired from inside flies out');
    assert.ok(shoot(-130, -200, -190)[1], 'open ground');
  }
});

test('a spring heals slowly and only up to half of max hp', () => {
  const sim = run('s1'), p = sim.players[0], [x, y] = siteOf(sim.terr, 'spring');
  p.hp = p.maxHp * 0.2; stand(sim, x, y, 4); assert.ok(Math.abs(p.hp - p.maxHp * (0.2 + 4 * SPRING_HEAL)) < 1e-6);
  stand(sim, x, y, 30); assert.equal(p.hp, p.maxHp * SPRING_TO);
  p.hp = p.maxHp * 0.8; stand(sim, x, y, 2); assert.equal(p.hp, p.maxHp * 0.8, 'more than half: nothing, and nothing taken');
});

test('camping in a spring does not save a hero who stands still', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const sim = new Sim({ seed, dungeonId: 's1', players: [newChar(1, 'T', 'bohatyr')] }), p = sim.players[0], [x, y] = siteOf(sim.terr, 'spring');
    while (!sim.over && sim.tick * DT < 300) { p.x = x; p.y = y; while (p.pending.length) sim.choose(1, 0); sim.step(); }
    assert.ok(sim.over && !sim.over.cleared, `seed ${seed}`);
  }
});

test('a stone circle: +20 % damage while inside; a witch ring: +30 % xp for the one who picks up', () => {
  const sim = run('s4', 2), [p, q] = sim.players, at = (k) => { const [x, y] = siteOf(sim.terr, k); p.x = x; p.y = y; q.x = x + 100; q.y = y; sim.enemies = []; sim.step(); return sim.dmgMul(p); };
  const wood = at('wood'), circle = at('circle'); assert.equal(p.site, 'circle'); assert.ok(Math.abs(circle / wood - CIRCLE_DMG) < 1e-12); assert.equal(sim.dmgMul(q), wood);
  const xp = (tier, v) => { p.xp = q.xp = 0; p.level = q.level = 30; sim.take(p, { tier, v }, [p, q]); return [p.xp, q.xp]; };
  const [a0, b0] = xp(0, 10); assert.equal(b0, a0 / 2); at('ring'); const [a, b] = xp(0, 10); assert.ok(Math.abs(a - a0 * RING_XP) < 1e-9); assert.equal(b, b0, 'a partner outside gets his usual half');
  const c0 = p.coins; sim.take(p, { tier: 3, v: 10 }, [p, q]); const c1 = p.coins - c0; at('wood'); const c2 = p.coins; sim.take(p, { tier: 3, v: 10 }, [p, q]); assert.equal(p.coins - c2, c1, 'coins do not change');
});

test('holy ground burns the undead in it like lava and pays the nearest hero; never a hero, the living, a boss, a flier, a burrowed one, never in a boss arena', () => {
  assert.ok(ARCH.skel.undead && ARCH.kostlivec_lucistnik.undead && ARCH.rakev.undead && ARCH.mumie.undead && ARCH.revenant.undead && !ARCH.ogre.undead);
  const burn = (kid, more = {}, arena = false) => {
    const sim = run('s11', 2), [x, y] = siteOf(sim.terr, 'holy'), [a, b] = sim.players; a.x = x + 200; b.x = x + 90; a.y = b.y = y; a.weapons = []; b.weapons = [];
    const e = sim.spawn(sim.players, 0, false); sim.enemies = [e]; Object.assign(e, { x, y, hp: 100, maxHp: 100, arch: ARCH[kid], ...more }); if (arena) sim.bossArena = { x, y, R: 400, t0: 0, owner: 1 };
    let n = 0; for (; n < 300 && !e.dead; n++) { sim.tick++; if (sim.bossArena) sim.arenaHurt(sim.players); else sim.lavaHurt(sim.players); } return { hp: e.hp, n, kills: [a.kills, b.kills], xp: sim.picks.length };
  };
  const r = burn('skel'); assert.ok(r.n > 240 && r.n <= 250, `${r.n} ticks at ${HOLY_FOE} a half second`); assert.deepEqual(r.kills, [0, 1]); assert.ok(r.xp > 0);
  for (const [w, x] of [['the living', burn('ogre')], ['a boss', burn('skel', { boss: true })], ['a flier', burn('ghost', { arch: { fly: true, undead: true } })], ['burrowed', burn('skel', { under: true })], ['arena', burn('skel', {}, true)]]) assert.equal(x.hp, 100, w);
  const sim = run('s11'), p = sim.players[0], [x, y] = siteOf(sim.terr, 'holy'), [bx, by] = siteOf(sim.terr, 'pool'), hp = p.hp;
  assert.equal(stand(sim, x, y, 2) + stand(sim, bx, by, 2), 0); assert.equal(p.hp, hp);
  for (const [dun, k, want] of [['s11', 'holy', 96], ['s1', 'wood', 100]]) {      // a whole step runs it
    const s = run(dun), h = s.players[0], [ex, ey] = siteOf(s.terr, k); h.weapons = []; h.x = ex + 200; h.y = ey; s.enemies = [];
    const e = s.spawn([h], 0, false); Object.assign(e, { hp: 100, maxHp: 100, spd: 0, arch: ARCH.skel, beh: 'chase' }); for (let i = 0; i < 10; i++) { e.x = ex; e.y = ey; s.step(); } assert.equal(e.hp, want, dun);
  }
});

test('nothing of it goes over the network', () => {
  const sim = run('s4'), [x, y] = siteOf(sim.terr, 'circle'), keys = Object.keys(sim.snapshot(1)).sort(), me = Object.keys(sim.snapshot(1).me).sort();
  stand(sim, x, y, 1); const s = sim.snapshot(1); assert.deepEqual(Object.keys(s).sort(), keys); assert.deepEqual(Object.keys(s.me).sort(), me); assert.equal(s.p[0].length, 9);
});

// PIN_MORE: the Rust test the_same_sites_scene_as_js runs the same steps and must end in the same states
const PIN_MORE = ['1bb4164f', '17bc4f41'];
const SCENES = [['s4', ['wood', 'spring', 'circle', 'ring', 'road']], ['s11', ['skulls', 'holy', 'pool']]];
test('a run through every site ends in the same state in both sims', () => {
  assert.deepEqual(SCENES.map(([dun, kinds]) => {
    const sim = run(dun), p = sim.players[0], seen = new Set(); p.weapons = ['luk', 'kyj', 'blesk'].map((id) => ({ id, lvl: 3, cd: 0.4, ang: 0 }));
    for (const k of kinds) {
      const [x, y] = k === 'road' ? roadOf(sim.terr) : siteOf(sim.terr, k); p.x = x - 30; p.y = y; p.hp = p.maxHp * 0.3;
      for (let i = 0; i < 240; i++) {
        sim.setInput(1, i % 80 < 40 ? 0.8 : -0.8, i % 60 < 30 ? 0.2 : -0.2);
        if (i % 10 === 0) { sim.ebul.push({ id: sim.nid++, x: p.x + 90, y: p.y + (i / 10) % 7 * 3 - 9, vx: -60, vy: 0, dmg: 3, life: 5, col: 0 }); sim.drop(p.x + 12, p.y, 0, 2); }
        while (p.pending.length) sim.choose(1, 0);
        p.hp = Math.max(p.hp, p.maxHp * 0.3); sim.step(); seen.add(p.site || (sim.terr.road(p.x, p.y) ? 'road' : ''));
      }
    }
    for (const k of kinds) assert.ok(k === 'pool' || seen.has(k), `${dun} ${k}`);
    return stateHash(sim);
  }), PIN_MORE);
});

// ---- the client ----
const pic = (v, k) => { for (let i = 1; ; i++) for (let j = -i; j <= i; j++) if (v.t.spot(i, j)?.k === k) return v.makePool(i, j, false); };
test('every site has a picture that stays inside its cell, and stands still with reduced motion', () => {
  for (const [dun, kinds] of [['s4', ['wood', 'spring', 'circle', 'ring']], ['s11', ['skulls', 'holy', 'pool']]]) for (const k of kinds) {
    const v = new TerrainView(DUNGEON[dun]), p = pic(v, k); let n = 0;
    for (let i = 3; i < p.c.ctx.buf.length; i += 4) if (p.c.ctx.buf[i]) n++;
    assert.ok(n > p.c.width * p.c.height * 0.3, `${k} painted`); assert.ok(p.c.width <= CELL - 24 && p.c.height <= CELL - 24, k);
    const frame = (now, o) => { const calls = [], ctx = { fillStyle: '', globalAlpha: 1, drawImage: (...a) => calls.push(a.slice(1)), fillRect: (...a) => calls.push(a) }; v.draw(ctx, p.x - 20, p.y - 20, 200, 200, (x) => x, (y) => y, now, o); return calls; };
    for (let i = 0; i < 20; i++) frame(0, {});
    assert.deepEqual(frame(100, { still: true }), frame(1450, { still: true }), k + ' still');
    if (!['wood', 'skulls'].includes(k)) assert.notDeepEqual(frame(100, {}), frame(1450, {}), k + ' moves');
    assert.ok(frame(700, {}).length < 160, k + ' is cheap');
    if (k === 'pool') assert.ok(frame(0, { still: true }).length > 5, 'the hands show with reduced motion');
  }
});

test('shots, gems and hazards stand out on every site and road', () => {
  const hex = (h) => (h.length < 5 ? [1, 2, 3].map((i) => h[i] + h[i]) : [1, 3, 5].map((i) => h.substr(i, 2))).map((v) => parseInt(v, 16) / 255);
  const check = (bg, what) => { for (const c of [...BULLET_COL, ...PICK_COLS, HAZARD_COL]) { const k = Math.max(...hex(c).map((v, i) => Math.abs(v - bg[i]))); assert.ok(k >= 0.25, `${c} on ${what}: ${k.toFixed(2)}`); } const w = contrast('#ffffff', bg); assert.ok(w >= 3, `white on ${what}: ${w.toFixed(2)}`); };
  for (const [dun, k] of [['s4', 'wood'], ['s9', 'wood'], ['s1', 'spring'], ['s2', 'skulls'], ['s11', 'holy'], ['s11', 'pool']]) {
    const b = pic(new TerrainView(DUNGEON[dun]), k).c.ctx.buf, s = [0, 0, 0]; let n = 0;
    for (let i = 0; i < b.length; i += 4) if (b[i + 3] > 200) { n++; for (let q = 0; q < 3; q++) s[q] += b[i + q] / 255; }
    check(s.map((v) => v / n), `${dun} ${k}`);
  }
  for (const id of ROADS) check(roadCols(DUNGEON[id]).base.match(/\d+/g).map((v) => v / 255), id + ' road');
});

test('the badge names every site and road, and the help card has a short line for each in six languages', () => {
  const t = new Terrain(DUNGEON.s4), b = new Terrain(DUNGEON.s11);
  for (const k of ['wood', 'spring', 'circle', 'ring']) assert.equal(groundUnder(t, ...siteOf(t, k), true), k);
  assert.equal(groundUnder(t, ...roadOf(t), false), 'road');
  for (const [k, want] of [['skulls', 'skulls'], ['holy', 'holy'], ['pool', 'bones']]) assert.equal(groundUnder(b, ...siteOf(b, k), false), want);
  assert.equal(groundUnder(b, ...siteOf(b, 'holy'), true), '', 'the candles are out while a boss arena stands');
  let both = 0; for (let x = -900; x < 900; x += 12) for (let y = -900; y < 900; y += 12) if (groundUnder(t, x, y, false) === 'hillroad') { both++; assert.ok(t.road(x, y) && t.level(x, y) > 0); } assert.ok(both);
  const seen = new Set();
  for (const l of ['cs', 'en', 'sk', 'de', 'pl', 'ru']) {
    setLang(l);
    for (const k of [...HELP_KINDS, 'hillroad']) { const s = terText(tr, k); assert.ok(!s.includes('ter_') && !/[{}]|undefined/.test(s) && s.length <= 26, `${l} ${k} ${s}`); }
    seen.add(HELP_KINDS.map((k) => terText(tr, k)).join());
  }
  setLang('cs'); assert.equal(seen.size, 6); assert.equal(terText(tr, 'road'), 'Cesta: rychlost +20 %'); assert.equal(terText(tr, 'bones'), 'Kosti: ty −30, oni −60 %');
});

test('the minimap marks the springs, stone circles and witch rings, under everything else', () => {
  const v = new TerrainView(DUNGEON.s4), m = v.marks(0, 0), c = { p: [[1, 0, 0]] };
  assert.deepEqual([...new Set(m.map((s) => s[2]))].sort(), ['circle', 'ring', 'spring']); assert.equal(v.marks(50, 60), m, 'made once per cell'); assert.notEqual(v.marks(-50, 0), m);
  const d = miniDots(c, 0, 0, 1, false, m); assert.ok(['spring', 'circle', 'ring'].every((k) => d.some((q) => q.col === MM_COL[k] && q.s === 3))); assert.equal(d.at(-1).col, MM_COL.me);
  assert.equal(miniDots(c, 0, 0, 1).length, 1);
});
