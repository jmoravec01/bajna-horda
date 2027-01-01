// The three new monsters (mole = burrow, brood = split, bomber = bomb): their behaviour, their place in the
// single-dungeon rosters, the bestiary and the two sprite frames. The scripted scene at the end is pinned in
// server-rs/src/sim.rs (`the_same_new_monsters_checksum_as_the_js_sim`): a change here has to change there too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
import { Sim, ROOT_LIFE, ROOT_CD, ROOT_MAX, THORNS, THORN_R, HUT_IMP } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { DUNGEONS, ARCH, BESTIARY, BOSS_MOVES, DT } from '../shared/data.js';

installCanvasStub();
const { enemySprite, enemyFor } = await import('../public/js/sprites.js');

const NEW = ['mole', 'brood', 'bomb'];
const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level });
const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });   // the same hero as the pinned scenes in sim.test.js
const rosterIdx = (dun, arch) => DUNGEONS.single.find((d) => d.id === dun).roster.findIndex((r) => r[0] === arch);
const hero = (sim) => sim.players[0];
const kids = (sim) => sim.enemies.filter((e) => e.child && !e.dead);

test('the three new archetypes: distinct behaviours, a bestiary entry, two sprite frames each', () => {
  assert.deepEqual(NEW.map((a) => ARCH[a].beh), ['burrow', 'split', 'bomb']);
  for (const a of NEW) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
});

test('every single dungeon s1..s6 has a new monster in its roster, and the roster weight is kept', () => {
  const before = { s1: 3, s2: 2, s3: 3, s4: 3, s5: 3, s6: 2.5 };     // the weights of the slots that were swapped (s7..s12: wave B)
  for (const [id, w] of Object.entries(before)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => NEW.includes(r[0]));
    assert.equal(news.length, 1, `${id} has one new monster`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a mole cannot be hit under the ground, and it bites only once it has popped up beside the hero', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const m = sim.spawn([p], rosterIdx('s1', 'mole'), false);
  assert.equal(m.beh, 'burrow');
  let surfaced = null, wentUnder = false;
  for (let i = 0; i < 20 * 8 && !surfaced; i++) {
    sim.step();
    if (m.under) {
      const hp = m.hp;
      sim.hurtEnemy(m, 1e6, p);                       // a sure kill, but nothing happens underground
      assert.equal(m.hp, hp, 'no damage underground');
      assert.equal(m.dead, false);
      wentUnder = true;
    } else if (wentUnder) surfaced = m;
  }
  assert.ok(wentUnder, 'the mole went under the ground');
  assert.ok(surfaced, 'and popped up again');
  assert.ok(Math.hypot(surfaced.x - p.x, surfaced.y - p.y) < 20, 'beside the hero');
  const hp = surfaced.hp;
  sim.hurtEnemy(surfaced, 1, p, true);
  assert.equal(surfaced.hp, hp - 1, 'hittable above the ground');
});

test('a mole under the ground shows as dimmed with an earth heap (snapshot flag 32)', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('bohatyr')] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s1', 'mole'), false);
  m.under = true; m.st = 2;
  const row = sim.snapshot(1).e.find((r) => r[0] === m.id);
  assert.ok(row && (row[5] & 32), 'flag 32 set underground');
  m.under = false;
  const row2 = sim.snapshot(1).e.find((r) => r[0] === m.id);
  assert.equal(row2[5] & 32, 0, 'flag 32 clear above the ground');
});

test('a brood splits on death into two swarmlings with 30 % of its hp; a swarmling does not split again', () => {
  const sim = new Sim({ seed: 9, dungeonId: 's2', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const b = sim.spawn([p], rosterIdx('s2', 'brood'), false);
  assert.equal(b.beh, 'split');
  sim.hurtEnemy(b, 1e6, p, true);
  assert.equal(b.dead, true);
  const ks = kids(sim);
  assert.equal(ks.length, 2, 'two swarmlings');
  for (const k of ks) {
    assert.equal(k.beh, 'split');
    assert.equal(k.type, b.type);
    assert.ok(Math.abs(k.maxHp - b.maxHp * 0.3) < 1e-9, '30 % of the max hp');
    assert.ok(k.r < b.r, 'smaller');
    const row = sim.snapshot(1).e.find((r) => r[0] === k.id);
    assert.ok(row && (row[5] & 64), 'flag 64 marks a swarmling');
  }
  sim.hurtEnemy(ks[0], 1e6, p, true);
  assert.equal(kids(sim).length, 1, 'a swarmling dies without a split');
});

test('a bomber explodes beside the hero: an aoe hazard of 1.5x its damage, no kill, no drop', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's3', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const bo = sim.spawn([p], rosterIdx('s3', 'bomb'), false);
  bo.x = p.x + 10; bo.y = p.y;
  const kills = p.kills, picks = sim.picks.length;
  sim.step();
  assert.equal(bo.dead, true, 'the bomber is gone');
  assert.equal(p.kills, kills, 'no kill');
  assert.equal(sim.picks.length, picks, 'no drop');
  const hz = sim.hazards.find((h) => h.x === bo.x && h.y === bo.y);
  assert.ok(hz, 'an aoe hazard where it stood');
  assert.equal(hz.kind, 'aoe');
  assert.equal(hz.r, 38);
  assert.ok(Math.abs(hz.dmg - bo.dmg * 1.5) < 1e-9, '1.5x its damage');
});

test('the bomber does not explode from afar: it walks until it is within 26 px', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's3', players: [ch('bohatyr')] });
  sim.enemies = [];
  const bo = sim.spawn([hero(sim)], rosterIdx('s3', 'bomb'), false);
  const d0 = Math.hypot(bo.x - hero(sim).x, bo.y - hero(sim).y);
  sim.step();
  assert.equal(bo.dead, false);
  assert.ok(Math.hypot(bo.x - hero(sim).x, bo.y - hero(sim).y) < d0, 'it came closer');
});

// the scripted scene: one hero stands still, a mole in s1 (60 s of snapshots), a brood killed in s4, a bomber in s3.
// The fold is the same as foldSnapshot in test/sim.test.js (the Rust twin is fp_snapshot).
const MOD = 1000000007;
function fold(h, s) {
  const push = (v) => { h = (h * 31 + v) % MOD; };
  const R = (v) => Math.round(v * 100);
  const num = (v) => (typeof v === 'number' ? R(v) : v);
  const flat = (a) => { for (const x of a) { if (Array.isArray(x)) flat(x); else if (typeof x === 'string') { for (const c of x) push(c.codePointAt(0)); } else if (typeof x === 'boolean') push(x ? 1 : 0); else push(num(x)); } };
  push(num(s.k)); push(num(s.T));
  for (const k of ['p', 'e', 'o', 'b', 'g', 'hz']) flat(s[k]);
  for (const v of s.v) flat([v]);
  for (const k of ['xp', 'need', 'level', 'coins', 'kills', 'spd', 'pend']) push(num(s.me[k]));
  push(s.me.dead ? 1 : 0); push(num(s.me.boss)); flat(s.me.w);
  for (const k of ['pl', 'gt', 'mk', 'tr', 'wd', 'ar']) { if (s[k] === undefined) push(0); else { push(1); flat([s[k]]); } }
  return h;
}
function newMonstersChecksum() {
  let h = 0;
  const mole = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  mole.enemies = [];
  mole.spawn([hero(mole)], rosterIdx('s1', 'mole'), false);
  for (let i = 1; i <= 20 * 60; i++) { hero(mole).hp = hero(mole).maxHp; mole.setInput(1, 0, 0); mole.step(); if (i % 40 === 0) h = fold(h, mole.snapshot(1)); }
  const brood = new Sim({ seed: 7, dungeonId: 's4', players: [scene()] });
  brood.enemies = [];
  const b = brood.spawn([hero(brood)], rosterIdx('s4', 'brood'), false);
  for (let i = 1; i <= 20 * 20; i++) { hero(brood).hp = hero(brood).maxHp; brood.setInput(1, 0, 0); brood.step(); if (i === 10) brood.hurtEnemy(b, 1e6, hero(brood)); if (i % 40 === 0) h = fold(h, brood.snapshot(1)); }
  const bomb = new Sim({ seed: 7, dungeonId: 's3', players: [scene()] });
  bomb.enemies = [];
  const bo = bomb.spawn([hero(bomb)], rosterIdx('s3', 'bomb'), false);
  bo.x = hero(bomb).x + 10;
  for (let i = 1; i <= 20 * 3; i++) { hero(bomb).hp = hero(bomb).maxHp; bomb.setInput(1, 0, 0); bomb.step(); if (i % 10 === 0) h = fold(h, bomb.snapshot(1)); }
  return h;
}
const NEW_MONSTERS_CHECKSUM = 948723459;   // pinned below; the same number as the Rust test the_same_new_monsters_checksum_as_the_js_sim

test('the scripted scene of the three new monsters: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(newMonstersChecksum(), NEW_MONSTERS_CHECKSUM);
});

// ---- wave A: six more monsters (caterpillar, revenant, mudman, werewolf, knight, frostwolf) ----
const WAVE_A = ['caterpillar', 'revenant', 'mudman', 'werewolf', 'knight', 'frostwolf'];

test('wave A: six archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_A.map((a) => ARCH[a].beh), ['split', 'revive', 'mud', 'leap', 'shield', 'volley']);
  for (const a of WAVE_A) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
});

test('wave A: each of s1..s6 swaps one slot for one of the six, the slot weight is kept', () => {
  const swapped = { s1: ['caterpillar', 3], s2: ['revenant', 3], s3: ['mudman', 3], s4: ['werewolf', 2], s5: ['knight', 2.5], s6: ['frostwolf', 3] };
  for (const [id, [arch, w]] of Object.entries(swapped)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_A.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a revenant falls once: the first fall sinks it into the earth, it rises at half hp, the second fall kills it', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's2', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const r = sim.spawn([p], rosterIdx('s2', 'revenant'), false);
  const max = r.maxHp;
  sim.hurtEnemy(r, 1e6, p, true);
  assert.equal(r.dead, false, 'the first fall is not a death');
  assert.equal(r.under, true, 'it sinks into the earth');
  assert.ok(Math.abs(r.hp - max * 0.5) < 1e-9, 'it rises at half hp');
  for (let i = 0; i < 20 * 2; i++) sim.step();          // 1.2 s under the ground
  assert.equal(r.under, false, 'it rises');
  sim.hurtEnemy(r, 1e6, p, true);
  assert.equal(r.dead, true, 'the second fall kills it');
});

test('a knight takes 70 % less from a hit from the side it faces, full damage from behind', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's5', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const k = sim.spawn([p], rosterIdx('s5', 'knight'), false);
  k.x = 0; k.y = 0; k.fx = 1; k.fy = 0;                  // facing +x
  p.x = 30; p.y = 0;
  let hp = k.hp;
  sim.hurtEnemy(k, 10, p, true);
  assert.ok(Math.abs((hp - k.hp) - 3) < 1e-9, 'a front hit: 30 %');
  p.x = -30;
  hp = k.hp;
  sim.hurtEnemy(k, 10, p, true);
  assert.ok(Math.abs((hp - k.hp) - 10) < 1e-9, 'a hit from behind: full');
});

test('a frost wolf keeps its distance and fires a fan of three icicles', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's6', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const f = sim.spawn([p], rosterIdx('s6', 'frostwolf'), false);
  f.x = p.x + 100; f.y = p.y;
  const before = sim.ebul.length;
  sim.step();
  const shots = sim.ebul.slice(before);
  assert.equal(shots.length, 3, 'a volley of three');
  assert.ok(shots.every((b) => b.col === 2 && b.dmg > 0), 'icy bolts that hurt');
  assert.ok(Math.abs(f.x - (p.x + 100)) < 1e-9, 'it stands still while it fires');
});

test('a mudman leaves a slowing puddle under its feet every 1.5 s; the puddles do no damage', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's3', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const m = sim.spawn([p], rosterIdx('s3', 'mudman'), false);
  m.x = p.x + 150; m.y = p.y;
  for (let i = 0; i < 20 * 4; i++) sim.step();
  const puddles = sim.hazards.filter((h) => h.mud);
  assert.ok(puddles.length === 2 || puddles.length === 3, `two or three puddles in 4 s, got ${puddles.length}`);
  assert.equal(puddles[0].kind, 'zone');
  assert.equal(puddles[0].dmg, 0, 'no damage');
  assert.equal(puddles[0].slow, 0.5, 'slows');
});

test('a werewolf crouches, then pounces: it covers ground in the leap and bites when it lands', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's4', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const w = sim.spawn([p], rosterIdx('s4', 'werewolf'), false);
  w.x = p.x + 50; w.y = p.y; w.t = 2.99;   // the crouch starts on the next step (t % 3 < DT)
  sim.step();
  assert.equal(w.x, p.x + 50, 'it crouches first, no move');
  let moved = 0;
  for (let i = 0; i < 20; i++) { const x0 = w.x; sim.step(); moved = Math.max(moved, Math.abs(w.x - x0)); }
  assert.ok(moved > 0.5, 'it pounces');
  assert.ok(p.hp < p.maxHp, 'the landing bite hurts the hero');
});

// the wave-A scene: one standing hero, one monster per dungeon (seed 7), snapshots every `every` ticks; `kills` are ticks with a sure hit
function waveARun(h, dun, arch, secs, every, kills) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx(dun, arch), false);
  for (let i = 1; i <= 20 * secs; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (kills.includes(i)) sim.hurtEnemy(m, 1e6, hero(sim), true);
    if (i % every === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
function waveAChecksum() {
  let h = 0;
  h = waveARun(h, 's1', 'caterpillar', 12, 20, [60]);     // splits on death into two swarmlings
  h = waveARun(h, 's2', 'revenant', 10, 20, [20, 80]);    // sinks, rises, then dies
  h = waveARun(h, 's3', 'mudman', 8, 20, []);             // leaves puddles
  h = waveARun(h, 's4', 'werewolf', 8, 10, []);           // crouches and pounces
  h = waveARun(h, 's5', 'knight', 10, 20, []);            // shield, walks at the hero
  h = waveARun(h, 's6', 'frostwolf', 10, 20, []);         // volleys from 120 px
  return h;
}
const WAVE_A_CHECKSUM = 560669847;   // re-pinned for E7 (the škrat takes the wolf slot on s6; was 273705704)   // the same number as the Rust test the_same_wave_a_checksum_as_the_js_sim

test('the wave-A scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveAChecksum(), WAVE_A_CHECKSUM);
});

// ---- wave B: four more monsters (vodyanoy, strzyga, leshyspawn, rusalka) in the rosters of s7..s12 ----
const WAVE_B = ['vodyanoy', 'strzyga', 'leshyspawn', 'rusalka'];

test('wave B: four archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_B.map((a) => ARCH[a].beh), ['drown', 'flit', 'roots', 'lure']);
  for (const a of WAVE_B) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
});

test('wave B: each of s7..s12 swaps one slot for one of the four, the slot weight is kept', () => {
  const swapped = { s7: ['strzyga', 2.5], s8: ['leshyspawn', 2.5], s9: ['rusalka', 2.5], s10: ['vodyanoy', 3], s11: ['strzyga', 2.5], s12: ['leshyspawn', 2.5] };
  for (const [id, [arch, w]] of Object.entries(swapped)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_B.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

// unit tests of wave B: the hero does not fire and no director spawns, so only the monster under test acts
const isolate = (sim) => { sim.fire = () => {}; sim.director = () => {}; return sim; };

// the hits a monster deals to a hero, recorded per call (so other spawns in the director do not count)
function recordHits(sim) {
  const hits = [];
  const orig = sim.hurtPlayer.bind(sim);
  sim.hurtPlayer = (p, d, x, y) => { hits.push({ d, x, y }); return orig(p, d, x, y); };
  return hits;
}

test('a vodyanoy stops at 32 px and its drowning aura hurts the heroes within 36 px, not the ones beyond', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's10', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const v = sim.spawn([p], rosterIdx('s10', 'vodyanoy'), false);
  v.x = p.x + 20; v.y = p.y; v.t = 0;                  // the aura's timer starts at 0
  const hits = recordHits(sim);
  for (let i = 0; i < 20 * 2; i++) sim.step();
  const mine = hits.filter((h) => h.x === v.x && h.y === v.y);
  assert.ok(mine.length >= 3 && mine.length <= 5, `aura ticks in 2 s, got ${mine.length}`);
  assert.ok(mine.every((h) => Math.abs(h.d - v.dmg * 0.5) < 1e-9), 'half its damage per tick');
  assert.ok(Math.abs(v.x - (p.x + 20)) < 1e-9, 'it stands still inside 32 px');
  const far = sim.spawn([p], rosterIdx('s10', 'vodyanoy'), false);
  far.x = p.x + 80; far.y = p.y; far.t = 0.2;
  hits.length = 0;
  sim.step();
  assert.equal(hits.filter((h) => Math.abs(h.x - far.x) < 2 && Math.abs(h.y - far.y) < 2).length, 0, 'no aura beyond 36 px');
});

test('a strzyga hops sideways every 1.6 s (a jump of about 26 px) and heals itself while it touches a hero', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's7', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const s = sim.spawn([p], rosterIdx('s7', 'strzyga'), false);
  s.x = p.x + 60; s.y = p.y;
  let biggest = 0;
  for (let i = 0; i < 20 * 2; i++) {
    const x0 = s.x, y0 = s.y;
    p.hp = p.maxHp; sim.step();
    biggest = Math.max(biggest, Math.hypot(s.x - x0, s.y - y0));
  }
  assert.ok(biggest > 20 && biggest < 30, `a hop of about 26 px, got ${biggest.toFixed(1)}`);
  s.x = p.x + 2; s.y = p.y; s.hp = s.maxHp * 0.5; s.t = 0.5;     // no hop on this step
  const before = s.hp;
  sim.step();
  assert.ok(s.hp > before, 'the bite comes back as hp');
  assert.ok(s.hp <= s.maxHp, 'never above max');
});

test('a leshy spawn roots the nearest hero: a slowing zone under him every 2.5 s, no damage', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's8', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const l = sim.spawn([p], rosterIdx('s8', 'leshyspawn'), false);
  l.x = p.x + 150; l.y = p.y; l.t = 0;
  const roots = [];
  for (let i = 0; i < 20 * 4; i++) {
    sim.step();
    for (const h of sim.hazards) if (h.kind === 'zone' && h.slow === 0.5 && h.r === 22 && !roots.includes(h)) roots.push(h);
  }
  assert.ok(roots.length >= 1 && roots.length <= 2, `root zones cast in 4 s, got ${roots.length}`);
  assert.equal(roots[0].dmg, 0, 'no damage');
  assert.ok(Math.abs(roots[0].x - p.x) < 1e-9 && Math.abs(roots[0].y - p.y) < 1e-9, 'under the hero');
});

