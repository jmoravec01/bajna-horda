// Wave 4 step 2: s17 Misty valley (fog), s18 Lava cracks (lava), s19 Thorn path (thorns block the way), s20 Blaník at night (tougher monsters).
// The same runs are pinned in server-rs/src/sim.rs (`s17-20 ...`), so a change here has to change there too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, FOG_R, FOG_SEE, LAVA_DMG, THORNS, THORN_R, THORN_DMG, THORN_HURT, NIGHT_HP, NIGHT_DMG, fogAt, fogHides } from '../shared/sim.js';
import { DT, DUNGEONS, DUNGEON, BOSS_LORE, BOSS_STAGES, ARCH, ARM, ARMS, LEGEND_OF } from '../shared/data.js';
import { newChar, newProfile, unlocked } from '../shared/meta.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level, held: 'staff1', arms: { staff1: 0 } });
const idle = (sim, n) => { for (let i = 0; i < n && !sim.over; i++) { sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step(); } };
const at = (sim, x, y) => { sim.players[0].x = x; sim.players[0].y = y; return sim.players[0]; };

test('s17-s20 follow s16 in the single list: each one opens after the one before it', () => {
  const ids = DUNGEONS.single.map((d) => d.id);
  assert.deepEqual(ids.slice(12, 20), ['s13', 's14', 's15', 's16', 's17', 's18', 's19', 's20']);   // s21-s22 follow in test/dungeons-s21-22.test.js
  const p = newProfile();
  for (const id of ['s17', 's18', 's19', 's20']) {
    const k = DUNGEONS.single.indexOf(DUNGEON[id]);
    p.progress.single = k; assert.ok(!unlocked(p, DUNGEON[id]), id + ' stays locked until the one before is cleared');
    p.progress.single = k + 1; assert.ok(unlocked(p, DUNGEON[id]), id + ' opens after the one before');
  }
  for (const id of ['s17', 's18', 's19', 's20']) {
    const d = DUNGEON[id];
    assert.ok(d.cs && d.en, id + ' names');
    assert.ok(BOSS_LORE[id].cs && BOSS_LORE[id].en, id + ' lore');
    assert.equal(d.boss.names.length, 3, id + ' three bosses');
    assert.equal(d.boss.moves.length, 3, id + ' three stages');
    assert.ok(ARM[LEGEND_OF[id]].legend === id && ARM[LEGEND_OF[id]].dmg > ARM.sword4.dmg, id + ' legend');
  }
  assert.equal(new Set(ARMS.map((w) => w.id)).size, ARMS.length);
  assert.equal(ARMS.filter((w) => w.legend).length, 39);
});

// ---- s17 fog ----
test('s17 fog: the murk drifts round the middle; a monster inside it is hidden beyond 130 px of a hero, a boss never is', () => {
  assert.deepEqual(fogAt(0).map((v) => Math.round(v)), [260, 0]);
  assert.notDeepEqual(fogAt(0), fogAt(60), 'the fog moves');
  const me = { x: 0, y: 0 };
  assert.ok(fogHides(260, 0, me, 0), 'in the fog, far from me: hidden');
  assert.ok(!fogHides(260 + 100, 0, { x: 300, y: 0 }, 0), 'in the fog but 100 px away: seen');
  assert.ok(!fogHides(-100, 0, me, 0), 'outside the disc: seen');
  assert.ok(fogAt(0)[0] + FOG_R > 0 && FOG_SEE < FOG_R);

  const sim = new Sim({ seed: 3, dungeonId: 's17', players: [ch('bohatyr')] });
  at(sim, 0, 0);
  const far = sim.spawn(sim.players, 0, false); far.x = 260; far.y = 0;       // in the fog, 260 px off: hidden
  const near = sim.spawn(sim.players, 0, false); near.x = 100; near.y = 0;    // in the fog, 100 px off: seen
  const out = sim.spawn(sim.players, 0, false); out.x = -150; out.y = 0;      // outside the disc: seen
  const boss = sim.spawn(sim.players, 0, false); boss.x = 270; boss.y = 10; boss.boss = true;   // a boss is never hidden
  const s = sim.snapshot(1);
  const ids = new Set(s.e.map((q) => q[0]));
  assert.ok(!ids.has(far.id), 'the far monster is hidden');
  assert.ok(ids.has(near.id) && ids.has(out.id), 'the near one and the one outside the murk are seen');
  assert.ok(ids.has(boss.id), 'the boss shows');
  assert.deepEqual(s.fg, [260, 0, FOG_R], 'the snapshot carries the murk disc');
  assert.equal(new Sim({ seed: 3, dungeonId: 's16', players: [ch('bohatyr')] }).snapshot(1).fg, undefined, 'no murk outside s17');
});

