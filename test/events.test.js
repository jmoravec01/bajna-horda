// Map events (shared/events.js, server-rs/src/events.rs): a pure function of (map, tick, place). The Rust twins are in server-rs/src/sim.rs, mod event_tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { Terrain } = await import('../shared/terrain.js');
const E = await import('../shared/events.js');
const { Events, EV_LEN, EV_WARN, HIT, BOLT_CELL, BOLT_R, BOLT_EVERY, BOLT_N, WAVE, WAVES, LANE_SEEN, LANE_GAP, LANE_HALF, RIDE_N, RIDERS, FOG_FAR, STAR_FALL, STAR_R, STAR_NEED } = E;
const { DUNGEONS, DUNGEON, EVENTS, DT } = await import('../shared/data.js');
const { Sim, playerLevelNeed } = await import('../shared/sim.js');
const { newChar } = await import('../shared/meta.js');
const { stateHash } = await import('../shared/replay.js');
const ALL = [...DUNGEONS.single, ...DUNGEONS.multi], KINDS = ['storm', 'rocks', 'hunt', 'moon', 'fog', 'star'];
const evs = (d) => new Events(d, new Terrain(d));
// a run set to the tick `u` of event n of a map (its first stage bosses taken as beaten)
const run = (dun, n, u = 0, heroes = 1) => {
  const sim = new Sim({ seed: 3, dungeonId: dun, players: Array.from({ length: heroes }, (_, i) => newChar(i + 1, 'T', 'bohatyr')) });
  const at = E.EV_AT[DUNGEON[dun].mode][n] * 20;
  sim.tick = at + u - 1; sim.bossN = at < 180 * 20 ? 1 : 2; sim.miniDone = 2; sim.eliteDone = 2; return sim;
};
const foe = (sim, x, y, more = {}) => { const e = sim.spawn(sim.players, 0, false); Object.assign(e, { x, y, hp: 100, maxHp: 100, spd: 0, beh: 'chase', ...more }); return e; };
const nth = (dun, kind) => EVENTS[dun].indexOf(kind);

// PIN_EVENTS: the Rust test the_same_events_as_js folds the same samples
const PIN_EVENTS = 292597560;
test('JS and Rust see the same events: when, which and where', () => {
  let h = 7; const put = (v) => { h = (h * 31 + Math.floor(v * 100 + 0.5)) % 1000000007; if (h < 0) h += 1000000007; };
  for (const d of ALL) {
    const e = evs(d);
    for (let t = 0; t < 24000; t += 37) { const v = e.at(t); put(v ? v.n * 1000 + KINDS.indexOf(v.kind) * 100 + v.u : -1); }
    for (let k = 0; k < 60; k++) {
      const x = (k * 137) % 1511 - 755.3, y = (k * 211) % 1493 - 746.9, n = k % 7, b = e.bolt(n, k % 16, x, y), l = e.lane(n, k % 5), s = e.star(n, x, y);
      put(b ? b[0] : -1); put(b ? b[1] : -1); put(e.across(l, x, y)); put(e.ridden(l, k % 44, x, y) ? 1 : 0); put(s[0]); put(s[1]);
    }
  }
  assert.equal(h, PIN_EVENTS);
});