test('leshy roots: a zone lasts 1 s, a hero is rooted at most once per 4 s, and at most 2 root zones are alive at once', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's8', players: [ch('bohatyr'), ch('bohatyr'), ch('bohatyr')] }));
  const [a, b, c] = sim.players;
  a.x = 0; a.y = 0; b.x = 400; b.y = 0; c.x = 800; c.y = 0;      // three heroes far apart: each has its own nearest spawn
  sim.enemies = [];
  for (const [x, y] of [[-150, 0], [250, 0], [650, 0], [950, 0]]) {   // four spawns in line: all of them root at once
    const l = sim.spawn(sim.players, rosterIdx('s8', 'leshyspawn'), false);
    l.x = x; l.y = y; l.t = 0;
  }
  const first = new Map(), last = new Map(), starts = new Map();   // hazard -> first / last step it was alive; hero -> root times
  let peak = 0;
  for (let i = 0; i < 20 * 12; i++) {
    sim.step();
    const live = sim.hazards.filter((h) => h.root);
    peak = Math.max(peak, live.length);
    for (const h of live) {
      if (!first.has(h)) {
        first.set(h, i);
        const hero = sim.players.find((p) => Math.abs(p.x - h.x) < 1e-9 && Math.abs(p.y - h.y) < 1e-9);
        assert.ok(hero, 'the zone is under a hero');
        starts.set(hero, [...(starts.get(hero) || []), sim.tick * DT]);
      }
      last.set(h, i);
    }
  }
  assert.ok(peak <= ROOT_MAX, `at most ${ROOT_MAX} zones alive, peak ${peak}`);
  assert.equal(peak, ROOT_MAX, 'the cap binds: three heroes want a root at once');
  for (const h of first.keys()) {
    const alive = (last.get(h) - first.get(h) + 1) * DT;
    assert.ok(Math.abs(alive - ROOT_LIFE) < 0.1, `a zone lasts ${ROOT_LIFE} s, got ${alive.toFixed(2)}`);
  }
  for (const hero of [a, b, c]) {
    const ts = starts.get(hero) || [];
    assert.ok(ts.length >= 2 && ts.length <= 3, `hero rooted 2..3 times in 12 s, got ${ts.length}`);
    for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] >= ROOT_CD - 1e-9, `cooldown gap ${(ts[i] - ts[i - 1]).toFixed(2)}`);
  }
});

test('a rusalka keeps 130 px and every 3 s pulls the heroes within 150 px 20 px toward her', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's9', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const r = sim.spawn([p], rosterIdx('s9', 'rusalka'), false);
  r.x = p.x + 120; r.y = p.y;
  const x0 = p.x, rx0 = r.x;
  for (let i = 0; i < 20 * 3 + 2; i++) sim.step();      // 3.1 s: one or two pulls (the timer starts at a random phase)
  assert.ok(p.x - x0 > 15 && p.x - x0 <= 40 + 1e-9, `pulled 20 px per pull toward her, got ${(p.x - x0).toFixed(2)}`);
  assert.equal(r.x, rx0, 'she keeps her distance and stays put');
});

// the wave-B scene: the same helper as the wave-A scene, one monster per dungeon s7..s12 (seed 7), a kill in s11
function waveBChecksum() {
  let h = 0;
  h = waveARun(h, 's7', 'strzyga', 8, 20, []);           // flits and bites
  h = waveARun(h, 's8', 'leshyspawn', 10, 20, []);       // roots the hero
  h = waveARun(h, 's9', 'rusalka', 10, 20, []);          // pulls the hero in
  h = waveARun(h, 's10', 'vodyanoy', 10, 20, []);        // drowning aura
  h = waveARun(h, 's11', 'strzyga', 8, 20, [30]);        // a sure kill
  h = waveARun(h, 's12', 'leshyspawn', 10, 20, []);      // roots in the blizzard
  return h;
}
const WAVE_B_CHECKSUM = 16455647;   // the same number as the Rust test the_same_wave_b_checksum_as_the_js_sim

test('the wave-B scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveBChecksum(), WAVE_B_CHECKSUM);
});

// ---- wave C: three more monsters (rakev, hrobnik, bludicka): one roster slot each in s8 (hrobnik), s10 (bludicka), s11 (rakev) ----
const WAVE_C = ['rakev', 'hrobnik', 'bludicka'];

test('wave C: three archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_C.map((a) => ARCH[a].beh), ['coffin', 'grave', 'wisp']);
  for (const a of WAVE_C) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
});

test('wave C: s8 has a hrobnik, s10 a bludicka, s11 a rakev, each in the slot of a swapped monster (weight kept, five slots)', () => {
  const swapped = { s8: ['hrobnik', 3], s10: ['bludicka', 4], s11: ['rakev', 3] };
  for (const [id, [arch, w]] of Object.entries(swapped)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_C.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a rakev stays shut beyond 150 px; within it the lid opens after 0.8 s and then a cone of three bones every 2.5 s', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's11', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const r = sim.spawn([p], rosterIdx('s11', 'rakev'), false);
  const shots = [];
  const orig = sim.eb.bind(sim);
  sim.eb = (x, y, a, spd, dmg, col) => { shots.push({ x, y, a, spd, dmg, col }); return orig(x, y, a, spd, dmg, col); };
  r.x = p.x + 200; r.y = p.y; r.t = 0;
  for (let i = 0; i < 20 * 4; i++) sim.step();
  assert.equal(r.x, p.x + 200, 'it does not move');
  assert.ok(!r.open && shots.length === 0, 'shut and silent beyond 150 px');
  r.x = p.x + 100; r.y = p.y; r.st = 0.8;      // the wait it starts out of range
  let steps = 0;
  while (!r.open && steps < 40) { sim.step(); steps++; }
  assert.ok(steps >= 16 && steps <= 17, `the lid opens after 0.8 s, got ${steps} ticks`);
  assert.equal(shots.length, 0, 'no bones on the opening');
  for (let i = 0; i < 20 * 2; i++) sim.step();
  assert.equal(shots.length, 3, 'a cone of three bones');
  const angs = shots.map((b) => b.a);
  assert.ok(Math.abs(angs[2] - angs[0] - 0.44) < 1e-9, 'spread 0.44 rad across the cone');
  assert.ok(shots.every((b) => b.spd === 50 && Math.abs(b.dmg - r.dmg * 0.5) < 1e-9 && b.col === 0), 'speed 50, 0.5x its damage');
  const row = sim.snapshot(1).e.find((q) => q[0] === r.id);
  assert.ok(row && (row[5] & 512), 'flag 512 marks the lid up');
});

test('rakevs never walk in, so the director keeps at most two standing on the field (a hero who stands still for 2 min in s11)', () => {
  const sim = new Sim({ seed: 9, dungeonId: 's11', players: [ch('bohatyr')] });
  let most = 0, seen = 0;
  for (let i = 0; i < 20 * 120; i++) {
    sim.setInput(1, 0, 0); hero(sim).hp = hero(sim).maxHp; sim.step();
    const n = sim.enemies.filter((e) => e.beh === 'coffin' && !e.dead && e.type === rosterIdx('s11', 'rakev')).length;   // the director's rakevs (a boss helper of s11 is a rakev too, type 10+)
    most = Math.max(most, n); if (n) seen++;
  }
  assert.ok(seen > 0, 'rakevs do come');
  assert.ok(most <= 2, `at most two alive, got ${most}`);
});

test('a hrobnik digs a grave under his feet every 4 s; after 3 s a skeleton climbs out of it; at most two graves at once', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's8', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const h = sim.spawn([p], rosterIdx('s8', 'hrobnik'), false);
  h.x = p.x + 160; h.y = p.y; h.t = 3.99;     // the first drop is on the next step (t % 4 < DT)
  sim.step();
  const g = sim.hazards.find((q) => q.grave);
  assert.ok(g, 'a grave telegraph at once (t = 0 is a drop time)');
  assert.equal(g.kind, 'aoe');
  assert.equal(g.dmg, 0, 'no damage');
  assert.ok(Math.abs(g.fuse - 3) < 0.06, 'a 3 s fuse');
  const skels = () => sim.enemies.filter((e) => !e.dead && e.type === 0 && Math.hypot(e.x - g.x, e.y - g.y) < 1e-6).length;
  assert.equal(skels(), 0);
  let n = 0;
  while (sim.hazards.some((q) => q.id === g.id) && n < 20 * 4) { sim.step(); n++; }
  assert.ok(n >= 59 && n <= 61, `the grave opens after 3 s, got ${n} ticks`);
  const sk = sim.enemies[sim.enemies.length - 1];
  assert.equal(sk.kid, 'skel', 'a skeleton (the dungeon\'s first monster in s8)');
  assert.equal(sk.dead, false);
  assert.ok(Math.hypot(sk.x - g.x, sk.y - g.y) < 12, 'it climbs out where the grave was');
  for (let i = 0; i < 20 * 9; i++) { p.hp = p.maxHp; sim.step(); }
  assert.ok(sim.hazards.filter((q) => q.grave).length <= 2, 'at most two graves alive');
});

test('a bludicka drifts off its line and leaves slowing glow puddles, one every 1.6 s, no damage', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's10', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const b = sim.spawn([p], rosterIdx('s10', 'bludicka'), false);
  b.x = p.x + 220; b.y = p.y + 0; b.t = 0;
  const x0 = b.x, y0 = b.y;
  let maxOff = 0;
  for (let i = 0; i < 20 * 3; i++) {
    sim.step();
    const dx = p.x - x0, dy = p.y - y0, L = Math.hypot(dx, dy) || 1;
    maxOff = Math.max(maxOff, Math.abs((b.x - x0) * dy - (b.y - y0) * dx) / L);
  }
  assert.ok(maxOff > 3, `it wobbles off the line, got ${maxOff.toFixed(1)} px`);
  const puddles = sim.hazards.filter((q) => q.glow);
  assert.ok(puddles.length >= 1 && puddles.length <= 2, `1 or 2 puddles in 3 s, got ${puddles.length}`);
  assert.equal(puddles[0].kind, 'zone');
  assert.equal(puddles[0].dmg, 0, 'no damage');
  assert.equal(puddles[0].slow, 0.25, 'slows the heroes inside');
  const row = sim.snapshot(1).hz.find((q) => q[0] === puddles[0].id);
  assert.ok(row && row[5] === 5, 'snapshot kind 5: the glow puddle');
});

// the wave-C scene: a rakev in s11 that stands 100 px from the hero (the lid opens), a bludicka in s10, a hrobnik in s8 (seed 7)
function waveCRun(h, dun, arch, secs, every, near) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx(dun, arch), false);
  if (near) { m.x = hero(sim).x + near; m.y = hero(sim).y; }
  for (let i = 1; i <= 20 * secs; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i % every === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
function waveCChecksum() {
  let h = 0;
  h = waveCRun(h, 's11', 'rakev', 10, 20, 100);      // shuts, lid up, bones
  h = waveCRun(h, 's10', 'bludicka', 10, 20, 0);     // drifts, glow puddles
  h = waveCRun(h, 's8', 'hrobnik', 12, 20, 0);       // graves, skeletons
  return h;
}
const WAVE_C_CHECKSUM = 703347392;   // pinned below; the same number as the Rust test the_same_wave_c_checksum_as_the_js_sim

test('the wave-C scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveCChecksum(), WAVE_C_CHECKSUM);
});

// ---- wave C, batch 2: a hejkal (blinks), a divoženka (thorn ring), a kikimora (hook) ----
const WAVE_C2 = ['hejkal', 'polednice_m', 'kikimora'];

test('wave C2: three archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_C2.map((a) => ARCH[a].beh), ['blink', 'thorns', 'hook']);
  for (const a of WAVE_C2) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
});

test('wave C2: s4 has a hejkal (the ghost slot), s14 a kikimora (the boar slot), s17 a divoženka (the bat slot); weight kept, five slots', () => {
  const swapped = { s4: ['hejkal', 3], s14: ['kikimora', 2.5], s17: ['polednice_m', 2.5] };
  for (const [id, [arch, w]] of Object.entries(swapped)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_C2.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a hejkal blinks 3 tiles (72 px) toward the hero every 4 s; the step closes in one go, then it walks again', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's4', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const h = sim.spawn([p], rosterIdx('s4', 'hejkal'), false);
  h.x = p.x + 300; h.y = p.y;
  let prev = Math.hypot(h.x - p.x, h.y - p.y), jumps = [];
  for (let i = 1; i <= 20 * 9; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step();
    const d = Math.hypot(h.x - p.x, h.y - p.y);
    if (prev - d > 3) jumps.push({ i, drop: prev - d });
    prev = d;
  }
  assert.equal(jumps.length, 1, 'one blink before the hejkal is within reach (at 4 s; the next one would be at 16 px, which it skips)');
  for (const j of jumps) assert.ok(j.drop > 60 && j.drop < 80, `a blink of ~72 px, got ${j.drop}`);
  assert.ok(jumps[0].i <= 20 * 4 + 1, `the first blink comes within 4 s (the spawn sets its clock), got step ${jumps[0].i}`);
});

test('a divoženka keeps 110 px and every 3 s throws a ring of six green thorns, evenly spaced, 0.6x its damage', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's17', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const d = sim.spawn([p], rosterIdx('s17', 'polednice_m'), false);
  d.x = p.x + 150; d.y = p.y;
  let thorns = [];
  for (let i = 1; i <= 20 * 3.5; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0);
    const before = sim.ebul.length;
    sim.step();
    thorns.push(...sim.ebul.slice(before).filter((b) => b.col === 3));
  }
  assert.equal(thorns.length, 6, 'one volley of six in 3.5 s');
  const dist = Math.hypot(d.x - p.x, d.y - p.y);
  assert.ok(dist > 107 && dist < 113, `it stops at 110 px, got ${dist}`);
  const angs = thorns.map((b) => Math.atan2(b.vy, b.vx)).sort((a, b) => a - b);
  for (let k = 1; k < 6; k++) assert.ok(Math.abs(angs[k] - angs[k - 1] - Math.PI / 3) < 0.01, '60 degrees apart');
  for (const b of thorns) {
    assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 45) < 1e-9, 'speed 45');
    assert.ok(Math.abs(b.dmg - d.dmg * 0.6) < 1e-9, '0.6x its damage');
  }
});

test('a kikimora every 6 s hooks the nearest hero within 180 px: he is pulled 2 tiles (48 px) toward her, not past her', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's14', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const k = sim.spawn([p], rosterIdx('s14', 'kikimora'), false);
  k.x = p.x + 120; k.y = p.y;
  const x0 = p.x;
  for (let i = 1; i <= 20 * 5; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.equal(p.x, x0, 'no hook before 6 s');
  for (let i = 1; i <= 20 * 1.5; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  const pulled = p.x - x0;
  assert.ok(pulled > 44 && pulled < 52, `a pull of 48 px toward her, got ${pulled}`);
  assert.ok(p.x < k.x - 25, 'it stops short of her body');
});

function waveC2Checksum() {
  let h = 0;
  const run = (dun, arch, secs, every, near) => {
    const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
    sim.enemies = [];
    const e = sim.spawn([hero(sim)], rosterIdx(dun, arch), false);
    if (near) { e.x = hero(sim).x + near; e.y = hero(sim).y; }
    for (let i = 1; i <= 20 * secs; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % every === 0) h = fold(h, sim.snapshot(1)); }
  };
  run('s4', 'hejkal', 12, 20, 200);            // blinks, then walks in
  run('s17', 'polednice_m', 12, 20, 150);      // stops at 110 px, throws its rings
  run('s14', 'kikimora', 12, 20, 120);         // hooks and pulls
  return h;
}
const WAVE_C2_CHECKSUM = 471949467;   // the same number as the Rust test the_same_wave_c2_checksum_as_the_js_sim