// ---- s18 lava ----
test('s18 lava: a crack every 4 s near a player, a 1 s telegraph, then 3 s of lava that hurts every 0.5 s', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's18', players: [ch('bohatyr')] });
  idle(sim, 79);
  assert.ok(!sim.hazards.some((h) => h.lava), 'no crack before 4 s');
  sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step();   // tick 80: the first crack
  const h = sim.hazards.find((q) => q.lava);
  assert.ok(h, 'the first crack opens at 4 s');
  assert.equal(h.r, 30); assert.equal(h.dmg, LAVA_DMG);
  assert.ok(Math.abs(h.fuse - 0.95) < 1e-9, 'the telegraph runs first: ' + h.fuse);
  assert.equal(sim.snapshot(1).hz.find((q) => q[0] === h.id)[5], 4, 'the client gets kind 4');

  // a hero on the crack: no damage in the telegraph, then the lava hurts every 0.5 s for 3 s
  const lab = new Sim({ seed: 3, dungeonId: 's18', players: [ch('bohatyr')] });
  const p = at(lab, 0, 0);
  lab.hazard(0, 0, 30, 1.0, LAVA_DMG, 'zone', { life: 3, every: 0.5, lava: true });
  for (let i = 0; i < 19; i++) { lab.setInput(1, 0, 0); lab.step(); }
  const hp = p.hp; assert.equal(p.maxHp, hp, 'the telegraph does not hurt');
  for (let i = 0; i < 21; i++) { lab.setInput(1, 0, 0); lab.step(); }   // 2 s in: two hits so far
  assert.equal(p.hp, hp - LAVA_DMG, 'the first hit lands 0.5 s after the telegraph');
  for (let i = 0; i < 39; i++) { lab.setInput(1, 0, 0); lab.step(); }   // up to 3.95 s (the director opens its next crack at 4 s)
  assert.ok(lab.hazards.some((q) => q.lava), 'still lit');
  assert.equal(p.hp, hp - 5 * LAVA_DMG, 'five hits by 3.95 s: one every 0.5 s of lava');
});

test('s18 lava: a crack takes the same from a hero in armour, one who dodges, one with a shield', () => {
  const lab = new Sim({ seed: 3, dungeonId: 's18', players: [ch('bohatyr')] }), p = at(lab, 0, 0), hp = p.hp;
  p.cl = { ...p.cl, armor: 0.3, dodge: 1, blink: true }; p.passives = { rytina: 5 }; p.relics = ['kikimora', 'bulwark']; p.relShield = 1; p.inv = 1e9;
  lab.hazard(0, 0, 30, 0, LAVA_DMG, 'zone', { life: 3, every: 0.5, lava: true });
  for (let i = 0; i < 32; i++) { lab.setInput(1, 0, 0); lab.step(); }
  assert.equal(p.hp, hp - 3 * LAVA_DMG); assert.equal(p.relShield, 1);
});

test('s18 lava: one crack at a time (1 s telegraph + 3 s of lava = the 4 s period), and they keep coming', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's18', players: [ch('bohatyr')] });
  let most = 0, opened = 0;
  for (let i = 0; i < 1200 && !sim.over; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step();
    most = Math.max(most, sim.hazards.filter((h) => h.lava).length);
    if (sim.tick % 80 === 0) opened++;
  }
  assert.equal(most, 1, 'never two at once: ' + most);
  assert.equal(opened, 15, 'one every 4 s over 60 s');
});

// ---- s19 thorns ----
test('s19 thorns: two walls of bushes with a gap in the middle; a hero and a monster are pushed out of a bush', () => {
  assert.equal(THORNS.length, 28);
  assert.ok(THORNS.every(([x, y]) => Math.abs(y) === 200 && Math.abs(x) >= 60 && Math.abs(x) <= 300));
  const sim = new Sim({ seed: 3, dungeonId: 's19', players: [ch('bohatyr')] });
  const p = at(sim, -60, -200 + 20);                          // 20 px from the bush at (-60, -200)
  sim.setInput(1, 0, 0); sim.step();
  assert.ok(Math.abs(Math.hypot(p.x + 60, p.y + 200) - (THORN_R + 10)) < 1e-9, 'a hero stands at the bush edge: ' + Math.hypot(p.x + 60, p.y + 200));
  assert.ok(p.y > -200, 'pushed out on his own side');

  const gap = new Sim({ seed: 3, dungeonId: 's19', players: [ch('bohatyr')] });
  const q = at(gap, 0, -200);                                 // in the gap
  gap.setInput(1, 0, 0); gap.step();
  assert.equal(q.x, 0); assert.equal(q.y, -200); assert.equal(q.dmgTaken, 0, 'the gap is free');

  const mon = new Sim({ seed: 3, dungeonId: 's19', players: [ch('bohatyr')] });
  at(mon, 0, 0);
  const e = mon.spawn(mon.players, 0, false); e.x = -60; e.y = -200 + 4; e.spd = 0;   // a monster inside the bush
  mon.step();
  assert.ok(Math.hypot(e.x + 60, e.y + 200) >= THORN_R + e.r - 1e-9, 'a monster is pushed out too: ' + Math.hypot(e.x + 60, e.y + 200));
});