// PIN_SCENES: the Rust test the_same_event_scenes_as_js runs the same steps and must end in the same states
const SCENES = [['s5', 'storm'], ['s11', 'rocks'], ['s4', 'hunt'], ['s3', 'moon'], ['s11', 'fog'], ['s1', 'star']], PIN_SCENES = ['b404cf12', '0925de99', '466cb99d', '649bac55', '3d0a48c1', 'd5d58df3'];
test('a run through every kind of event ends in the same state in both sims', () => {
  assert.deepEqual(SCENES.map(([dun, kind]) => {
    const n = nth(dun, kind), sim = run(dun, n, -80), p = sim.players[0]; p.x = 40; p.y = 30; let live = 0;
    for (let i = 0; i < 460; i++) {
      const s = sim.evs.star(n, p.x, p.y), to = kind === 'star' && i > 90;
      sim.setInput(1, to ? (s[0] - p.x) / 20 : i % 80 < 40 ? 0.8 : -0.8, to ? (s[1] - p.y) / 20 : i % 60 < 30 ? 0.6 : -0.6);
      while (p.pending.length) sim.choose(1, 0);
      p.hp = Math.max(p.hp, p.maxHp * 0.3); sim.step(); if (sim.evt) live++;
    }
    assert.ok(live >= 379, `${dun} ${kind} ${live}`); if (kind === 'star') assert.equal(p.starN, n);
    return stateHash(sim);
  }), PIN_SCENES);
});

test('the calendar: nothing in the first 60 s, 20 s long, one at a time, one to one and a half minutes apart, never into the time a boss comes', () => {
  for (const d of ALL) {
    const e = evs(d), secs = d.mode === 'single' ? 900 : 1200, starts = []; let last = null;
    for (let t = 0; t < secs * 20; t++) {
      const v = e.at(t); if (v && v.u === 0) starts.push(t / 20);
      if (v) { assert.ok(v.u >= -EV_WARN && v.u < EV_LEN); assert.ok(t >= 60 * 20, d.id); if (last && last.n === v.n) assert.equal(v.u, last.u + 1); else assert.equal(v.u, -EV_WARN, 'announced 3 s ahead'); }
      last = v;
    }
    if (!d.events.length) { assert.equal(starts.length, 0); continue; }
    const gaps = starts.slice(1).map((s, i) => s - starts[i]), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    assert.ok(Math.min(...gaps) >= 40 && mean > 60 && mean < 110, `${d.id} ${gaps}`);
    for (const st of d.stages) assert.ok(!starts.some((s) => st.at > s - 3 && st.at < s + 20), `${d.id} ${st.at}`);
  }
});

test('the theme: no sky under a roof, no twin of the own mechanic, no star behind water or thorns, no event in a raid, at least three kinds on a single map', () => {
  for (const d of ALL) {
    const l = d.events; assert.ok(l.every((k) => KINDS.includes(k)) && new Set(l).size === l.length, d.id);
    if (d.raid) assert.deepEqual(l, [], d.id); else assert.ok(l.length >= (d.mode === 'single' ? 3 : 2), d.id);
    if (['s2', 's11', 's21', 's24', 'm1', 'm4'].includes(d.id)) assert.ok(!l.some((k) => ['storm', 'star', 'moon'].includes(k)), d.id + ' roof');
    if (d.mode === 'multi') assert.ok(!l.some((k) => ['storm', 'rocks', 'star'].includes(k)), d.id + ' would draw a hero off his shrine');
    assert.ok(!(d.mech === 'fog' && l.includes('fog')) && !(d.mech === 'storm' && l.includes('storm')) && !(['flood', 'tide', 'thorns'].includes(d.mech) && l.includes('star')), d.id);
  }
});

test('a boss arena at any time since the announcement calls the event off; a boss before it does not; boss practice has none', () => {
  const live = (arenaAt, practice) => { const sim = run('s5', 0, -EV_WARN - 5); sim.practice = !!practice; let n = 0; for (let i = -EV_WARN - 5; i < EV_LEN + 5; i++) { sim.enemies = []; sim.spawnAcc = -1e9; sim.bossArena = i === arenaAt ? { x: 0, y: 0, R: 400, t0: 0, owner: 1 } : null; sim.players[0].hp = 100; sim.step(); if (sim.evt) n++; } return n; };
  assert.equal(live(null), EV_LEN); assert.equal(live(-EV_WARN - 2), EV_LEN); assert.equal(live(-EV_WARN), 0); assert.equal(live(-3), 0); assert.equal(live(100), 101); assert.equal(live(null, true), 0);
});