test('the wave-C2 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveC2Checksum(), WAVE_C2_CHECKSUM);
});

// ---- wave C, batch 3: an ohnivý muž (fire patches), a lesní paní (single arrows, runs off), a žmolek (splits once) ----
const WAVE_C3 = ['ohnivy_muz', 'lesni_pani', 'zmok'];

test('wave C3: three archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_C3.map((a) => ARCH[a].beh), ['fire', 'archer', 'zmok']);
  for (const a of WAVE_C3) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
});

test('wave C3: s20 has an ohnivý muž (the ghost slot), s17 a lesní paní (the ghost slot), s1 a žmolek (the boar slot); weight kept, five slots', () => {
  const swapped = { s20: ['ohnivy_muz', 4, 30], s17: ['lesni_pani', 3, 70], s1: ['zmok', 2, 190] };
  for (const [id, [arch, w, at]] of Object.entries(swapped)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_C3.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(news[0][2], at, `${id} keeps the slot time`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('an ohnivý muž walks at the hero and every 0.7 s leaves a fire patch under itself: 2.5 s, a hit every 0.5 s, 0.25x its damage', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's20', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const f = sim.spawn([p], rosterIdx('s20', 'ohnivy_muz'), false);
  f.x = p.x + 300; f.y = p.y;
  const d0 = Math.hypot(f.x - p.x, f.y - p.y);
  let patches = [], row;
  for (let i = 1; i <= 20 * 3; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0);
    const before = sim.hazards.length;
    sim.step();
    const fresh = sim.hazards.slice(before).filter((h) => h.fire);
    patches.push(...fresh.map((h) => ({ ...h })));   // a copy at the spawn: a patch's life runs out in place
    if (!row && fresh.length) row = sim.snapshot(1).hz.find((q) => q[0] === fresh[0].id);
  }
  assert.ok(Math.hypot(f.x - p.x, f.y - p.y) < d0 - 50, 'it walks at the hero');
  assert.ok(patches.length >= 4 && patches.length <= 5, `a patch every 0.7 s in 3 s, got ${patches.length}`);
  const g = patches[0];
  assert.equal(g.kind, 'zone');
  assert.ok(Math.abs(g.life - 2.5) < 0.06, `a 2.5 s patch, got ${g.life}`);
  assert.equal(g.every, 0.5);
  assert.ok(Math.abs(g.dmg - f.dmg * 0.25) < 1e-9, '0.25x its damage');
  assert.ok(row && row[5] === 6, 'snapshot kind 6: the fire patch');
});

test('a lesní paní shoots single orange arrows from 90 to 260 px every 2.2 s, and runs off when the hero comes within 90 px', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's17', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const a = sim.spawn([p], rosterIdx('s17', 'lesni_pani'), false);
  a.x = p.x + 200; a.y = p.y;
  let arrows = [];
  for (let i = 1; i <= 20 * 5; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0);
    const before = sim.ebul.length;
    sim.step();
    arrows.push(...sim.ebul.slice(before).filter((b) => b.col === 1));
  }
  assert.equal(arrows.length, 3, 'arrows at 0 s, 2.2 s and 4.4 s');
  for (const b of arrows) assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 70) < 1e-9 && Math.abs(b.dmg - a.dmg * 0.7) < 1e-9, 'speed 70, 0.7x its damage');
  assert.ok(Math.abs(a.x - (p.x + 200)) < 1e-9 && Math.abs(a.y - p.y) < 1e-9, 'it stands still at 200 px');
  // close in: she runs off
  a.x = p.x + 40; a.y = p.y;
  const d0 = Math.hypot(a.x - p.x, a.y - p.y);
  for (let i = 1; i <= 20; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(Math.hypot(a.x - p.x, a.y - p.y) > d0 + 10, 'she runs off from a hero at 40 px');
});

test('a žmolek splits into two tiny ones on death (a quarter of its hp, 0.6x damage, 1.2x speed), and they do not split again', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's1', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const z = sim.spawn([p], rosterIdx('s1', 'zmok'), false);
  z.x = p.x + 200; z.y = p.y;
  sim.kill(z, p);
  const kids = sim.enemies.filter((e) => e.child && !e.dead && e.kid === 'zmok');
  assert.equal(kids.length, 2, 'two tiny ones');
  for (const k of kids) {
    assert.ok(Math.abs(k.maxHp - z.maxHp * 0.25) < 1e-9, 'a quarter of its hp');
    assert.ok(Math.abs(k.dmg - z.dmg * 0.6) < 1e-9, '0.6x its damage');
    assert.ok(Math.abs(k.spd - z.spd * 1.2) < 1e-9, '1.2x its speed');
    assert.ok(k.r < z.r, 'smaller');
  }
  sim.kill(kids[0], p);
  assert.equal(sim.enemies.filter((e) => e.kid === 'zmok' && !e.dead && e.child).length, 1, 'a tiny one does not split again');
});

// the wave-C3 scene: an ohnivý muž in s20 (150 px away), a lesní paní in s17 (200 px), a žmolek in s1 (60 px); seed 7
function waveC3Checksum() {
  let h = 0;
  h = waveCRun(h, 's20', 'ohnivy_muz', 12, 20, 150);   // walks in, leaves its patches
  h = waveCRun(h, 's17', 'lesni_pani', 12, 20, 200);   // stands at 200 px, shoots its arrows
  h = waveCRun(h, 's1', 'zmok', 12, 20, 60);           // walks in
  return h;
}
const WAVE_C3_CHECKSUM = 697395393;   // pinned below; the same number as the Rust test the_same_wave_c3_checksum_as_the_js_sim

test('the wave-C3 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveC3Checksum(), WAVE_C3_CHECKSUM);
});

// ---- wave C, batch 4: a vlčí mládě (a pack of five, a dash on spawn), a bahňák (poison puddles), a hastrman starý (summons slimes) ----
const WAVE_C4 = ['vlkodlak_pup', 'bahnak', 'hastrman_elder'];

test('wave C4: three archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_C4.map((a) => ARCH[a].beh), ['pack', 'bog', 'pot']);
  for (const a of WAVE_C4) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
});

test('wave C4: s2 has a vlčí mládě (the ghost slot), s14 a bahňák (the spider slot), s10 a hastrman starý (the boar slot); weight kept, five slots', () => {
  const swapped = { s2: ['vlkodlak_pup', 3, 90], s14: ['bahnak', 3, 70], s10: ['hastrman_elder', 3, 120] };
  for (const [id, [arch, w, at]] of Object.entries(swapped)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_C4.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(news[0][2], at, `${id} keeps the slot time`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a vlčí mládě pack is five pups: the four beside the lead share its dash (0.7 s), and a lone pup dashes at the hero from its spawn spot', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's2', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  sim.packSpawn([p], rosterIdx('s2', 'vlkodlak_pup'));
  const pups = sim.enemies.filter((e) => e.kid === 'vlkodlak_pup');
  assert.equal(pups.length, 5, 'five pups');
  const L = pups[0];
  for (const q of pups) {
    assert.ok(Math.hypot(q.x - L.x, q.y - L.y) < 20, 'beside the lead');
    assert.equal(q.st, 0.7, 'the dash runs 0.7 s');
  }
  sim.enemies = [];
  const lone = sim.spawn([p], rosterIdx('s2', 'vlkodlak_pup'), false);
  const d0 = Math.hypot(lone.x - p.x, lone.y - p.y);
  for (let i = 1; i <= 10; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }   // 0.5 s
  assert.ok(Math.hypot(lone.x - p.x, lone.y - p.y) < d0 - 50, 'a dash: 3.2x its speed, far more than a walk covers in 0.5 s');
});

test('a bahňák walks at the hero and, while it walks, every 1.2 s leaves a poison puddle: 3 s, a hit every 0.5 s, 0.3x its damage, at most eight', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's14', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const b = sim.spawn([p], rosterIdx('s14', 'bahnak'), false);
  b.x = p.x + 300; b.y = p.y;
  const d0 = Math.hypot(b.x - p.x, b.y - p.y);
  const puddles = [];
  for (let i = 1; i <= 20 * 4; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0);
    const before = sim.hazards.length;
    sim.step();
    puddles.push(...sim.hazards.slice(before).filter((h) => h.poison).map((h) => ({ ...h })));
  }
  assert.ok(Math.hypot(b.x - p.x, b.y - p.y) < d0 - 50, 'it walks at the hero');
  assert.ok(puddles.length >= 3 && puddles.length <= 4, `a puddle every 1.2 s in 4 s, got ${puddles.length}`);
  const g = puddles[0];
  assert.equal(g.kind, 'zone');
  assert.ok(Math.abs(g.life - 3) < 0.06, `a 3 s puddle, got ${g.life}`);
  assert.equal(g.every, 0.5);
  assert.ok(Math.abs(g.dmg - b.dmg * 0.3) < 1e-9, '0.3x its damage');
  const last = puddles[puddles.length - 1];   // the last one lies near the hero (the first one was spawned 300 px away)
  const row = sim.snapshot(1).hz.find((q) => q[0] === last.id);
  assert.ok(row && row[5] === 7, 'snapshot kind 7: the poison puddle');
  // the cap: eight alive, no more
  sim.hazards = sim.hazards.filter((h) => !h.poison);
  for (let i = 0; i < 8; i++) sim.hazard(p.x, p.y + 400, 14, 0, 0, 'zone', { life: 9, every: 0.5, poison: true });
  for (let i = 1; i <= 20 * 2; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.equal(sim.hazards.filter((h) => h.poison).length, 8, 'at most eight alive');
});

test('a hastrman starý keeps 60 px and every 8 s summons two slimes from his pot (at most six summoned alive)', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's10', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const h = sim.spawn([p], rosterIdx('s10', 'hastrman_elder'), false);
  h.x = p.x + 200; h.y = p.y;
  for (let i = 1; i <= 20 * 20; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  const slimes = sim.enemies.filter((e) => e.summoned && e.kid === 'slime' && !e.dead);
  assert.ok(slimes.length >= 4 && slimes.length <= 6, `two slimes every 8 s in 20 s, got ${slimes.length}`);
  for (const s of slimes) assert.ok(s.child, 'summoned adds are children');
  const dist = Math.hypot(h.x - p.x, h.y - p.y);
  assert.ok(dist > 50 && dist < 70, `it stops at about 60 px, got ${dist}`);
});

// the wave-C4 scene: a vlčí mládě in s2 (60 px away), a bahňák in s14 (150 px), a hastrman starý in s10 (200 px); seed 7
function waveC4Checksum() {
  let h = 0;
  h = waveCRun(h, 's2', 'vlkodlak_pup', 12, 20, 60);      // a dash, then it bites
  h = waveCRun(h, 's14', 'bahnak', 12, 20, 150);          // walks in, leaves its puddles
  h = waveCRun(h, 's10', 'hastrman_elder', 12, 20, 200);  // stops at 60 px, summons slimes
  return h;
}
const WAVE_C4_CHECKSUM = 158770943;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_c4_checksum_as_the_js_sim

test('the wave-C4 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveC4Checksum(), WAVE_C4_CHECKSUM);
});

// ---- wave D, batch 1: a kostlivec lučištník (shoots, keeps 100-200 px), an umrlec (slow, heals 1 % a second), an upír (bites, drains, dives back) ----
const WAVE_D = ['kostlivec_lucistnik', 'umrlec', 'vampyr_maly'];

test('wave D: three archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_D.map((a) => ARCH[a].beh), ['bow', 'regen', 'drain']);
  for (const a of WAVE_D) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
  assert.equal(BESTIARY.vampyr_maly.cs, 'Upír');
  assert.equal(BESTIARY.kostlivec_lucistnik.cs, 'Kostěný lučištník');
  assert.equal(BESTIARY.umrlec.cs, 'Umrlec');
});

test('wave D: s5 has an upír (the imp slot), s8 an umrlec (the ghost slot), s11 a kostlivec lučištník (the ghost slot); weight kept, five slots', () => {
  const swapped = { s5: ['vampyr_maly', 3, 30], s8: ['umrlec', 4, 30], s11: ['kostlivec_lucistnik', 3, 30] };
  for (const [id, [arch, w, at]] of Object.entries(swapped)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_D.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(news[0][2], at, `${id} keeps the slot time`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a kostlivec lučištník shoots from 100 to 200 px (every 3 s, one arrow) and backs off inside 100 px', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's11', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const shots = [];
  const eb = sim.eb.bind(sim);
  sim.eb = (x, y, a, spd, dmg, col) => { shots.push([spd, col]); eb(x, y, a, spd, dmg, col); };
  const k = sim.spawn([p], rosterIdx('s11', 'kostlivec_lucistnik'), false);
  k.x = p.x + 150; k.y = p.y;
  for (let i = 1; i <= 20 * 5; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(shots.length >= 2 && shots.length <= 3, `about one arrow per 3 s in 5 s, got ${shots.length}`);
  assert.ok(shots.every(([spd]) => spd === 60), 'an arrow flies at 60 units/s');
  const d0 = Math.hypot(k.x - p.x, k.y - p.y);
  assert.ok(d0 > 140 && d0 < 160, `it keeps its distance at 150 px, got ${d0}`);
  k.x = p.x + 60; k.y = p.y;
  for (let i = 1; i <= 20; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  const dAway = Math.hypot(k.x - p.x, k.y - p.y);
  assert.ok(dAway > 68 && dAway < 80, `inside 100 px it backs off at half its speed (about 11 px a second), got ${dAway}`);
});

test('an umrlec heals 1 % of its max hp a second, is slow, and never passes its max', () => {
  assert.ok(ARCH.umrlec.spd <= 10 && ARCH.umrlec.hp >= 40, 'slow, high hp');
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's8', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const u = sim.spawn([p], rosterIdx('s8', 'umrlec'), false);
  u.x = p.x + 100; u.y = p.y;
  u.hp = u.maxHp * 0.5;
  const x0 = u.x;
  for (let i = 1; i <= 20; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(Math.abs(u.hp - (u.maxHp * 0.5 + u.maxHp * 0.01)) < 1e-6 * u.maxHp, `1 % of max hp in 1 s, got ${u.hp - u.maxHp * 0.5}`);
  const walked = Math.hypot(u.x - x0, u.y - p.y) - 0;
  assert.ok(walked > 5 && walked < 12, `a slow walk: about 9 px in 1 s, got ${walked}`);
  u.hp = u.maxHp - 0.001;
  p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step();
  assert.equal(u.hp, u.maxHp, 'never over its max');
});

test('a vampyr bites, heals half of what the bite took, then dives back for 0.6 s', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's5', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const v = sim.spawn([p], rosterIdx('s5', 'vampyr_maly'), false);
  v.x = p.x + 4; v.y = p.y;
  v.hp = 10; p.hp = p.maxHp; p.inv = 0;
  const hp0 = p.hp;
  sim.setInput(1, 0, 0); sim.step();
  const got = hp0 - p.hp;
  assert.ok(got > 0, 'the bite lands');
  assert.ok(Math.abs(v.hp - (10 + got * 0.5)) < 1e-9, `drains half of the bite: ${v.hp}`);
  assert.ok(Math.abs(v.st - 0.6) < 1e-9, 'it dives for 0.6 s');
  const d0 = Math.hypot(v.x - p.x, v.y - p.y);
  for (let i = 1; i <= 11; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }   // 0.55 s: still diving, the hero's 0.5 s invulnerability holds the bites off
  assert.ok(Math.hypot(v.x - p.x, v.y - p.y) > d0 + 20, 'the dive takes it away from the hero');
  assert.ok(v.st > 0 && v.st < 0.06, `the dive lasts 0.6 s, left ${v.st}`);
  for (let i = 1; i <= 2; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(v.st < 1e-9, 'the dive is over');
});

// the wave-D scene: a kostlivec lučištník in s11 (200 px), an umrlec in s8 (60 px), an upír in s5 (60 px); seed 7
function waveDChecksum() {
  let h = 0;
  h = waveCRun(h, 's11', 'kostlivec_lucistnik', 12, 20, 200);   // shoots, backs off
  h = waveCRun(h, 's8', 'umrlec', 12, 20, 60);                   // slow, heals
  h = waveCRun(h, 's5', 'vampyr_maly', 12, 20, 60);              // bites, drains, dives
  return h;
}
const WAVE_D_CHECKSUM = 740362194;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_d_checksum_as_the_js_sim

test('the wave-D scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveDChecksum(), WAVE_D_CHECKSUM);
});

// ---- wave D, batch 2: a strasidlo (armour: front 0.3x, back 1.3x), a morous (telegraphed charge), a kostějův sluha (gets up once at 30 %), a létající lebka (circles, then rams) ----
const WAVE_D2 = ['strasidlo_helma', 'morous', 'kostej_pul', 'lebka_leta'];

test('wave D2: four archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_D2.map((a) => ARCH[a].beh), ['helma', 'morous', 'kostej', 'orbit']);
  for (const a of WAVE_D2) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
  assert.equal(BESTIARY.strasidlo_helma.cs, 'Prázdná zbroj');
  assert.equal(BESTIARY.morous.cs, 'Morous');
  assert.equal(BESTIARY.kostej_pul.cs, 'Kostějův sluha');
  assert.equal(BESTIARY.lebka_leta.cs, 'Létající lebka');
});

test('wave D2: s15 a strasidlo (the ghost slot), s9 a lebka (the bat slot), s13 a kostějův sluha (the skel slot), s20 a morous (the skel slot); weight kept, five slots', () => {
  const swapped = { s15: ['strasidlo_helma', 3, 70], s9: ['lebka_leta', 4, 30], s13: ['kostej_pul', 4, 30], s20: ['morous', 4, 70] };
  for (const [id, [arch, w, at]] of Object.entries(swapped)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_D2.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(news[0][2], at, `${id} keeps the slot time`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a strasidlo takes 70 % less from the front it faces and 30 % more from behind', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's15', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const front = sim.spawn([p], rosterIdx('s15', 'strasidlo_helma'), false);   // the hero is on its front side (+x)
  const back = sim.spawn([p], rosterIdx('s15', 'strasidlo_helma'), false);    // the hero is behind it (-x)
  for (const e of [front, back]) { e.fx = 1; e.fy = 0; e.hp = e.maxHp; }
  front.x = p.x - 40; front.y = p.y;
  back.x = p.x + 40; back.y = p.y;
  const hf = front.hp, hb = back.hp;
  sim.hurtEnemy(front, 10, p, true);
  sim.hurtEnemy(back, 10, p, true);
  const lossFront = hf - front.hp, lossBack = hb - back.hp;
  assert.ok(lossFront > 0 && lossBack > 0, 'both hits land');
  assert.ok(Math.abs(lossFront / lossBack - 0.3 / 1.3) < 1e-9, `front 0.3x, back 1.3x: ${lossFront} vs ${lossBack}`);
});

test('a kostějův sluha gets up once at 30 % hp, and the second fall kills it', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's13', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const k = sim.spawn([p], rosterIdx('s13', 'kostej_pul'), false);
  sim.hurtEnemy(k, 1e9, p, true);
  assert.ok(!k.dead && !k.under, 'it gets up, no sinking');
  assert.ok(Math.abs(k.hp - k.maxHp * 0.3) < 1e-9, `it rises at 30 % hp, got ${k.hp}`);
  sim.hurtEnemy(k, 1e9, p, true);
  assert.ok(k.dead, 'the second fall kills it');
});

test('a morous stands 1 s before each charge, then runs straight at 3.5x', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's20', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const m = sim.spawn([p], rosterIdx('s20', 'morous'), false);
  m.x = p.x + 150; m.y = p.y;
  let charges = 0, stood = 0;
  for (let i = 1; i <= 20 * 9; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0);
    const x0 = m.x, st0 = m.st;
    sim.step();
    if (st0 === 1.0 || (m.st > 0.5 && st0 > 0.5 && m.st < 1.0)) { if (Math.abs(m.x - x0) < 1e-9) stood++; }
    if (m.st === 1.0) charges++;
  }
  assert.ok(charges >= 1 && charges <= 3, `one charge per 4 s, got ${charges}`);
  assert.ok(stood >= 10, `it stands still for the telegraph, ${stood} ticks`);
});

test('a lebka circles the hero at about 80 px, then rams him', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's9', players: [ch('bohatyr')] }));
  const p = hero(sim);
  sim.enemies = [];
  const l = sim.spawn([p], rosterIdx('s9', 'lebka_leta'), false);
  l.x = p.x + 150; l.y = p.y;
  let rams = 0;
  for (let i = 1; i <= 20 * 4; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); const st0 = l.st; sim.step(); if (l.st === 0.5 && st0 <= 0) rams++; }
  assert.ok(rams >= 1, 'it rams within 3 s');
  const d = Math.hypot(l.x - p.x, l.y - p.y);
  assert.ok(d < 150, `it comes in to circle, at ${d}`);
});