test('s19 thorns: within 40 px of a bush a hero is slowed by 40 % and hurt every 0.5 s', () => {
  const thorny = new Sim({ seed: 3, dungeonId: 's19', players: [ch('bohatyr')] });
  const b = at(thorny, -60, -200 + 35);
  thorny.setInput(1, 1, 0); thorny.step();
  const ratio = (b.x - -60) / (b.spd * DT);   // the step a free hero would take is spd * DT
  assert.ok(Math.abs(ratio - 0.6) < 0.01, 'the thorns take 40 % of the step: ' + ratio);
  assert.equal(b.dmgTaken, 0, 'no hit in the first step');
  for (let i = 0; i < 24; i++) { thorny.setInput(1, 0, 0); thorny.step(); }   // stands still inside the thorns
  assert.equal(Math.round(b.dmgTaken / (THORN_DMG * (b.cl.armor || 1))), 2, 'two hits in 1.25 s');
  assert.ok(THORN_HURT > 35 && THORN_HURT < 60);
  const clear = new Sim({ seed: 3, dungeonId: 's19', players: [ch('bohatyr')] });
  const c = at(clear, 0, 0); for (let i = 0; i < 40; i++) { clear.setInput(1, 0, 0); clear.step(); }
  assert.equal(c.dmgTaken, 0, 'far from the bushes nothing hurts');
});

// ---- s20 night ----
test('s20 night: every monster spawned has 40 % more hp and 20 % more damage; the same spawn elsewhere does not', () => {
  const night = new Sim({ seed: 3, dungeonId: 's20', players: [ch('bohatyr')] });
  const plain = new Sim({ seed: 3, dungeonId: 's16', players: [ch('bohatyr')] });
  const en = night.spawn(night.players, 0, false), ep = plain.spawn(plain.players, 0, false);
  const arch = ARCH[DUNGEON.s20.roster[0][0]];
  assert.ok(Math.abs(en.maxHp / (arch.hp * night.eMul * DUNGEON.s20.diff) - NIGHT_HP) < 1e-9, 'night hp ' + en.maxHp);
  assert.ok(Math.abs(en.dmg / (arch.dmg * night.dMul * Math.sqrt(DUNGEON.s20.diff) * DUNGEON.s20.hit) - NIGHT_DMG) < 1e-9, 'night dmg ' + en.dmg);
  const archP = ARCH[DUNGEON.s16.roster[0][0]];
  assert.ok(Math.abs(ep.maxHp / (archP.hp * plain.eMul * DUNGEON.s16.diff) - 1) < 1e-9, 'no night elsewhere');
});

test('s20 night: every monster of the run is tougher; the boss keeps its own formula (no night factor)', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's20', players: [ch('bohatyr')] });
  let seen = 0;
  for (let i = 0; i < 600 && !sim.over; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step();
    for (const e of sim.enemies) if (!e.boss && !e.elite && e.kid !== 'ogre') {
      const base = ARCH[e.kid].hp * sim.eMul * DUNGEON.s20.diff;            // tsHp >= 1 on the clock, so this is a floor
      assert.ok(e.maxHp >= base * NIGHT_HP - 1e-6, `night hp of ${e.kid}: ${e.maxHp} vs ${base}`);
      seen++;
    }
  }
  assert.ok(seen > 5, 'monsters spawned: ' + seen);
  const bs = new Sim({ seed: 3, dungeonId: 's20', players: [ch('bohatyr')] });
  const b = bs.spawn(bs.players, 6, true);
  assert.ok(Math.abs(b.maxHp - DUNGEON.s20.boss.hp * BOSS_STAGES[0].hp * bs.eMul * DUNGEON.s20.diff) < 1e-6, 'boss hp: ' + b.maxHp);
});

test('the new dungeons change nothing else: the snapshot of s1 has no murk, no thorns, no crack', () => {
  const s = new Sim({ seed: 3, dungeonId: 's1', players: [ch('bohatyr')] });
  for (let i = 0; i < 200; i++) { s.setInput(1, 0, 0); s.step(); }
  const snap = s.snapshot(1);
  assert.equal(snap.fg, undefined); assert.ok(!s.hazards.some((h) => h.lava));
});