test('a bolt stays in its cell and leaves most of the ground free; rocks fall the same way', () => {
  const e = evs(DUNGEON.s5); let n = 0, hit = 0;
  for (let i = -20; i < 20; i++) for (let j = -20; j < 20; j++) for (let s = 0; s < BOLT_N; s++) {
    const b = e.bolt(0, s, (i + 0.5) * BOLT_CELL, (j + 0.5) * BOLT_CELL); n++; if (!b) continue; hit++;
    assert.ok(b[0] - BOLT_R >= i * BOLT_CELL && b[0] + BOLT_R <= (i + 1) * BOLT_CELL && b[1] - BOLT_R >= j * BOLT_CELL && b[1] + BOLT_R <= (j + 1) * BOLT_CELL);
  }
  assert.ok(Math.abs(hit / n - 0.6) < 0.02);
  for (const [dun, kind] of [['s5', 'storm'], ['s11', 'rocks']]) {
    const m = nth(dun, kind); let x = 0, b; const e0 = evs(DUNGEON[dun]); while (!(b = e0.bolt(m, 0, x, 400))) x += BOLT_CELL;
    const sim = run(dun, m, BOLT_EVERY - 1 + e0.lag(m, x, 400)), p = sim.players[0];
    p.weapons = []; p.x = b[0] + BOLT_R - 1; p.y = b[1]; sim.spawnAcc = -1e9; sim.enemies = [];
    const inside = foe(sim, b[0], b[1]), elite = foe(sim, b[0], b[1] + 5, { elite: true }), under = foe(sim, b[0] - 5, b[1], { under: true, st: 9, beh: 'revive' }), out = foe(sim, b[0], b[1] - BOLT_R - 1), hp = p.hp;
    sim.evt = sim.liveEvent(); sim.tick++; sim.evt = sim.liveEvent(); sim.eventStep([p]);
    assert.equal(inside.hp, 100 * (1 - HIT.storm.foe)); assert.equal(elite.hp, 100 * (1 - HIT.storm.big)); assert.equal(under.hp, 100); assert.equal(out.hp, 100);
    assert.ok(Math.abs(p.hp - (hp - p.maxHp * HIT.storm.hero)) < 1e-9, 'a little'); p.hp = 3; sim.eventStep([p]); assert.equal(p.hp, 1, 'it never takes the last hp');
    inside.hp = 10; sim.eventStep([p]); assert.ok(inside.dead); assert.equal(p.kills, 1, 'the kill goes to the nearest hero');
  }
});

test('no two places strike as one: cells keep their own clocks, every strike of each cell falls once and in time', () => {
  const e = evs(DUNGEON.s5), at = new Set(), lands = new Set();
  for (let i = -5; i < 5; i++) for (let j = -5; j < 5; j++) {
    const x = (i + 0.5) * BOLT_CELL, y = (j + 0.5) * BOLT_CELL, ticks = []; let want = 0;
    for (let s = 0; s < BOLT_N; s++) if (e.bolt(0, s, x, y)) want++;
    for (let u = 0; u < EV_LEN; u++) if (e.falls(0, u, x, y)) ticks.push(u);
    assert.equal(ticks.length, want); if (want) at.add(ticks[0] % BOLT_EVERY);
    const t = e.lands(0, i * 300, j * 300); assert.ok(t >= STAR_FALL && t + STAR_NEED < EV_LEN); lands.add(t);
  }
  assert.ok(at.size > 15 && lands.size > 40, `${at.size} ${lands.size}`);
});