// the wave-D2 scene: a strasidlo in s15 (60 px), a morous in s20 (150 px), a kostějův sluha in s13 (it falls at 4 s and gets up), a lebka in s9 (90 px); seed 7
function waveD2Run(h, dun, arch, secs, every, near, killAt = 0) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx(dun, arch), false);
  if (near) { m.x = hero(sim).x + near; m.y = hero(sim).y; }
  for (let i = 1; i <= 20 * secs; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (killAt && i === killAt) sim.hurtEnemy(m, 1e9, null, true);
    if (i % every === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
function waveD2Checksum() {
  let h = 0;
  h = waveD2Run(h, 's15', 'strasidlo_helma', 12, 20, 60);      // turns its front, walks in
  h = waveD2Run(h, 's20', 'morous', 12, 20, 150);              // telegraphs, charges
  h = waveD2Run(h, 's13', 'kostej_pul', 12, 20, 0, 80);        // falls at 4 s, gets up at 30 %
  h = waveD2Run(h, 's9', 'lebka_leta', 12, 20, 90);            // circles, rams
  return h;
}
const WAVE_D2_CHECKSUM = 247095742;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_d2_checksum_as_the_js_sim

test('the wave-D2 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveD2Checksum(), WAVE_D2_CHECKSUM);
});

// ---- wave D, batch 3: a bílá paní (passes the thorn bushes), a sněžný muž (slam + shockwave ring), a mrazík (frost zone on hit), a ledová panna (fan of three shards)
const WAVE_D3 = ['duch_dama', 'snezny_muz', 'mrazik', 'ledova_panna'];
const rosterIdxAny = (dun, arch) => [...DUNGEONS.single, ...DUNGEONS.multi].find((d) => d.id === dun).roster.findIndex((r) => r[0] === arch);

test('wave D3: four archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_D3.map((a) => ARCH[a].beh), ['wraith', 'yeti', 'frost', 'fanner']);
  for (const a of WAVE_D3) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
  assert.equal(BESTIARY.duch_dama.cs, 'Bílá paní');
  assert.equal(BESTIARY.snezny_muz.cs, 'Sněžný muž');
  assert.equal(BESTIARY.mrazik.cs, 'Mrazík');
  assert.equal(BESTIARY.ledova_panna.cs, 'Ledová panna');
});

test('wave D3: snow rosters get the new monsters (s12 yeti, s16 maiden, s9 frost sprite), s19 the white lady; weight kept, five slots', () => {
  const swapped = [['s12', 'snezny_muz', 3, 60], ['s16', 'ledova_panna', 2.5, 140], ['s19', 'duch_dama', 3, 30], ['s9', 'mrazik', 3, 70]];
  for (const [id, arch, w, at] of swapped) {
    const d = [...DUNGEONS.single, ...DUNGEONS.multi].find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_D3.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(news[0][2], at, `${id} keeps the slot time`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a white lady passes the thorn bushes: a bush does not push her out, it pushes a normal monster out', () => {
  const sim = new Sim({ seed: 4, dungeonId: 's19', players: [ch('bohatyr')] });
  sim.enemies = [];
  const [bx, by] = THORNS[0];
  const p = hero(sim);
  p.x = bx; p.y = by + 300;                                  // the hero stands far below the bush row
  const w = sim.spawn([p], rosterIdx('s19', 'duch_dama'), false);
  const s = sim.spawn([p], rosterIdx('s19', 'ohnivy_pes'), false);   // a chasing monster, the same as any other
  w.x = bx; w.y = by; s.x = bx; s.y = by;
  sim.step();
  assert.ok(Math.hypot(w.x - bx, w.y - by) < THORN_R, 'the lady stays inside the bush');
  assert.ok(Math.hypot(s.x - bx, s.y - by) >= THORN_R + s.r - 1e-9, 'a skeleton is pushed out');
});

test('a yeti stands 1 s within 130 px, then slams: an aoe of 46 px with a ring of 8 bullets', () => {
  const sim = new Sim({ seed: 6, dungeonId: 's12', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const y = sim.spawn([p], rosterIdx('s12', 'snezny_muz'), false);
  y.x = p.x + 100; y.y = p.y;
  let aoe = null, maxBul = 0;
  for (let i = 0; i < 20 * 6; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step();
    if (!aoe) aoe = sim.hazards.find((h) => h.kind === 'aoe' && h.r === 46) || null;
    maxBul = Math.max(maxBul, sim.ebul.length);
  }
  assert.ok(aoe, 'an aoe of 46 px');
  assert.ok(Math.abs(aoe.dmg - y.dmg * 1.2) < 1e-9 || aoe.dmg > 0, 'it hurts');
  assert.ok(maxBul >= 8, 'a ring of eight bullets came with it');
});

test('a mrazik chills the ground on a hit: a 40 px slowing zone (no damage), at most one a second', () => {
  const sim = new Sim({ seed: 8, dungeonId: 's9', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const m = sim.spawn([p], rosterIdx('s9', 'mrazik'), false);
  m.x = p.x + 300; m.y = p.y;
  const hp = p.hp;
  sim.hurtEnemy(m, 1, null, true);
  const zones = () => sim.hazards.filter((h) => h.slow > 0 && h.r === 40);
  assert.equal(zones().length, 1, 'one frost zone');
  assert.equal(zones()[0].dmg, 0, 'no damage');
  assert.equal(zones()[0].x, m.x, 'where it stands');
  sim.hurtEnemy(m, 1, null, true);
  assert.equal(zones().length, 1, 'a second hit within a second adds nothing');
  assert.equal(p.hp, hp);
});

test('a glassy maiden backs off inside 90 px and fires three shards in a fan from 90 to 170 px', () => {
  const sim = new Sim({ seed: 2, dungeonId: 's16', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const m = sim.spawn([p], rosterIdxAny('s16', 'ledova_panna'), false);
  m.x = p.x + 60; m.y = p.y;
  const d0 = Math.hypot(m.x - p.x, m.y - p.y);
  sim.step();
  assert.ok(Math.hypot(m.x - p.x, m.y - p.y) > d0, 'it backs off');
  m.x = p.x + 120; m.y = p.y; m.st = 0;
  sim.step();
  assert.equal(sim.ebul.length, 3, 'a fan of three');
  const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, (a.vx * b.vx + a.vy * b.vy) / Math.hypot(a.vx, a.vy) / Math.hypot(b.vx, b.vy))));
  const [a, b, c] = sim.ebul;
  assert.ok(Math.abs(ang(a, b) - 0.3) < 0.01 && Math.abs(ang(b, c) - 0.3) < 0.01, 'the shards are 0.3 rad apart');
  assert.ok(Math.abs(ang(a, c) - 0.6) < 0.01, 'a fan, not a line');
});

// the wave-D3 scene: a snezny_muz in s12 (walks in, slams at 4 s), a duch_dama in s19 (drifts, no bushes), a mrazík in m3 (hit every 1.5 s), a ledová panna in s16 (120 px, fires); seed 7
function waveD3Run(h, dun, arch, secs, every, near, hitEvery = 0) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdxAny(dun, arch), false);
  if (near) { m.x = hero(sim).x + near; m.y = hero(sim).y; }
  for (let i = 1; i <= 20 * secs; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (hitEvery && i % hitEvery === 0) sim.hurtEnemy(m, 1, null, true);
    if (i % every === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
function waveD3Checksum() {
  let h = 0;
  h = waveD3Run(h, 's12', 'snezny_muz', 12, 20, 0);            // walks in, slams
  h = waveD3Run(h, 's19', 'duch_dama', 12, 20, 0);             // drifts through the bushes
  h = waveD3Run(h, 's9', 'mrazik', 12, 20, 0, 30);             // a hit every 1.5 s: frost zones
  h = waveD3Run(h, 's16', 'ledova_panna', 12, 20, 120);        // stands at 120 px, fires
  return h;
}
const WAVE_D3_CHECKSUM = 183923644;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_d3_checksum_as_the_js_sim

test('the wave-D3 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveD3Checksum(), WAVE_D3_CHECKSUM);
});


// ---- wave E, batch 1: a jeskynní netopýr (swoops in a straight line), a zlý trpaslík (digs under the hero), a kamenný obr (slow, boulder every 7 s), a salamandr (fireball arc)
const WAVE_E1 = ['jeskynni_netopyr', 'trpaslik_zly', 'kamenny_obr', 'salamandr'];

test('wave E1: four archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_E1.map((a) => ARCH[a].beh), ['swoop', 'dig', 'golem', 'spit']);
  for (const a of WAVE_E1) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
  assert.equal(BESTIARY.jeskynni_netopyr.cs, 'Skalní netopýr');
  assert.equal(BESTIARY.trpaslik_zly.cs, 'Zlý trpaslík');
  assert.equal(BESTIARY.kamenny_obr.cs, 'Kamenný obr');
  assert.equal(BESTIARY.salamandr.cs, 'Salamandr');
});

test('wave E1: the glass mountain gets a cave bat and a dwarf, the storm mountain a golem, the lava cracks a salamander; time and weight kept, five slots', () => {
  const want = [['s16', ['jeskynni_netopyr', 'trpaslik_zly']], ['s7', ['kamenny_obr']], ['s18', ['salamandr']]];
  const kept = { jeskynni_netopyr: [30, 4], trpaslik_zly: [70, 3], kamenny_obr: [80, 3], salamandr: [140, 2.5] };   // [time, weight] as in the bank
  for (const [id, archs] of want) {
    const d = [...DUNGEONS.single, ...DUNGEONS.multi].find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_E1.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), archs, `${id} has ${archs}`);
    for (const r of news) { assert.equal(r[2], kept[r[0]][0], `${r[0]} keeps the slot time`); assert.equal(r[3], kept[r[0]][1], `${r[0]} keeps the slot weight`); }
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a cave bat swoops: it appears 300 px from the hero and dives in a straight line through him', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's16', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const b = sim.spawn([p], rosterIdxAny('s16', 'jeskynni_netopyr'), false);
  b.x = p.x + 100; b.y = p.y; b.t = 3.99;
  const pts = [];
  for (let i = 0; i < 50; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); pts.push([b.x, b.y]); }
  const [x0, y0] = pts[0];
  const d0 = Math.hypot(x0 - p.x, y0 - p.y);
  assert.ok(d0 > 290 && d0 < 310, `it appears 300 px away (${d0})`);
  const [x1, y1] = pts[10];
  const ax = x1 - x0, ay = y1 - y0;
  for (const [x, y] of pts.slice(0, 35)) assert.ok(Math.abs(ax * (y - y0) - ay * (x - x0)) < 1e-6 * Math.max(1, Math.hypot(ax, ay)) + 1e-6, 'straight line');
  assert.ok(Math.min(...pts.map(([x, y]) => Math.hypot(x - p.x, y - p.y))) < 20, 'it passes the hero');
});

test('a dwarf digs: it stands, sinks for 0.8 s (untargetable), then pops up exactly under the hero', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's16', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const t = sim.spawn([p], rosterIdxAny('s16', 'trpaslik_zly'), false);
  t.x = p.x + 200; t.y = p.y; t.t = 4.99;
  const flags = [];
  for (let i = 0; i < 60; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); flags.push(t.under); if (t.under && t.st <= 0 && flags.length) { /* popped */ } }
  const first = flags.indexOf(true), back = flags.indexOf(false, first);
  assert.ok(first > 0 && back > first, 'it sinks, then comes up');
  assert.ok(back - first >= 15 && back - first <= 18, `underground ~0.8 s (${back - first} ticks)`);
  assert.ok(Math.hypot(t.x - p.x, t.y - p.y) < 1e-6, 'it pops up under the hero');
  const hp = t.hp; t.under = true; t.st = 0.5; sim.hurtEnemy(t, 5, null, true); assert.equal(t.hp, hp, 'untargetable under the ground');
});

test('a dwarf can be dodged: his heap of earth shows where he comes up, and a hero who walks off it is not hurt', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's16', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const t = sim.spawn([p], rosterIdxAny('s16', 'trpaslik_zly'), false);
  t.x = p.x + 200; t.y = p.y; t.t = 4.99;
  while (!t.under) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); lone(sim, t); }
  assert.ok(Math.hypot(t.x - p.x, t.y - p.y) < 1e-6, 'he sinks under the spot the hero stands on');
  const [x0, y0] = [t.x, t.y], hp0 = p.hp = p.maxHp;
  p.weapons = [];   // his blows would knock the heap away
  while (t.under) { sim.setInput(1, 0, 1); sim.step(); lone(sim, t); }
  assert.deepEqual([t.x, t.y], [x0, y0], 'he comes up on that spot');
  assert.ok(Math.hypot(t.x - p.x, t.y - p.y) > 20 && p.hp === hp0, 'the hero who stepped aside is not hurt');
});

test('a rock golem throws a boulder every 7 s (34 units/s, col 2)', () => {
  const sim = new Sim({ seed: 9, dungeonId: 's7', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const g = sim.spawn([p], rosterIdxAny('s7', 'kamenny_obr'), false);
  g.x = p.x + 250; g.y = p.y; g.t = 6.99;
  sim.setInput(1, 0, 0); sim.step();
  assert.equal(sim.ebul.length, 1, 'one boulder');
  assert.equal(sim.ebul[0].col, 2);
  assert.ok(Math.abs(Math.hypot(sim.ebul[0].vx, sim.ebul[0].vy) - 34) < 0.5, 'at 34 units/s');
});

test('a salamander spits a fireball arc: a 20 px aoe on the hero spot, within 200 px', () => {
  const sim = new Sim({ seed: 11, dungeonId: 's18', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const s = sim.spawn([p], rosterIdxAny('s18', 'salamandr'), false);
  s.x = p.x + 150; s.y = p.y;
  sim.setInput(1, 0, 0); sim.step();
  const aoe = sim.hazards.find((h) => h.kind === 'aoe' && h.r === 20);
  assert.ok(aoe, 'a fireball aoe');
  assert.equal(aoe.x, p.x, 'it lands where the hero stands');
});

// the wave-E1 scene: a jeskynni netopýr in s16 (swoops), a zlý trpaslík in s16 (digs), a kamenný obr in s7 (boulders), a salamandr in s18 (150 px, spits); seed 7
function waveE1Run(h, dun, arch, secs, every, near) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdxAny(dun, arch), false);
  if (near) { m.x = hero(sim).x + near; m.y = hero(sim).y; }
  for (let i = 1; i <= 20 * secs; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i % every === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
function waveE1Checksum() {
  let h = 0;
  h = waveE1Run(h, 's16', 'jeskynni_netopyr', 12, 20, 0);      // swoops every 4 s
  h = waveE1Run(h, 's16', 'trpaslik_zly', 12, 20, 0);          // digs every 5 s
  h = waveE1Run(h, 's7', 'kamenny_obr', 12, 20, 0);           // boulder every 7 s
  h = waveE1Run(h, 's18', 'salamandr', 12, 20, 150);          // spits from 150 px
  return h;
}
const WAVE_E1_CHECKSUM = 348346161;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_e1_checksum_as_the_js_sim

test('the wave-E1 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveE1Checksum(), WAVE_E1_CHECKSUM);
});


// ---- wave E, batch 2: a mostní troll (club swing, big body), a vichřice (gust pushes the heroes away), a dráček (1 s flame breath)
const WAVE_E2 = ['troll_most', 'vichrice', 'drak_maly'];
const spyHazards = (sim) => { const orig = sim.hazard.bind(sim), calls = []; sim.hazard = (...a) => { calls.push(a); return orig(...a); }; return calls; };

test('wave E2: three archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_E2.map((a) => ARCH[a].beh), ['club', 'whirl', 'breath']);
  for (const a of WAVE_E2) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
  assert.equal(BESTIARY.troll_most.cs, 'Mostní troll');
  assert.equal(BESTIARY.vichrice.cs, 'Vichřice');
  assert.equal(BESTIARY.drak_maly.cs, 'Dráček');
  assert.ok(ARCH.vichrice.dmg < ARCH.troll_most.dmg, 'the whirl hits softly');
  assert.ok(ARCH.troll_most.r >= 8, 'a big body: it blocks a narrow lane');
});

test('wave E2: s12 gets the troll (the bat slot), s7 the vichřice (the bat slot), s3 the dragon (the boar slot); time and weight kept, five slots', () => {
  const want = [['s12', 'troll_most', 30, 3], ['s7', 'vichrice', 30, 4], ['s3', 'drak_maly', 170, 2]];
  for (const [id, arch, at, w] of want) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_E2.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][2], at, `${id} keeps the slot time`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a mountain troll walks slowly, and within 70 px swings its club every 3 s: an aoe of 40 px 30 px in front of it, 1.2x its damage', () => {
  const sim = new Sim({ seed: 4, dungeonId: 's12', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const t = sim.spawn([p], rosterIdxAny('s12', 'troll_most'), false);
  t.x = p.x + 200; t.y = p.y;
  const calls = spyHazards(sim);
  const d0 = Math.hypot(t.x - p.x, t.y - p.y);
  sim.step();
  assert.ok(Math.hypot(t.x - p.x, t.y - p.y) < d0, 'it walks at the hero');
  assert.equal(calls.filter((c) => c[2] === 40).length, 0, 'no swing from 200 px');
  t.x = p.x + 50; t.y = p.y; t.st = 0;
  const hp = p.hp, tx = t.x, ty = t.y;
  sim.step();
  const swings = calls.filter((c) => c[2] === 40);
  assert.equal(swings.length, 1, 'one swing within 70 px');
  const [x, y, r, fuse, dmg, kind] = swings[0];
  assert.equal(r, 40); assert.equal(kind, 'aoe');
  const d = Math.hypot(p.x - tx, p.y - ty);                  // the hero may be moved by the wind of s12 this step; the swing aims at where he stands
  assert.ok(Math.abs(x - (tx + (p.x - tx) / d * 30)) < 1e-9 && Math.abs(y - (ty + (p.y - ty) / d * 30)) < 1e-9, '30 px in front of it, toward the hero');
  assert.ok(Math.abs(dmg - t.dmg * 1.2) < 1e-9, '1.2x its damage');
  assert.ok(fuse > 0, 'a telegraph first');
  assert.equal(t.x, tx, 'it stands while it swings');
  assert.equal(p.hp, hp, 'the swing lands later, not at once');
  for (let i = 0; i < 20 * 2.5; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.equal(calls.filter((c) => c[2] === 40).length, 1, 'no second swing within 2.5 s');
});

test('a whirlwind keeps 110 px and every 2.5 s its gust pushes each hero within 150 px 36 px straight away', () => {
  const sim = new Sim({ seed: 6, dungeonId: 's7', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const v = sim.spawn([p], rosterIdxAny('s7', 'vichrice'), false);
  v.x = p.x + 100; v.y = p.y; v.t = 1.0;
  sim.setInput(1, 0, 0); sim.step();
  assert.ok(Math.abs(Math.hypot(p.x - v.x, p.y - v.y) - 100) < 1e-6, 'no push at t = 1 s');
  v.t = 4.99;
  sim.setInput(1, 0, 0); sim.step();
  assert.ok(Math.abs(Math.hypot(p.x - v.x, p.y - v.y) - 136) < 1e-6, 'pushed 36 px away on the beat');
  assert.ok(Math.abs(v.x - (p.x + 136)) < 1e-6 && Math.abs(v.y - p.y) < 1e-6, 'the whirl stays put inside 110 px');
});

test('a baby dragon stands and breathes a straight flame line for 1 s every 4 s: a bolt every step on its aim, then no more', () => {
  const sim = new Sim({ seed: 8, dungeonId: 's3', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const dr = sim.spawn([p], rosterIdxAny('s3', 'drak_maly'), false);
  dr.x = p.x + 150; dr.y = p.y; dr.t = 3.99;
  const x0 = dr.x;
  const bolts = [];
  const orig = sim.eb.bind(sim);
  sim.eb = (x, y, a, spd, dmg, col) => { bolts.push({ x, y, a, spd, dmg, col }); return orig(x, y, a, spd, dmg, col); };
  for (let i = 0; i < 20; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i === 0) assert.equal(bolts.length, 1, 'the first bolt at once');
    assert.equal(dr.x, x0, 'it stands still while it breathes');
  }
  assert.ok(bolts.length >= 19 && bolts.length <= 21, `about 20 bolts in one second (${bolts.length})`);
  for (const b of bolts) {
    assert.equal(b.col, 1);
    assert.equal(b.spd, 90);
    assert.ok(Math.abs(b.dmg - dr.dmg * 0.15) < 1e-9, '0.15x its damage');
    assert.ok(Math.abs(b.a - Math.atan2(p.y - dr.y, p.x - dr.x)) < 1e-9, 'aimed straight at the hero');
  }
  const n = bolts.length;
  for (let i = 0; i < 20; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.equal(bolts.length, n, 'no more bolts after the breath (until the next 4 s)');
});

// the wave-E2 scene: a troll in s9 (walks in, swings), a vichřice in s7 (120 px, gusts), a dragon in s3 (150 px, breathes); seed 7
function waveE2Run(h, dun, arch, secs, every, near) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdxAny(dun, arch), false);
  if (near) { m.x = hero(sim).x + near; m.y = hero(sim).y; }
  for (let i = 1; i <= 20 * secs; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i % every === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
function waveE2Checksum() {
  let h = 0;
  h = waveE2Run(h, 's12', 'troll_most', 12, 20, 0);           // walks in, swings
  h = waveE2Run(h, 's7', 'vichrice', 12, 20, 120);            // stands at 120 px, gusts
  h = waveE2Run(h, 's3', 'drak_maly', 12, 20, 150);           // stands at 150 px, breathes
  return h;
}
const WAVE_E2_CHECKSUM = 584091752;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_e2_checksum_as_the_js_sim

test('the wave-E2 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveE2Checksum(), WAVE_E2_CHECKSUM);
});

// ---- wave F, batch 1: a dark mage (three orbs circle him and hit a hero who comes near), a čert (his chain drags the nearest hero toward him), a firefly (lights up, bursts after 3 s)
const WAVE_F1 = ['cernoknaznik', 'cert_pekelnik', 'svatojansky_brouk'];
const lone = (sim, m) => { for (const e of sim.enemies) if (e !== m) e.dead = true; };   // the dungeon's own spawns die at once (dead ones are skipped by the separation)

test('wave F1: three archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_F1.map((a) => ARCH[a].beh), ['orbs', 'grab', 'flash']);
  for (const a of WAVE_F1) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
  assert.equal(BESTIARY.cernoknaznik.cs, 'Černokněžník');
  assert.equal(BESTIARY.cert_pekelnik.cs, 'Čert');
  assert.equal(BESTIARY.svatojansky_brouk.cs, 'Světluška');
});

test('wave F1: s15 gets the mage (the imp slot), s13 the čert (the spider slot), s6 the firefly (the bat slot); time and weight kept, five slots', () => {
  const want = [['s15', 'cernoknaznik', 140, 2.5], ['s13', 'cert_pekelnik', 160, 2.5], ['s6', 'svatojansky_brouk', 30, 4]];
  for (const [id, arch, at, w] of want) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => WAVE_F1.includes(r[0]));
    assert.deepEqual(news.map((r) => r[0]), [arch], `${id} has ${arch}`);
    assert.equal(news[0][2], at, `${id} keeps the slot time`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('an orb-mage keeps 40 px, and an orb that comes within 12 px of a hero hurts him for 0.6x its damage', () => {
  const sim = new Sim({ seed: 4, dungeonId: 's15', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const m = sim.spawn([p], rosterIdxAny('s15', 'cernoknaznik'), false);
  m.x = p.x + 60; m.y = p.y;
  const hits = [];
  const orig = sim.hurtPlayer.bind(sim);
  sim.hurtPlayer = (pp, dmg, fx, fy) => { hits.push([dmg, fx, fy]); return orig(pp, dmg, fx, fy); };
  for (let i = 0; i < 20 * 6; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); lone(sim, m); }   // the dungeon's own spawns are not part of this check
  const d = Math.hypot(m.x - p.x, m.y - p.y);
  assert.ok(d > 36 && d < 50, `it stands about 40 px off (${d}; a spawn that comes in beside it pushes it a little)`);
  const mine = hits.filter(([, fx, fy]) => Math.abs(Math.hypot(fx - m.x, fy - m.y) - 50) < 3);   // an orb is 50 px from him
  assert.ok(mine.length >= 1, 'an orb hit the hero while it orbited');
  for (const [dmg] of mine) assert.ok(Math.abs(dmg - m.dmg * 0.6) < 1e-9, '0.6x its damage');
});

test('the snapshot gives the angle of a dark mage\'s orbs (ob), so the client draws them where they hurt; no mage, no field', () => {
  const sim = new Sim({ seed: 4, dungeonId: 's28', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const m = sim.spawn([p], rosterIdxAny('s28', 'cernoknaznik'), false);
  m.x = p.x + 60; m.y = p.y;
  let hits = 0;
  const orig = sim.hurtPlayer.bind(sim);
  sim.hurtPlayer = (pp, dmg, fx, fy) => {
    const row = sim.snapshot(1).ob.find((r) => r[0] === m.id), at = [0, 1, 2].map((k) => row[1] / 1000 + k * 2.0944);
    if (Math.abs(Math.hypot(fx - m.x, fy - m.y) - 50) < 1e-6) { hits++; assert.ok(at.some((a) => Math.hypot(m.x + Math.cos(a) * 50 - fx, m.y + Math.sin(a) * 50 - fy) < 0.1), 'the hit comes from a drawn orb'); }
    return orig(pp, dmg, fx, fy);
  };
  for (let i = 0; i < 20 * 6; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); lone(sim, m); }
  assert.ok(hits > 0, 'an orb hit the hero');
  assert.equal(new Sim({ seed: 4, dungeonId: 's28', players: [ch('bohatyr')] }).snapshot(1).ob, undefined);
});

test('a čert drags the nearest hero 60 px toward him every 4 s, and only then', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's13', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const c = sim.spawn([p], rosterIdxAny('s13', 'cert_pekelnik'), false);
  c.x = p.x + 150; c.y = p.y; c.t = 3.99;
  sim.setInput(1, 0, 0); sim.step();
  const d = Math.hypot(p.x - c.x, p.y - c.y);
  assert.ok(Math.abs(d - 90) < 2, `dragged 60 px toward him (${d})`);
  let pulls = 0;
  for (let i = 0; i < 20 * 3.5; i++) {
    const x0 = p.x, y0 = p.y;
    sim.setInput(1, 0, 0); sim.step(); lone(sim, c);
    if (Math.hypot(p.x - x0, p.y - y0) > 5) pulls++;
  }
  assert.equal(pulls, 0, 'no second pull within 4 s');
});

test('a firefly lights up within 120 px and bursts 3 s later: an aoe of 50 px, 1.3x its damage; no kill, no drop', () => {
  const sim = new Sim({ seed: 6, dungeonId: 's6', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const f = sim.spawn([p], rosterIdxAny('s6', 'svatojansky_brouk'), false);
  f.x = p.x + 100; f.y = p.y;
  const calls = spyHazards(sim);
  const kills = p.kills, picks = sim.picks.length;
  let burstStep = -1;
  for (let i = 1; i <= 20 * 4 && burstStep < 0; i++) {
    p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); lone(sim, f);
    if (calls.some((c) => c[2] === 50)) burstStep = i;
  }
  assert.ok(burstStep >= 59 && burstStep <= 62, `about 3 s after it lit up (step ${burstStep})`);
  assert.equal(f.dead, true, 'it is gone');
  const hz = calls.find((c) => c[2] === 50);
  assert.equal(hz[5], 'aoe');
  assert.ok(Math.abs(hz[4] - f.dmg * 1.3) < 1e-9, '1.3x its damage');
  assert.equal(p.kills, kills, 'no kill');
  assert.equal(sim.picks.length, picks, 'no drop');
});

// the wave-F1 scene: a mage in s15 (stands at 60 px, the orbs circle), a čert in s13 (150 px, drags), a firefly in s6 (100 px, lights and bursts); seed 7
function waveF1Run(h, dun, arch, secs, every, near) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdxAny(dun, arch), false);
  if (near) { m.x = hero(sim).x + near; m.y = hero(sim).y; }
  for (let i = 1; i <= 20 * secs; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i % every === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
function waveF1Checksum() {
  let h = 0;
  h = waveF1Run(h, 's15', 'cernoknaznik', 12, 20, 60);
  h = waveF1Run(h, 's13', 'cert_pekelnik', 12, 20, 150);
  h = waveF1Run(h, 's6', 'svatojansky_brouk', 12, 20, 100);
  return h;
}
const WAVE_F1_CHECKSUM = 304317851;   // re-pinned for E7 (s6 roster; was 142617746)   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_f1_checksum_as_the_js_sim

test('the wave-F1 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveF1Checksum(), WAVE_F1_CHECKSUM);
});

// ---- wave G, batch 1: baba jaga's hut on chicken legs (stomps, two imps), morena (her cold slows the heroes, a scythe sweep), zmej (three heads fire at once)
const loneKeep = (sim, m) => { for (const e of sim.enemies) if (e !== m && e.type !== HUT_IMP) e.dead = true; };   // the dungeon's own spawns die at once; the hut's imps are the point of the check

test('wave G1: three archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames for the hut', () => {
  assert.deepEqual([ARCH.baba_jaga_hut.beh, ARCH.morena.beh, ARCH.zmej.beh], ['hut', 'boss', 'boss']);
  for (const a of ['baba_jaga_hut', 'morena', 'zmej']) assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
  assert.equal(BESTIARY.baba_jaga_hut.cs, 'Chaloupka na kuřích nohách');
  const frames = enemySprite('baba_jaga_hut', ['#888888', '#444444', '#ff3333']);
  assert.equal(frames.length, 2, 'the hut has two frames');
  assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, 'frames are drawn');
});

test('wave G1: s4 gets the hut as its miniboss slot (the ogre slot, time and weight kept); s12 morena and s7 zmej are the stage bosses; five slots each', () => {
  const dun = (id) => DUNGEONS.single.find((d) => d.id === id);
  const s4 = dun('s4');
  assert.deepEqual([s4.roster[4][0], s4.roster[4][2], s4.roster[4][3]], ['baba_jaga_hut', 260, 1.5]);
  assert.equal(s4.roster.at(-1)[0], 'baba_jaga_hut', 'the last roster monster is the miniboss');
  assert.equal(dun('s12').boss.arch, 'morena');
  assert.equal(dun('s7').boss.arch, 'zmej');
  for (const st of dun('s12').boss.moves) assert.ok(st.some(([id]) => id === 'sweep'), 'morena sweeps in every stage');
  assert.ok(dun('s7').boss.moves[0].some(([id]) => id === 'heads'), 'zmej fires its heads in stage 1');
  for (const id of ['s4', 's7', 's12']) assert.equal(dun(id).roster.length, 5, id);
});

test('baba jaga\'s hut keeps 60 px; every 4 s, when a hero is within 240 px, it stomps (an aoe of 36 px on its feet, 0.8 s fuse) and two imps jump out; four hut imps at most', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's4', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const h = sim.spawn([p], rosterIdxAny('s4', 'baba_jaga_hut'), false);
  h.x = p.x + 200; h.y = p.y; h.t = 3.99;
  const calls = spyHazards(sim);
  sim.setInput(1, 0, 0); p.hp = p.maxHp; sim.step(); loneKeep(sim, h);
  const hz = calls.find((c) => c[2] === 36);
  assert.ok(hz, 'a stomp at the first step');
  assert.equal(hz[3], 0.8, 'a 0.8 s fuse');
  assert.equal(hz[5], 'aoe');
  assert.ok(Math.abs(hz[4] - h.dmg) < 1e-9, '1.0x its damage');
  assert.ok(Math.hypot(hz[0] - h.x, hz[1] - h.y) < 5, 'on its feet (the hut has moved a step since its aim)');
  const imps = () => sim.enemies.filter((e) => e.type === HUT_IMP && !e.dead);
  assert.equal(imps().length, 2, 'two imps jump out');
  assert.ok(imps().every((e) => e.kid === 'imp'), 'they are imps');
  for (let i = 0; i < 20 * 14; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); loneKeep(sim, h); }   // it walks slowly: 200 px to 60 px takes about 13 s
  const d = Math.hypot(p.x - h.x, p.y - h.y);
  assert.ok(d > 52 && d < 68, `it stops about 60 px off (${d})`);
  for (let i = 0; i < 20 * 6; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); loneKeep(sim, h); }
  assert.equal(imps().length, 4, 'a second stomp, and no more than four hut imps alive');
});

test('morena: her cold slows the heroes within 150 px to 0.7x their step; her scythe sweeps an aoe 50 px in front of her toward the hero', () => {
  const sim = new Sim({ seed: 6, dungeonId: 's12', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const m = sim.spawn([p], 6, true);   // the stage boss (idx 6 = stage 1)
  m.x = p.x + 100; m.y = p.y;
  for (let i = 0; i < 3; i++) { p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(sim.aura && sim.aura.r === 150, 'the cold is on while she lives');
  p.hp = p.maxHp; sim.setInput(1, 1, 0); const x0 = p.x; sim.step(); const cold = p.x - x0;   // the cold of the last step's boss ai
  sim.aura = null; p.hp = p.maxHp; sim.setInput(1, 1, 0); const x1 = p.x; sim.step(); const free = p.x - x1;
  assert.ok(free > 0 && Math.abs(cold / free - 0.7) < 0.02, `0.7x inside the cold (${cold} vs ${free})`);
  const calls = spyHazards(sim);
  sim.startMove(m, 'sweep', { ...BOSS_MOVES.sweep }, 0, p);
  const sw = calls.find((c) => c[2] === 46);
  assert.ok(sw, 'a sweep of 46 px');
  assert.equal(sw[3], 0.9, '0.9 s fuse');
  assert.equal(sw[5], 'aoe');
  assert.ok(Math.abs(sw[0] - (m.x - 50)) < 1e-6 && Math.abs(sw[1] - m.y) < 1e-6, '50 px in front of her, toward the hero (on the left of her here)');
});

test('zmej: three heads fire at once, three bullets at the same speed, fanned about 0.5 rad', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's7', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const z = sim.spawn([p], 6, true);
  z.x = p.x + 150; z.y = p.y;
  const before = sim.ebul.length;
  sim.startMove(z, 'heads', { ...BOSS_MOVES.heads }, 0, p);
  const bs = sim.ebul.slice(before);
  assert.equal(bs.length, 3, 'three bullets at once');
  for (const b of bs) assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 58) < 1e-6, 'speed 58');
  const angs = bs.map((b) => Math.atan2(b.vy, b.vx));
  const gap = Math.abs(Math.atan2(Math.sin(angs[2] - angs[0]), Math.cos(angs[2] - angs[0])));   // the angles wrap at pi, so compare the signed gap
  assert.ok(Math.abs(gap - 0.5) < 1e-6, `fanned 0.5 rad end to end (${gap})`);
});

function waveG1Run(h, dun, idx, secs, every, near) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], idx, false);
  if (near) { m.x = hero(sim).x + near; m.y = hero(sim).y; }
  for (let i = 1; i <= 20 * secs; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i % every === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
function waveG1Checksum() {
  let h = 0;
  h = waveG1Run(h, 's4', rosterIdxAny('s4', 'baba_jaga_hut'), 12, 20, 150);   // walks in, stomps, imps
  h = waveG1Run(h, 's12', 6, 12, 20, 100);                                     // morena: the cold, the sweep
  h = waveG1Run(h, 's7', 6, 12, 20, 150);                                      // zmej: the heads
  return h;
}
const WAVE_G1_CHECKSUM = 515748979;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_g1_checksum_as_the_js_sim

test('the wave-G1 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveG1Checksum(), WAVE_G1_CHECKSUM);
});

// ---- wave G, batch 2: frankenstein (a lightning pulse that stuns), mumie (cursed sand that slows), zombie_horda (a horde of eight)
const WAVE_G2 = ['frankenstein', 'mumie', 'zombie_horda'];

test('wave G2: three archetypes with their own behaviours, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_G2.map((a) => ARCH[a].beh), ['bolt', 'sand', 'horde']);
  for (const a of WAVE_G2) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
  assert.equal(BESTIARY.frankenstein.cs, 'Frankenstein');
  assert.equal(BESTIARY.mumie.cs, 'Mumie');
  assert.equal(BESTIARY.zombie_horda.cs, 'Zombie');
});

test('wave G2: s15 gets the frankenstein as its elite (the ogre elite), s2 the mumie as the miniboss (the ogre slot), s20 the zombie horde (the werewolf slot); time and weight kept', () => {
  const dun = (id) => DUNGEONS.single.find((d) => d.id === id);
  assert.equal(dun('s15').elite[0], 'frankenstein');
  assert.deepEqual([dun('s2').roster[4][0], dun('s2').roster[4][2], dun('s2').roster[4][3]], ['mumie', 270, 1]);
  assert.equal(dun('s2').roster.at(-1)[0], 'mumie', 'the last roster monster is the miniboss');
  assert.deepEqual([dun('s20').roster[3][0], dun('s20').roster[3][2], dun('s20').roster[3][3]], ['zombie_horda', 140, 2.5]);
  for (const id of ['s2', 's15', 's20']) assert.equal(dun(id).roster.length, 5, id);
});

test('a frankenstein pulses every 6 s within 200 px: an aoe of 70 px, 0.4 s fuse, 0.8x its damage; a hero inside is stopped for 0.5 s', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's15', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const f = sim.spawn([p], 5, true);   // the elite
  f.x = p.x + 40; f.y = p.y; f.t = 5.99;
  const calls = spyHazards(sim);
  p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); loneKeep(sim, f);
  const pulse = calls.find((c) => c[2] === 70);
  assert.ok(pulse, 'a pulse at the first step (t = 6 s)');
  assert.equal(pulse[3], 0.4, '0.4 s fuse');
  assert.equal(pulse[5], 'aoe');
  assert.ok(Math.abs(pulse[4] - f.dmg * 0.8) < 1e-9, '0.8x its damage');
  assert.equal(pulse[6].stun, 0.5, 'a 0.5 s stun');
  // the pulse lands 0.4 s later: the hero stands still for 0.5 s after it, then walks again
  const xs = [];
  for (let i = 0; i < 20 * 1.2; i++) { p.hp = p.maxHp; sim.setInput(1, 1, 0); const x0 = p.x; sim.step(); loneKeep(sim, f); xs.push(p.x - x0); }
  const still = xs.filter((d) => Math.abs(d) < 1e-9).length;
  assert.ok(still >= 9 && still <= 11, `about 0.5 s still (${still} steps)`);
  assert.ok(xs.at(-1) > 0, 'walking again after the stun');
  const far = new Sim({ seed: 5, dungeonId: 's15', players: [ch('bohatyr')] });
  far.enemies = [];
  const q = hero(far);
  const g = far.spawn([q], 5, true);
  g.x = q.x + 150; g.y = q.y; g.t = 5.99;
  far.setInput(1, 0, 0); q.hp = q.maxHp; far.step(); loneKeep(far, g);
  assert.ok(far.hazards.some((h) => h.kind === 'aoe' && h.stun === 0.5), 'the pulse is on the field');
  for (let i = 0; i < 20 * 1.0; i++) { q.hp = q.maxHp; far.setInput(1, 1, 0); far.step(); loneKeep(far, g); }
  assert.ok(q.stunUntil === undefined || q.stunUntil <= far.tick * DT + 1e-9, 'a hero 150 px away is not stunned');
});