test('the hunt: four riders pass every spot of a lane once a wave, nobody beside it, and half a second is enough to step out', () => {
  for (const id of ['s4', 's11', 's16']) {
    const e = evs(DUNGEON[id]);
    for (let s = 0; s < WAVES; s++) for (let k = 0; k < 40; k++) {
      const l = e.lane(0, s), x = k * 53.7 - 900, y = k * 91.3 - 1500; let n = 0; for (let r = 0; r < RIDE_N; r++) if (e.ridden(l, r, x, y)) n++;
      assert.equal(n, Math.abs(e.across(l, x, y)) < LANE_HALF ? RIDERS : 0); assert.ok(Math.abs(l.c * l.c + l.s * l.s - 1) < 1e-12);
    }
  }
  assert.ok(LANE_HALF / 52 < LANE_SEEN * DT * 0.6, 'the plain walk leaves the middle of a lane well before the riders come'); assert.ok(LANE_HALF * 2 / LANE_GAP <= 0.25);
  const n = nth('s4', 'hunt'), sim = run('s4', n, 0), p = sim.players[0], l = sim.evs.lane(n, 0); let y = 0; while (Math.abs(sim.evs.across(l, 0, y)) > 1) y += 0.5;
  p.weapons = []; sim.spawnAcc = -1e9; sim.enemies = []; const e = foe(sim, 0, y, { dmg: 0 }), hp = p.hp; p.x = 0; p.y = y;
  for (let i = 0; i < WAVE; i++) { e.x = 0; e.y = y; p.x = 0; p.y = y; e.kx = e.ky = 0; p.inv = 0; sim.objs = []; sim.step(); }
  assert.ok(Math.abs(e.hp - 100 * (1 - 4 * HIT.hunt.foe)) < 1e-6, `${e.hp}`); assert.ok(hp - p.hp >= p.maxHp * HIT.hunt.hero * 4 - 1e-6);
});

test('blood moon: monsters walk 20 % faster, gems are worth half as much again', () => {
  const n = nth('s6', 'moon'), go = (u) => { const sim = run('s6', n, u), p = sim.players[0]; p.weapons = []; sim.spawnAcc = -1e9; sim.enemies = []; const e = foe(sim, 150, 0, { spd: 20, arch: { fly: true } }); p.level = 30; sim.step(); sim.take(p, { tier: 0, v: 10 }, [p]); return [150 - e.x, p.xp]; };
  const [w, x] = go(-10), [wm, xm] = go(10); assert.ok(Math.abs(wm / w - 1.2) < 1e-9, `${wm / w}`); assert.ok(Math.abs(xm / x - 1.5) < 1e-9);
});

test('fog: an archer beyond 90 px holds his fire, one nearby shoots', () => {
  const n = nth('s11', 'fog'), shots = (u, d) => { const sim = run('s11', n, u), p = sim.players[0]; p.weapons = []; sim.spawnAcc = -1e9; sim.enemies = []; foe(sim, d, 0, { beh: 'shoot', st: 0 }); foe(sim, 0, d + 80, { beh: 'archer', st: 0 }); sim.ebul = []; sim.step(); return sim.ebul.length; };
  assert.equal(shots(-10, 70), 2); assert.equal(shots(10, 70), 1); assert.ok(FOG_FAR === 90);
});

test('a star: one within reach of every place, clear of pools; 3 s beside it, not in one go, heals and pays half a level, once', () => {
  for (const d of ALL.filter((q) => q.events.includes('star'))) {
    const e = evs(d); let bad = 0, far = 0;
    for (let k = 0; k < 200; k++) { const x = (k * 173) % 1999 - 1000, y = (k * 311) % 1999 - 1000, [sx, sy] = e.star(k % 3, x, y); far = Math.max(far, Math.hypot(sx - x, sy - y)); if (e.terr.shore(sx, sy) < STAR_R) bad++; }
    assert.ok(far < 330 && bad < 6, `${d.id} ${far} ${bad}`);
  }
  const n = nth('s1', 'star'), sim = run('s1', n, 0), p = sim.players[0], [x, y] = sim.evs.star(n, 0, 0); p.weapons = []; sim.spawnAcc = -1e9; p.hp = p.maxHp * 0.4; let got = -1;
  for (let i = 0; i < EV_LEN; i++) { sim.enemies = []; p.x = i % 40 < 30 ? x + 10 : x + 60; p.y = y; const s0 = p.starN; sim.step(); if (p.starN !== s0) { assert.equal(got, -1); got = i; assert.ok(Math.abs(p.hp - p.maxHp * 0.65) < 1e-6); assert.ok(Math.abs(p.xp - playerLevelNeed(1) * 0.5 * p.cl.xp) < 1e-6); } }
  let due = sim.evs.lands(n, x, y); for (let c = due % 40 < 30 ? 1 : 0; c < STAR_NEED; ) if (++due % 40 < 30) c++;
  assert.equal(got, due, 'the 10 ticks away are only missing, nothing is lost');
});