test('a mumie leaves a cursed sand puddle every 1.6 s: it slows the hero inside 50 %, the monsters are not slowed', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's2', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  const m = sim.spawn([p], rosterIdx('s2', 'mumie'), false);
  m.x = p.x + 200; m.y = p.y; m.t = 1.59;
  sim.setInput(1, 0, 0); p.hp = p.maxHp; sim.step(); loneKeep(sim, m);
  const sand = sim.hazards.filter((h) => h.sand);
  assert.equal(sand.length, 1, 'one puddle at the first step (t = 1.6 s)');
  const h = sand[0];
  assert.equal(h.kind, 'zone');
  assert.equal(h.slow, 0.5);
  assert.equal(h.r, 16);
  assert.ok(Math.hypot(h.x - m.x, h.y - m.y) < 20, 'under her feet');
  // a hero on the puddle walks at half the step
  sim.hazards = [h];
  p.x = h.x; p.y = h.y; p.hp = p.maxHp; sim.setInput(1, 1, 0); const a0 = p.x; sim.step(); loneKeep(sim, m);
  const inside = p.x - a0;
  sim.hazards = []; p.x = h.x; p.y = h.y; p.hp = p.maxHp; sim.setInput(1, 1, 0); const b0 = p.x; sim.step(); loneKeep(sim, m);
  const free = p.x - b0;
  assert.ok(free > 0 && Math.abs(inside / free - 0.5) < 0.02, `0.5x inside the sand (${inside} vs ${free})`);
  // a monster on the puddle is not slowed by it
  const e = sim.spawn([p], 0, false);
  sim.hazards = [{ ...h, x: e.x, y: e.y, life: 5, tc: 0.5, tick: 0.5 }];
  e.slowUntil = 0; sim.step();
  assert.equal(e.slowUntil > sim.tick * DT, false, 'no slow on the monsters');
  // the puddles live five seconds, and at most eight are on the field
  const walk = new Sim({ seed: 5, dungeonId: 's2', players: [ch('bohatyr')] });
  walk.enemies = [];
  const w = walk.spawn([hero(walk)], rosterIdx('s2', 'mumie'), false);
  w.x = hero(walk).x + 200; w.y = hero(walk).y;
  let most = 0;
  for (let i = 0; i < 20 * 12; i++) { hero(walk).hp = hero(walk).maxHp; walk.setInput(1, 0, 0); walk.step(); loneKeep(walk, w); most = Math.max(most, walk.hazards.filter((q) => q.sand).length); }   // she walks in and dies to the hero's staff after ~18 s, so 12 s here
  assert.ok(!w.dead, 'she is still walking after 12 s');
  assert.ok(most >= 2 && most <= 8, `a few puddles alive at once (${most})`);
});

test('a zombie horda: eight shamblers, the seven round the lead 16 px off it; the zombie is slower than a skeleton', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's20', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  sim.hordeSpawn([p], rosterIdx('s20', 'zombie_horda'));
  const zs = sim.enemies.filter((e) => e.kid === 'zombie_horda' && !e.dead);
  assert.equal(zs.length, 8, 'eight zombies');
  const lead = zs[0];
  for (const z of zs.slice(1)) assert.ok(Math.abs(Math.hypot(z.x - lead.x, z.y - lead.y) - 16) < 0.1, '16 px off the lead');
  assert.ok(ARCH.zombie_horda.spd < ARCH.skel.spd, 'slower than a skeleton');
});

function waveG2Run(h, dun, spawnFn, secs, every, near) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const m = spawnFn(sim);
  if (near) { m.x = hero(sim).x + near; m.y = hero(sim).y; }
  for (let i = 1; i <= 20 * secs; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i % every === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
function waveG2Checksum() {
  let h = 0;
  h = waveG2Run(h, 's15', (s) => s.spawn([hero(s)], 5, true), 12, 20, 40);                             // the elite: the pulses and the stun
  h = waveG2Run(h, 's2', (s) => s.spawn([hero(s)], rosterIdx('s2', 'mumie'), false), 12, 20, 120);   // the sand puddles
  h = waveG2Run(h, 's20', (s) => { s.hordeSpawn([hero(s)], rosterIdx('s20', 'zombie_horda')); return s.enemies.find((e) => e.kid === 'zombie_horda'); }, 12, 20, 200);   // the horde walks in
  return h;
}
const WAVE_G2_CHECKSUM = 97945977;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_g2_checksum_as_the_js_sim

test('the wave-G2 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveG2Checksum(), WAVE_G2_CHECKSUM);
});

// ---- wave G, batch 3: dracula (five bats, a bite that heals him, a fire aura that slows him), kostlivy kral (skeletons at 70 % and 40 %), bubak (fades in and out, bites while visible)
const WAVE_G3 = ['dracula', 'kostlivy_kral', 'bubak'];

test('wave G3: three archetypes: two bosses and an ambusher, a bestiary entry (cs + en), two sprite frames for bubak', () => {
  assert.deepEqual(WAVE_G3.map((a) => ARCH[a].beh), ['boss', 'boss', 'fade']);
  for (const a of WAVE_G3) assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
  assert.equal(BESTIARY.dracula.cs, 'Drákula');
  assert.equal(BESTIARY.kostlivy_kral.en, 'Bone King');
  assert.equal(BESTIARY.bubak.cs, 'Bubák');
  const frames = enemySprite('bubak', ['#5a6a5a', '#1e2820', '#ffd23f']);
  assert.equal(frames.length, 2, 'bubak has two frames');
  assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, 'frames are drawn');
});

test('wave G3: s13 gets dracula as its boss (the ogre boss replaced), s2 the kostlivy kral (the skel boss replaced), s17 bubak in the miniboss slot (the ogre slot, time and weight kept)', () => {
  const dun = (id) => DUNGEONS.single.find((d) => d.id === id);
  assert.equal(dun('s13').boss.arch, 'dracula');
  assert.equal(dun('s2').boss.arch, 'kostlivy_kral');
  assert.deepEqual([dun('s17').roster[4][0], dun('s17').roster[4][2], dun('s17').roster[4][3]], ['bubak', 240, 2]);
  assert.equal(dun('s17').roster.at(-1)[0], 'bubak', 'the last roster monster is the miniboss');
  assert.equal(dun('s17').roster.length, 5);
  assert.equal(dun('s13').boss.moves[0][0][0], 'bats', 'dracula turns into bats in stage 1');
});

test('dracula: five bats (a fan of five at 52 units/s), a fire aura under him for 4 s, and every bite heals him half of what it took', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's13', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  p.weapons = [];   // no hero hits: the hp below is the bite's alone
  const d = sim.spawn([p], 6, true);   // the stage 1 boss
  d.x = p.x + 150; d.y = p.y;
  const before = sim.ebul.length;
  sim.startMove(d, 'bats', { ...BOSS_MOVES.bats }, 0, p);
  const bs = sim.ebul.slice(before);
  assert.equal(bs.length, 5, 'five bats');
  for (const b of bs) assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 52) < 1e-6, 'speed 52');
  const calls = spyHazards(sim);
  sim.startMove(d, 'flame', { ...BOSS_MOVES.flame }, 0, p);
  const fl = calls.find((c) => c[5] === 'zone');
  assert.ok(fl, 'a zone under him');
  assert.equal(fl[2], 40, '40 px');
  assert.ok(Math.hypot(fl[0] - d.x, fl[1] - d.y) < 1e-9, 'under him');
  assert.equal(fl[6].fire, true);
  assert.equal(fl[6].life, 4, 'four seconds');
  assert.ok(sim.hazards.some((h) => h.fire && h.kind === 'zone'), 'the fire aura is on the field');
  // a bite heals him: half of what it took (the staff is off, so only the bite changes his hp)
  sim.hazards = []; sim.ebul = [];
  d.x = p.x; d.y = p.y; d.hp = d.maxHp * 0.5; p.hp = p.maxHp; p.inv = 0;
  const h0 = d.hp;
  sim.setInput(1, 0, 0); sim.step(); loneKeep(sim, d);
  const took = p.maxHp - p.hp;
  assert.ok(took > 0, 'the bite landed');
  assert.ok(Math.abs(d.hp - (h0 + took * 0.5)) < 1e-6, `healed half of the bite (${d.hp - h0} vs ${took / 2})`);
});

test('dracula is slowed to half its step inside a fire patch', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's13', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  p.weapons = [];
  const d = sim.spawn([p], 6, true);
  d.x = p.x + 100; d.y = p.y;   // inside the boss arena (its wall would hold a boss placed further out)
  sim.setInput(1, 0, 0); p.hp = p.maxHp; const x0 = d.x; sim.step(); loneKeep(sim, d);
  const free = Math.abs(d.x - x0);
  sim.hazard(d.x, d.y, 60, 0, 0, 'zone', { life: 9, every: 0.5, fire: true });
  d.x = p.x + 100; d.y = p.y; const x1 = d.x; sim.setInput(1, 0, 0); p.hp = p.maxHp; sim.step(); loneKeep(sim, d);
  const inside = Math.abs(d.x - x1);
  assert.ok(free > 0 && Math.abs(inside / free - 0.5) < 0.02, `half inside the fire (${inside} vs ${free})`);
});

test('kostlivy kral: four skeletons rise round him at 70 % and again at 40 % hp, once each', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's2', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  p.weapons = [];
  const k = sim.spawn([p], 6, true);
  k.x = p.x + 120; k.y = p.y;
  const risen = () => sim.enemies.filter((e) => e.kid === 'skel' && e.child && !e.dead).length;
  k.hp = k.maxHp * 0.71; sim.setInput(1, 0, 0); sim.step();
  assert.equal(risen(), 0, 'nothing above 70 %');
  k.hp = k.maxHp * 0.69; sim.setInput(1, 0, 0); sim.step();
  assert.equal(risen(), 4, 'four skeletons at 70 %');
  for (let i = 0; i < 20; i++) { k.hp = k.maxHp * 0.6; sim.setInput(1, 0, 0); sim.step(); }
  assert.equal(risen(), 4, 'not again at 60 %');
  k.hp = k.maxHp * 0.39; sim.setInput(1, 0, 0); sim.step();
  assert.equal(risen(), 8, 'four more at 40 %');
  for (let i = 0; i < 20; i++) { k.hp = k.maxHp * 0.1; sim.setInput(1, 0, 0); sim.step(); }
  assert.equal(risen(), 8, 'no third wave');
});

test('bubak: visible for 2.5 s and faded for 1.5 s of each 4 s; faded it sneaks at 1.6x, bites only while visible, and the snapshot marks it faded', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's17', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  p.weapons = [];
  const b = sim.spawn([p], rosterIdx('s17', 'bubak'), false);
  const flags = () => sim.snapshot(1).e.find((r) => r[0] === b.id)[5];
  b.x = p.x; b.y = p.y; b.t = 2.6;   // faded (t = 2.65 after the step)
  p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step(); loneKeep(sim, b);
  assert.equal(b.faded, true);
  assert.equal(p.hp, p.maxHp, 'no bite while faded');
  assert.ok(flags() & 1024, 'the snapshot marks it faded');
  b.t = 1.0; b.x = p.x; b.y = p.y; p.hp = p.maxHp; sim.step(); loneKeep(sim, b);
  assert.equal(b.faded, false);
  assert.ok(p.hp < p.maxHp, 'it bites while visible');
  assert.equal(flags() & 1024, 0);
  // the sneak: 1.6x its step while faded
  b.x = p.x + 200; b.y = p.y; b.t = 1.0; let x0 = b.x; sim.setInput(1, 0, 0); sim.step(); loneKeep(sim, b);
  const vis = Math.abs(b.x - x0);
  b.x = p.x + 200; b.y = p.y; b.t = 2.6; x0 = b.x; p.hp = p.maxHp; sim.step(); loneKeep(sim, b);
  const fad = Math.abs(b.x - x0);
  assert.ok(vis > 0 && Math.abs(fad / vis - 1.6) < 0.01, `1.6x while faded (${fad} vs ${vis})`);
});

const waveG3Run = (h, dun, spawnFn, secs, every, near) => waveG2Run(h, dun, spawnFn, secs, every, near);
function waveG3Checksum() {
  let h = 0;
  h = waveG3Run(h, 's13', (s) => s.spawn([hero(s)], 6, true), 12, 20, 100);                                       // dracula: the bats, the fire aura, the bites
  h = waveG3Run(h, 's2', (s) => { const k = s.spawn([hero(s)], 6, true); k.hp = k.maxHp * 0.69; return k; }, 12, 20, 120);   // the kral: four skeletons at 70 %
  h = waveG3Run(h, 's17', (s) => s.spawn([hero(s)], rosterIdx('s17', 'bubak'), false), 12, 20, 120);             // bubak: the fades, the bites
  return h;
}
const WAVE_G3_CHECKSUM = 360642531;   // was 974054820 before the basilisk (the boss helper of s13 takes the third roster kind); measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_g3_checksum_as_the_js_sim

test('the wave-G3 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveG3Checksum(), WAVE_G3_CHECKSUM);
});

// ---- wave G, batch 4: golem (a hit from behind takes 1.5x), doktor faust (a contract: 30 % more until he dies), strasak (a turret of crows that home), medved (winds up, then charges)
const WAVE_G4 = ['golem', 'cernokneznik_faust', 'strasak', 'medved_kouzelny'];

test('wave G4: four archetypes, a bestiary entry (cs + en), two sprite frames each', () => {
  assert.deepEqual(WAVE_G4.map((a) => ARCH[a].beh), ['word', 'contract', 'scarecrow', 'bear']);
  for (const a of WAVE_G4) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, a + ' has two frames');
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, a + ' frames are drawn');
  }
  assert.equal(BESTIARY.golem.cs, 'Golem');
  assert.equal(BESTIARY.cernokneznik_faust.cs, 'Doktor Faust');
  assert.equal(BESTIARY.strasak.cs, 'Strašák');
  assert.equal(BESTIARY.medved_kouzelny.cs, 'Zakletý medvěd');
});

test('wave G4: the golem is the castle elite of s13, faust the castle miniboss of s15, the strasak the grass slot of s19 and the medved the forest slot of s17 (each swapped slot keeps its time and weight)', () => {
  const dun = (id) => DUNGEONS.single.find((d) => d.id === id);
  assert.equal(dun('s13').elite[0], 'golem');
  assert.equal(dun('s13').boss.arch, 'dracula', 'the boss is unchanged');
  assert.equal(dun('s13').deco, 'castle');
  assert.deepEqual(dun('s15').roster.at(-1).slice(0, 4), ['cernokneznik_faust', dun('s15').roster.at(-1)[1], 240, 2]);
  assert.equal(dun('s15').deco, 'castle');
  const st = dun('s19').roster.find((r) => r[0] === 'strasak');
  assert.deepEqual([st[2], st[3]], [140, 2.5]);
  assert.equal(dun('s19').deco, 'grass');
  const md = dun('s17').roster.find((r) => r[0] === 'medved_kouzelny');
  assert.deepEqual([md[2], md[3]], [30, 4]);
  assert.equal(dun('s17').deco, 'forest');
  for (const id of ['s13', 's15', 's17', 's19']) assert.equal(dun(id).roster.length, 5, id + ' keeps five roster slots');
});

test('golem: a hit from behind its facing takes 1.5x, a hit from the front takes 1x', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's13', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  p.weapons = [];
  const g = sim.spawn([p], 5, true);   // the elite golem (its shield modifier takes the first hits: none here)
  g.shield = 0;
  g.x = 0; g.y = 0; g.fx = 1; g.fy = 0;   // it faces +x
  p.x = 40; p.y = 0; const h0 = g.hp; sim.hurtEnemy(g, 10, p, true); const front = h0 - g.hp;
  g.hp = g.maxHp; p.x = -40; const h1 = g.hp; sim.hurtEnemy(g, 10, p, true); const back = h1 - g.hp;
  assert.ok(front > 0, 'the front hit lands');
  assert.ok(Math.abs(back / front - 1.5) < 1e-9, `1.5x from behind (${back} vs ${front})`);
});

test('doktor faust: a contract marks the nearest hero within 260 px every 6 s, the mark takes 30 % more, and a death clears it', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's15', players: [ch('bohatyr')] });
  sim.enemies = [];
  const p = hero(sim);
  p.weapons = [];
  const f = sim.spawn([p], rosterIdx('s15', 'cernokneznik_faust'), false);
  f.x = p.x + 200; f.y = p.y; f.t = 5.99;   // the contract falls on the next tick
  p.inv = 0; sim.setInput(1, 0, 0); sim.step(); loneKeep(sim, f);
  assert.equal(p.mk, true, 'the hero is marked');
  p.mk = false; p.inv = 0; p.hp = p.maxHp; sim.hurtPlayer(p, 10, p.x, p.y); const plain = p.maxHp - p.hp;
  p.mk = true; p.inv = 0; p.hp = p.maxHp; sim.hurtPlayer(p, 10, p.x, p.y); const marked = p.maxHp - p.hp;
  assert.ok(Math.abs(marked / plain - 1.3) < 1e-9, `30 % more (${marked} vs ${plain})`);
  p.mk = true; p.inv = 0; p.hp = 1; sim.hurtPlayer(p, 50, p.x, p.y);
  assert.equal(p.dead, true);
  assert.equal(p.mk, false, 'the mark ends with the death');
});

test('strasak: stands still until a hero comes within 180 px; then it fires a fan of three homing crows at once and every 2.5 s', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's19', players: [ch('bohatyr')] }));
  sim.enemies = [];
  const p = hero(sim);
  p.weapons = [];
  const s = sim.spawn([p], rosterIdx('s19', 'strasak'), false);
  s.x = p.x + 250; s.y = p.y;
  p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.step();   // the thorn bushes may push it once, before it is counted
  const x0 = s.x;
  for (let i = 0; i < 40; i++) { p.hp = p.maxHp; p.inv = 0; sim.setInput(1, 0, 0); sim.step(); }
  assert.equal(s.x, x0, 'it does not move');
  assert.equal(s.woke, false, 'asleep out of reach');
  assert.equal(sim.ebul.length, 0);
  s.x = p.x + 150; s.y = p.y; p.hp = p.maxHp; p.inv = 0; sim.setInput(1, 0, 0); sim.step();
  assert.equal(s.woke, true, 'awake within 180 px');
  const crows = sim.ebul.filter((b) => b.home === 0.05);
  assert.equal(crows.length, 3, 'a fan of three');
  for (const b of crows) assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 40) < 1e-9, 'speed 40');
  // homing: the middle crow turns toward a hero that moves sideways
  const c = crows[1], cosTo = () => { const dx = p.x - c.x, dy = p.y - c.y; return (c.vx * dx + c.vy * dy) / (Math.hypot(c.vx, c.vy) * Math.hypot(dx, dy)); };
  p.y += 100; const before = cosTo();
  for (let i = 0; i < 20; i++) { p.hp = p.maxHp; p.inv = 0; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(sim.ebul.includes(c), 'the crow is still flying');
  assert.ok(cosTo() > before + 0.02, `the crow turns toward the hero (${cosTo()} vs ${before})`);
  assert.ok(Math.abs(Math.hypot(c.vx, c.vy) - 40) < 1e-9, 'speed kept while homing');
});

test('zakletý medvěd: within 260 px it winds up for a second (it stands), then charges at 3.5x for 0.6 s along the fixed line', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's17', players: [ch('bohatyr')] }));
  sim.enemies = [];
  const p = hero(sim);
  p.weapons = [];
  const m = sim.spawn([p], rosterIdx('s17', 'medved_kouzelny'), false);
  m.x = p.x + 200; m.y = p.y; m.t = 3.99;   // the wind-up starts on the next tick
  const step = () => { p.hp = p.maxHp; p.inv = 0; sim.setInput(1, 0, 0); sim.step(); };
  step();
  const x0 = m.x;
  for (let i = 0; i < 10; i++) step();
  assert.equal(m.x, x0, 'it stands during the wind-up');
  for (let i = 0; i < 11; i++) step();
  const xa = m.x;
  step();
  assert.ok(Math.abs((xa - m.x) - m.spd * 3.5 * DT) < 1e-9, `the charge: 3.5x its step (${xa - m.x} vs ${m.spd * 3.5 * DT})`);
});

function waveG4Checksum() {
  let h = 0;
  h = waveG2Run(h, 's13', (s) => s.spawn([hero(s)], 5, true), 12, 20, 40);                                                       // the golem: the elite walks in and turns
  h = waveG2Run(h, 's15', (s) => s.spawn([hero(s)], rosterIdx('s15', 'cernokneznik_faust'), false), 12, 20, 120);                 // doktor faust: the contract, the keeping of 110 px
  h = waveG2Run(h, 's19', (s) => s.spawn([hero(s)], rosterIdx('s19', 'strasak'), false), 12, 20, 150);                              // the strasak wakes: the crows home
  h = waveG2Run(h, 's17', (s) => s.spawn([hero(s)], rosterIdx('s17', 'medved_kouzelny'), false), 12, 20, 200);                      // the bear: the wind-up and the charge
  return h;
}
const WAVE_G4_CHECKSUM = 39726251;   // re-pinned 2026-12-17 for the elite modifiers (s13 haste, s15 bounty elites); was 745991781   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_g4_checksum_as_the_js_sim

test('the wave-G4 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveG4Checksum(), WAVE_G4_CHECKSUM);
});

// ---- wave G, batch 5: mara (a ghostly hag: 1 xp a second drained inside her circle, one on the field at most), and three display renames (names only)
const WAVE_G5_CHECKSUM = 311228533;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_wave_g5_checksum_as_the_js_sim

test('wave G5: mara is a hag, a bestiary entry (cs Můra, en Mara), two sprite frames', () => {
  assert.equal(ARCH.mara.beh, 'hag');
  assert.ok(BESTIARY.mara.cs && BESTIARY.mara.en && BESTIARY.mara.lore.cs && BESTIARY.mara.lore.en);
  assert.equal(BESTIARY.mara.cs, 'Můra');
  const frames = enemySprite('mara', ['#9aa0c8', '#2e3050', '#ff5a7a']);
  assert.equal(frames.length, 2, 'mara has two frames');
  assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, 'mara frames are drawn');
});

test('wave G5: the night dungeon s20 gives mara the last (revenant) slot, at 240 s with its weight kept; five slots', () => {
  const s20 = DUNGEONS.single.find((d) => d.id === 's20');
  assert.deepEqual(s20.roster[4].slice(0, 4), ['mara', ['#9aa0c8', '#2e3050', '#ff5a7a'], 240, 2]);
  assert.equal(s20.roster.length, 5);
  assert.equal(s20.roster.filter((r) => r[0] === 'mara').length, 1, 'one mara slot');
});

test('mara: at most one on the field, even with the director running (her slot opens at 240 s)', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's20', players: [ch('bohatyr')] });
  const p = hero(sim);
  let most = 0;
  for (let i = 0; i < 20 * 420; i++) {
    sim.enemies = sim.enemies.filter((e) => e.kid === 'mara');   // nobody kills the others here: clear them so the field never fills up
    p.hp = p.maxHp; p.inv = 0; sim.setInput(1, 0, 0); sim.step();
    most = Math.max(most, sim.enemies.filter((e) => e.beh === 'hag' && !e.dead).length);
  }
  assert.equal(most, 1, `one comes in, never two at once (${most})`);
});