test('nothing of it goes over the network, and no rnd is drawn for it', () => {
  const keys = (sim) => [Object.keys(sim.snapshot(1)).sort(), Object.keys(sim.snapshot(1).me).sort(), sim.snapshot(1).p[0].length];
  for (const [dun, kind] of SCENES) {
    const n = nth(dun, kind), sim = run(dun, n, -100), before = keys(sim); sim.spawnAcc = -1e9; sim.enemies = []; sim.players[0].weapons = []; let draws = 0; const r = sim.rnd; sim.rnd = () => { draws++; return r(); };
    sim.players[0].x = sim.players[0].y = 5000;
    for (let i = 0; i < 480; i++) { sim.enemies = []; sim.step(); } if (sim.players[0].starN < 0) assert.equal(draws, 0, kind); assert.deepEqual(keys(sim), before, kind);
  }
});

// ---- the client ----
globalThis.document.documentElement ??= {};
const { EventView, TINT, STAR_COL, air } = await import('../public/js/events-view.js');
const { t, setLang } = await import('../public/js/i18n.js');
const { BULLET_COL, HAZARD_COL } = await import('../public/js/render.js');
const { PICK_COLS } = await import('../public/js/sprites.js');
const { contrast, groundAvg } = await import('../tools/contrast.mjs');
const snapAt = (k, x = 0, y = 0, more = {}) => ({ k, p: [[1, x, y, 100, 100, 0]], ...more });
test('the client sees the same event as the sim from the snapshots alone, says it once, and fills the star with the sim', () => {
  const n = nth('s1', 'star'), sim = run('s1', n, -100), v = new EventView(DUNGEON.s1), p = sim.players[0], [x, y] = sim.evs.star(n, 0, 0); p.weapons = []; sim.spawnAcc = -1e9; let said = 0, got = 0;
  for (let i = 0; i < 500; i++) {
    sim.enemies = []; p.x = x + 8; p.y = y; sim.step(); if (sim.tick % 2) continue;                                // the server sends every second tick
    const w = v.push(sim.snapshot(1), 1); if (w?.say) { said++; assert.equal(v.at(sim.tick).u, -EV_WARN); } if (w?.got) { got++; assert.ok(p.starN === n); }
    assert.equal(!!(v.at(sim.tick)?.u >= 0), !!sim.evt);
  }
  assert.deepEqual([said, got], [1, 1]);
  const at = E.EV_AT.single[0] * 20, w = new EventView(DUNGEON.s5); w.push(snapAt(at - 200, 0, 0, { ar: [0, 0, 1, 0] }), 1); assert.ok(w.at(at)); w.push(snapAt(at - 10, 0, 0, { ar: [0, 0, 1, 0] }), 1); assert.equal(w.at(at), null, 'called off');
  assert.equal(new EventView(DUNGEON.s5, true).at(at), null, 'boss practice');
});

test('drawing is cheap, and stands still with reduced motion: no blinking bolt, no moving lane', () => {
  for (const [dun, kind, us] of [['s5', 'storm', [10, 23.5, 25, 27]], ['s11', 'rocks', [18, 26]], ['s4', 'hunt', [12, 40, 60]], ['s6', 'moon', [100]], ['s2', 'fog', [100]], ['s1', 'star', [20, 80]]]) {
    const ev = new EventView(DUNGEON[dun]), n = nth(dun, kind);
    const frame = (u, now, still, low = false) => { const c = [], ctx = { fillStyle: '', globalAlpha: 1, drawImage: (i, ...a) => c.push(a), fillRect(...a) { c.push([this.fillStyle, this.globalAlpha, ...a]); }, beginPath() {}, rect(...a) { this.fillRect(...a); }, fill() {}, save() {}, restore() {} };
      const v = { camX: -90, camY: -160, W: 180, H: 320, sx: (q) => Math.round(q + 90), sy: (q) => Math.round(q + 160), now, still, low, bright: false }, e = { n, kind, u };
      ev.ground(ctx, e, v); ev.sky(ctx, e, v); ev.fog(ctx, e, v, 90, 160, [0.2, 0.2, 0.2]); ev.guide(ctx, e, v, 0, 0, { l: 8, r: 8, t: 30, b: 30 }); assert.equal(ctx.globalAlpha, 1); return c; };
    for (const u of us) { assert.ok(frame(u, 100, false).length < 500, `${kind} ${u} ${frame(u, 100, false).length}`); assert.deepEqual(frame(u, 100, true), frame(u, 777, true), `${kind} still`); assert.ok(frame(u, 100, false, true).length <= frame(u, 100, false).length); }
    if (kind === 'storm') { ev.ev.lag = () => 0; const top = (u) => Math.max(0, ...frame(u, 0, true).filter((c) => c[0] === '#fff3a0').map((c) => c[1])); assert.ok(top(24) > top(26) && top(26) > top(29) && top(29) > 0, 'a bolt only fades'); }
    assert.ok(!frame(us[0], 0, false).some((c) => /^(#fff|rgba?\(2[0-5]\d,2[0-5]\d)/.test(String(c[0])) && c[4] >= 180 && c[5] >= 320), 'no white screen');
  }
  assert.deepEqual([-60, -20, -10, 0, 200, 390, 400].map(air), [0, 0, 0.5, 1, 1, 0.5, 0]);
});

test('shots, gems and hazards stand out in the air of every event', () => {
  const hex = (h) => (h.length < 5 ? [1, 2, 3].map((i) => h[i] + h[i]) : [1, 3, 5].map((i) => h.substr(i, 2))).map((v) => parseInt(v, 16) / 255);
  for (const d of ALL) for (const k of d.events) {
    const T = TINT[k]; if (!T) continue; const g = groundAvg(d), bg = g.map((v, i) => v * (1 - T[3]) + T[i] / 255 * T[3]);
    for (const c of [...BULLET_COL, ...PICK_COLS, HAZARD_COL, STAR_COL]) { const q = Math.max(...hex(c).map((v, i) => Math.abs(v - bg[i]))); assert.ok(q >= 0.25, `${c} on ${d.id} ${k} ${q.toFixed(2)}`); }
    assert.ok(contrast('#ffffff', bg) >= 3, d.id + k);
  }
});

test('names, hints and the help card: six languages, short', () => {
  const seen = new Set();
  for (const l of ['cs', 'en', 'sk', 'de', 'pl', 'ru']) {
    setLang(l);
    for (const k of KINDS) { const a = t('ev_' + k), b = t(`ev_${k}_d`); assert.ok(a !== 'ev_' + k && a.length <= 16 && b !== `ev_${k}_d` && b.length <= 27, `${l} ${k} ${a} ${b}`); }
    assert.ok(t('ev_soon').length <= 13 && t('ev_star_got').length <= 26 && t('help_ev').length < 16 && t('help_ev_d').length < 150, l); seen.add(t('help_ev_d') + t('ev_storm') + t('ev_star_d'));
  }
  setLang('cs'); assert.equal(seen.size, 6);
});