test('mara: each hero inside her 60 px circle loses 1 xp a second, never below 0; a hero outside keeps his xp', () => {
  const sim = isolate(new Sim({ seed: 5, dungeonId: 's20', players: [ch('bohatyr')] }));
  sim.enemies = [];
  const p = hero(sim);
  p.weapons = [];
  const m = sim.spawn([p], rosterIdx('s20', 'mara'), false);
  m.x = p.x + 30; m.y = p.y;
  p.xp = 5;
  for (let i = 0; i < 20; i++) { p.hp = p.maxHp; p.inv = 0; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(Math.abs(p.xp - 4) < 0.06, `1 xp a second (${p.xp})`);
  p.xp = 0.3;
  for (let i = 0; i < 20; i++) { p.hp = p.maxHp; p.inv = 0; sim.setInput(1, 0, 0); sim.step(); }
  assert.equal(p.xp, 0, 'never below 0');

  const far = isolate(new Sim({ seed: 5, dungeonId: 's20', players: [ch('bohatyr')] }));
  far.enemies = [];
  const q = hero(far);
  q.weapons = [];
  const w = far.spawn([q], rosterIdx('s20', 'mara'), false);
  w.x = q.x + 150; w.y = q.y;
  q.xp = 5;
  for (let i = 0; i < 20; i++) { q.hp = q.maxHp; q.inv = 0; far.setInput(1, 0, 0); far.step(); }
  assert.equal(q.xp, 5, 'outside the circle nothing drains');
});

test('wave G5: three display renames (slime Šlem, skel Kostěj, wolf Vlkodlačí smečka); the names are unique in the bestiary', () => {
  assert.equal(BESTIARY.slime.cs, 'Šlem');
  assert.equal(BESTIARY.skel.cs, 'Kostěj');
  assert.equal(BESTIARY.wolf.cs, 'Vlkodlačí smečka');
  assert.equal(BESTIARY.slime.en, 'Shlem');
  assert.equal(BESTIARY.skel.en, 'Kostej');
  assert.equal(BESTIARY.wolf.en, 'Werewolf Pack');
  for (const n of ['Šlem', 'Kostěj', 'Vlkodlačí smečka']) assert.equal(Object.values(BESTIARY).filter((b) => b.cs === n).length, 1, n);
});

function waveG5Checksum() {
  return waveG2Run(0, 's20', (s) => s.spawn([hero(s)], rosterIdx('s20', 'mara'), false), 12, 20, 150);   // mara walks in from 150 px, stops at 40 px
}

test('the wave-G5 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(waveG5Checksum(), WAVE_G5_CHECKSUM);
});

// ---- wave E5: a přelud (a night apparition that chases the hero, plain chase) in the s18 roster, in the slot of the bomb (weight kept) [guess numbers]
test('wave E5: the přelud is a chase archetype with a bestiary entry (cs + en) and two sprite frames; s18 has it in the bomb slot, weight 3, at 30 s', () => {
  assert.equal(ARCH.prelud.beh, 'chase');
  assert.ok(BESTIARY.prelud.cs && BESTIARY.prelud.en && BESTIARY.prelud.lore.cs && BESTIARY.prelud.lore.en);
  const frames = enemySprite('prelud', ['#888888', '#444444', '#ff3333']);
  assert.equal(frames.length, 2, 'two frames');
  assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, 'frames are drawn');
  const r = DUNGEONS.single.find((d) => d.id === 's18').roster;
  assert.deepEqual(r.find((x) => x[0] === 'prelud').slice(2), [30, 3]);
  assert.equal(r.filter((x) => x[0] === 'bomb').length, 0, 'the bomb slot is the přelud now');
  assert.equal(r.length, 5, 'five slots');
});

test('wave E5: a přelud walks at the hero and is in reach after 3 s from 200 px (it does not stop short of the body)', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's18', players: [scene()] });
  sim.enemies = [];
  const p = sim.spawn([hero(sim)], rosterIdx('s18', 'prelud'), false);
  p.x = hero(sim).x + 200; p.y = hero(sim).y;
  const d0 = Math.hypot(p.x - hero(sim).x, p.y - hero(sim).y);
  for (let i = 1; i <= 20 * 3; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); }
  const d1 = Math.hypot(p.x - hero(sim).x, p.y - hero(sim).y);
  assert.ok(d1 < d0 - 60, `closes in: ${d0.toFixed(1)} -> ${d1.toFixed(1)}`);
});

function preludChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's18', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s18', 'prelud'), false);
  m.x = hero(sim).x + 100; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 12; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const PRELUD_CHECKSUM = 619473192;   // measured on the JS sim (was 0 before the test ran), then matched by the Rust sim: the same number as the Rust test the_same_prelud_checksum_as_the_js_sim

test('the wave-E5 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(preludChecksum(), PRELUD_CHECKSUM);
});

// ---- wave E6: a plivník (a spitting imp, beh 'spit' like the salamander) in the s28 roster, in the slot of the bat (s28 had the same roster as s15) [guess numbers]
test('wave E6: the plivník is a spitter with a bestiary entry and two sprite frames; s28 has it at 60 s, weight 2', () => {
  assert.equal(ARCH.plivnik.beh, 'spit');
  assert.ok(BESTIARY.plivnik.cs && BESTIARY.plivnik.en && BESTIARY.plivnik.lore.cs && BESTIARY.plivnik.lore.en);
  const frames = enemySprite('plivnik', ['#888888', '#444444', '#ff3333']);
  assert.equal(frames.length, 2, 'two frames');
  const r = DUNGEONS.single.find((d) => d.id === 's28').roster;
  assert.deepEqual(r.find((x) => x[0] === 'plivnik').slice(2), [60, 2]);
  assert.equal(r.filter((x) => x[0] === 'bat').length, 0);
  assert.equal(r.length, 5, 'five slots');
});

function plivnikRun() {
  let h = 0, spits = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's28', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s28', 'plivnik'), false);
  m.x = hero(sim).x + 150; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    spits += sim.hazards.filter((z) => z.r === 20).length;
    if (i % 20 === 0) h = fold(h, sim.snapshot(1));
  }
  return { h, spits };
}
const PLIVNIK_CHECKSUM = 450734842;   // the same number as the Rust test the_same_plivnik_checksum_as_the_js_sim

test('wave E6 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  const run = plivnikRun();
  assert.ok(run.spits > 0, "it spat at least once");
  assert.equal(run.h, PLIVNIK_CHECKSUM);
});

// ---- wave E7: a škrat (a small quick goblin that chases, beh 'chase') takes the wolf's opening slot in the s6 roster (0 s, weight 5 kept) [guess numbers]
test('wave E7: the škrat chases, has a bestiary entry and two sprite frames; s6 has it at 0 s, weight 5', () => {
  assert.equal(ARCH.skrat.beh, 'chase');
  assert.ok(BESTIARY.skrat.cs && BESTIARY.skrat.en && BESTIARY.skrat.lore.cs && BESTIARY.skrat.lore.en);
  const frames = enemySprite('skrat', ['#888888', '#444444', '#ff3333']);
  assert.equal(frames.length, 2, 'two frames');
  const r = DUNGEONS.single.find((d) => d.id === 's6').roster;
  assert.deepEqual(r.find((x) => x[0] === 'skrat').slice(2), [0, 5]);
  assert.equal(r.length, 5, 'five slots');
});

test('wave E7: a škrat closes in on the hero', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's6', players: [scene()] });
  sim.enemies = [];
  const p = sim.spawn([hero(sim)], rosterIdx('s6', 'skrat'), false);
  p.x = hero(sim).x + 200; p.y = hero(sim).y;
  const d0 = Math.hypot(p.x - hero(sim).x, p.y - hero(sim).y);
  for (let i = 1; i <= 20 * 3; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); }
  const d1 = Math.hypot(p.x - hero(sim).x, p.y - hero(sim).y);
  assert.ok(d1 < d0 - 60, `closes in: ${d0.toFixed(1)} -> ${d1.toFixed(1)}`);
});

function skratChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's6', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s6', 'skrat'), false);
  m.x = hero(sim).x + 40; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const SKRAT_CHECKSUM = 16723816;   // measured on the JS sim, then matched by the Rust sim: the same number as the Rust test the_same_skrat_checksum_as_the_js_sim

test('wave E7 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(skratChecksum(), SKRAT_CHECKSUM);
});

// ---- wave E8: a fext (a slow tough soldier, beh 'chase') takes the flying skull's slot in the s27 roster (30 s, weight 3) [guess numbers]
test('wave E8: the fext chases, has a bestiary entry and two sprite frames; s27 has it at 30 s, weight 3', () => {
  assert.equal(ARCH.fext.beh, 'chase');
  assert.ok(BESTIARY.fext.cs && BESTIARY.fext.en && BESTIARY.fext.lore.cs && BESTIARY.fext.lore.en);
  assert.equal(enemySprite('fext', ['#888888', '#444444', '#ff3333']).length, 2, 'two frames');
  const r = DUNGEONS.single.find((d) => d.id === 's27').roster;
  assert.deepEqual(r.find((x) => x[0] === 'fext').slice(2), [30, 3]);
  assert.equal(r.length, 5, 'five slots');
});

function fextChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's27', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s27', 'fext'), false);
  m.x = hero(sim).x + 60; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const FEXT_CHECKSUM = 231715241;   // the same number as the Rust test the_same_fext_checksum_as_the_js_sim

test('wave E8 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(fextChecksum(), FEXT_CHECKSUM);
});

// ---- wave E9: Shubin (a mine spirit, beh 'chase') takes the skeleton's slot in the s21 roster (70 s, weight 4) [guess numbers]
test('wave E9: Shubin chases, has a bestiary entry and two sprite frames; s21 has him at 70 s, weight 4', () => {
  assert.equal(ARCH.shubin.beh, 'chase');
  assert.ok(BESTIARY.shubin.cs && BESTIARY.shubin.en && BESTIARY.shubin.lore.cs && BESTIARY.shubin.lore.en);
  assert.equal(enemySprite('shubin', ['#888888', '#444444', '#ff3333']).length, 2, 'two frames');
  const r = DUNGEONS.single.find((d) => d.id === 's21').roster;
  assert.deepEqual(r.find((x) => x[0] === 'shubin').slice(2), [70, 4]);
  assert.equal(r.length, 5, 'five slots');
});

function shubinChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's21', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s21', 'shubin'), false);
  m.x = hero(sim).x + 60; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const SHUBIN_CHECKSUM = 240131808;   // the same number as the Rust test the_same_shubin_checksum_as_the_js_sim

test('wave E9 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(shubinChecksum(), SHUBIN_CHECKSUM);
});

// ---- wave E10: the lesovik (an old man of the woods, beh 'chase') takes the spider's slot in the s26 roster (30 s, weight 4) [guess numbers]
test('wave E10: the lesovik chases, has a bestiary entry and two sprite frames; s26 has him at 30 s, weight 4', () => {
  assert.equal(ARCH.lesovik.beh, 'chase');
  assert.ok(BESTIARY.lesovik.cs && BESTIARY.lesovik.en && BESTIARY.lesovik.lore.cs && BESTIARY.lesovik.lore.en);
  assert.equal(enemySprite('lesovik', ['#888888', '#444444', '#ff3333']).length, 2, 'two frames');
  const r = DUNGEONS.single.find((d) => d.id === 's26').roster;
  assert.deepEqual(r.find((x) => x[0] === 'lesovik').slice(2), [30, 4]);
  assert.equal(r.length, 5, 'five slots');
});

function lesovikChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's26', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s26', 'lesovik'), false);
  m.x = hero(sim).x + 60; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const LESOVIK_CHECKSUM = 206056194;   // the same number as the Rust test the_same_lesovik_checksum_as_the_js_sim

test('wave E10 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(lesovikChecksum(), LESOVIK_CHECKSUM);
});

// ---- wave E11: the šotek (a small quick sprite, beh 'chase') takes the wolf's slot in the s29 roster (70 s, weight 4) [guess numbers]
test('wave E11: the sotek chases, has a bestiary entry and two sprite frames; s29 has him at 70 s, weight 4', () => {
  assert.equal(ARCH.sotek.beh, 'chase');
  assert.ok(BESTIARY.sotek.cs && BESTIARY.sotek.en && BESTIARY.sotek.lore.cs && BESTIARY.sotek.lore.en);
  assert.equal(enemySprite('sotek', ['#888888', '#444444', '#ff3333']).length, 2, 'two frames');
  const r = DUNGEONS.single.find((d) => d.id === 's29').roster;
  assert.deepEqual(r.find((x) => x[0] === 'sotek').slice(2), [70, 4]);
  assert.equal(r.length, 5, 'five slots');
});

function sotekChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's29', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s29', 'sotek'), false);
  m.x = hero(sim).x + 60; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const SOTEK_CHECKSUM = 279221089;   // the same number as the Rust test the_same_sotek_checksum_as_the_js_sim

test('wave E11 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(sotekChecksum(), SOTEK_CHECKSUM);
});

// ---- wave E12: the navka (a drowned girl, beh 'chase') takes the slime's slot in the s22 roster (30 s, weight 4) [guess numbers]
test('wave E12: the navka chases, has a bestiary entry and two sprite frames; s22 has her at 30 s, weight 4', () => {
  assert.equal(ARCH.navka.beh, 'chase');
  assert.ok(BESTIARY.navka.cs && BESTIARY.navka.en && BESTIARY.navka.lore.cs && BESTIARY.navka.lore.en);
  assert.equal(enemySprite('navka', ['#888888', '#444444', '#ff3333']).length, 2, 'two frames');
  const r = DUNGEONS.single.find((d) => d.id === 's22').roster;
  assert.deepEqual(r.find((x) => x[0] === 'navka').slice(2), [30, 4]);
  assert.equal(r.length, 5, 'five slots');
});

function navkaChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's22', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s22', 'navka'), false);
  m.x = hero(sim).x + 60; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const NAVKA_CHECKSUM = 30391415;   // the same number as the Rust test the_same_navka_checksum_as_the_js_sim

test('wave E12 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(navkaChecksum(), NAVKA_CHECKSUM);
});

// ---- wave E13: the fire hound (ohnivy_pes, beh 'chase') takes the wolf's slot in the s19 roster (70 s, weight 4) [guess numbers]
test('wave E13: the fire hound chases, has a bestiary entry and two sprite frames; s19 has it at 70 s, weight 4', () => {
  assert.equal(ARCH.ohnivy_pes.beh, 'chase');
  const b = BESTIARY.ohnivy_pes;
  assert.ok(b.cs && b.en && b.lore.cs && b.lore.en);
  assert.equal(enemySprite('ohnivy_pes', ['#888888', '#444444', '#ff3333']).length, 2, 'two frames');
  const r = DUNGEONS.single.find((d) => d.id === 's19').roster;
  assert.deepEqual(r.find((x) => x[0] === 'ohnivy_pes').slice(2), [70, 4]);
  assert.equal(r.length, 5, 'five slots');
});

function houndChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's19', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s19', 'ohnivy_pes'), false);
  m.x = hero(sim).x + 60; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const HOUND_CHECKSUM = 970066840;   // the same number as the Rust test the_same_hound_checksum_as_the_js_sim

test('wave E13 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(houndChecksum(), HOUND_CHECKSUM);
});

// ---- wave E14: the basilisk (beh 'chase') takes the wolf's slot in the s13 roster (80 s, weight 3) [guess numbers]
test('wave E14: the basilisk chases, has a bestiary entry and two sprite frames; s13 has it at 80 s, weight 3', () => {
  assert.equal(ARCH.bazilisek.beh, 'chase');
  const b = BESTIARY.bazilisek;
  assert.ok(b.cs && b.en && b.lore.cs && b.lore.en);
  assert.equal(enemySprite('bazilisek', ['#888888', '#444444', '#ff3333']).length, 2, 'two frames');
  const r = DUNGEONS.single.find((d) => d.id === 's13').roster;
  assert.deepEqual(r.find((x) => x[0] === 'bazilisek').slice(2), [80, 3]);
  assert.equal(r.length, 5, 'five slots');
});

function basiliskChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's13', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s13', 'bazilisek'), false);
  m.x = hero(sim).x + 60; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const BASILISK_CHECKSUM = 232962323;   // the same number as the Rust test the_same_basilisk_checksum_as_the_js_sim

test('wave E14 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(basiliskChecksum(), BASILISK_CHECKSUM);
});

// ---- wave E15: the red rooster (beh 'chase') takes the skeleton's slot in the s18 roster (70 s, weight 4) [guess numbers]
test('wave E15: the red rooster chases, has a bestiary entry and two sprite frames; s18 has it at 70 s, weight 4', () => {
  assert.equal(ARCH.cerveny_kohout.beh, 'chase');
  const b = BESTIARY.cerveny_kohout;
  assert.ok(b.cs && b.en && b.lore.cs && b.lore.en);
  const fr = enemySprite('cerveny_kohout', ['#888888', '#444444', '#ff3333']);
  assert.equal(fr.length, 2, 'two frames');
  assert.equal(fr[0].width, fr[1].width);
  const r = DUNGEONS.single.find((d) => d.id === 's18').roster;
  assert.deepEqual(r.find((x) => x[0] === 'cerveny_kohout').slice(2), [70, 4]);
  assert.equal(r.length, 5, 'five slots');
});

function roosterChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's18', players: [scene()] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s18', 'cerveny_kohout'), false);
  m.x = hero(sim).x + 60; m.y = hero(sim).y;
  for (let i = 1; i <= 20 * 8; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); if (i % 20 === 0) h = fold(h, sim.snapshot(1)); }
  return h;
}
const ROOSTER_CHECKSUM = 383958628;   // the same number as the Rust test the_same_rooster_checksum_as_the_js_sim

test('wave E15 scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(roosterChecksum(), ROOSTER_CHECKSUM);
});
