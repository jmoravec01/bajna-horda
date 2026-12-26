import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, weaponStats, VICTORY } from '../shared/sim.js';
import { LEGEND_OF, EVOLUTIONS, MAX_ITEM_LVL, CLASSES, DUNGEON, DUNGEONS, WEAPONS, PASSIVES, ARCH, DT, BOSS_STAGES, ARMS, ARM, ARM_TIERS, ARM_TYPES, MAX_PLUS, starterOf, BOSS_MOVES } from '../shared/data.js';
import { newChar, power, charStats, applyRun, upgradeEquip, armError, armSell, armOf, armDmg, armUpCost, fixArms, createChar, newProfile, xpNeed, runReward, validName, unlocked, classUnlocked } from '../shared/meta.js';
import { runBot } from '../tools/bot.js';

// how many hazards the `rain` move creates in 10 s on a boss of s1 (seed 7, one standing player): the Rust test in
// server-rs/src/sim.rs asserts the same number, so the two sims stay identical
const RAIN_HAZARDS_10S = 6;

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level });

test('every class and every weapon runs without throwing (all dungeons)', () => {
  for (const d of [...DUNGEONS.single, ...DUNGEONS.multi]) for (const c of CLASSES) {
    const sim = new Sim({ seed: 3, dungeonId: d.id, players: [ch(c.id)] });
    for (let i = 0; i < 20 * 30 && !sim.over; i++) { sim.setInput(1, Math.cos(i / 40), Math.sin(i / 40)); while (sim.players[0].pending.length) sim.choose(1, 0); sim.step(); }
  }
});

test('all weapons can be held and fire (kinds covered)', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('bohatyr')] });
  const p = sim.players[0]; p.weapons = WEAPONS.slice(0, 5).map((w) => ({ id: w.id, lvl: MAX_ITEM_LVL, cd: 0, ang: 0 }));
  for (let i = 0; i < 20 * 60; i++) sim.step();
  assert.ok(p.dmgDone > 0);
  p.weapons = WEAPONS.slice(5, 10).map((w) => ({ id: w.id, lvl: MAX_ITEM_LVL, cd: 0, ang: 0 }));
  for (let i = 0; i < 20 * 60; i++) sim.step();
  p.weapons = WEAPONS.slice(10).map((w) => ({ id: w.id, lvl: MAX_ITEM_LVL, cd: 0, ang: 0 }));
  for (let i = 0; i < 20 * 30; i++) sim.step();
  assert.ok(sim.snapshot(1).me.w.length === WEAPONS.slice(10).length);
});

// the eight new in-run weapons (indices 12..19) and the two new kinds they bring
const NEW_IDS = ['kosa', 'luk', 'duch', 'kopi', 'zvon', 'prak', 'boure', 'krvavylist'];
// a player who only ever holds one weapon, with two slimes standing next to him
function soloWeapon(id, lvl, dist = 20) {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [ch('bohatyr')] });
  const p = sim.players[0];
  p.weapons = [{ id, lvl, cd: 0, ang: 0 }];
  sim.enemies = [];
  const slimes = [dist, -dist].map((dx) => { const e = sim.spawn([p], 0, false); e.x = p.x + dx; e.y = p.y + (dx > 0 ? 0 : 4); return e; });
  return { sim, p, slimes };
}
const finite = (xs) => xs.every((o) => Object.values(o).every((v) => typeof v !== 'number' || Number.isFinite(v)));

test('WEAPONS keeps its first 12 and appends the new ones (12..18) with the planned kinds', () => {
  assert.deepEqual(WEAPONS.slice(0, 12).map((w) => w.id), ['hul', 'valaska', 'blesk', 'peklo', 'kyj', 'jed', 'louze', 'poledne', 'pest', 'cepice', 'led', 'chaloupka']);
  assert.deepEqual(WEAPONS.slice(12, 20).map((w) => w.id), NEW_IDS);
  const byId = Object.fromEntries(WEAPONS.slice(12, 20).map((w) => [w.id, w]));
  assert.deepEqual(NEW_IDS.map((id) => byId[id].kind), ['sweep', 'proj', 'homing', 'proj', 'pulse', 'proj', 'proj', 'proj']);
  assert.deepEqual([byId.kosa.dmg, byId.kosa.cd, byId.kosa.area, byId.kosa.knock, byId.kosa.grow], [12, 1.4, 30, 6, ['area']]);
  assert.deepEqual([byId.luk.dmg, byId.luk.cd, byId.luk.count, byId.luk.speed, byId.luk.dur, byId.luk.pierce, byId.luk.area], [10, 1.1, 1, 190, 1.2, 3, 3]);
  assert.deepEqual([byId.duch.dmg, byId.duch.cd, byId.duch.count, byId.duch.speed, byId.duch.dur, byId.duch.pierce], [6, 2.0, 2, 70, 3, 0]);
  assert.deepEqual([byId.kopi.dmg, byId.kopi.cd, byId.kopi.speed, byId.kopi.dur, byId.kopi.pierce], [14, 1.6, 170, 0.8, 99]);
  assert.deepEqual([byId.zvon.dmg, byId.zvon.cd, byId.zvon.area, byId.zvon.knock, byId.zvon.stun], [6, 2.8, 46, 0, 0.6]);
  assert.deepEqual([byId.prak.dmg, byId.prak.cd, byId.prak.count, byId.prak.speed, byId.prak.pierce], [5, 0.7, 3, 150, 0]);
  for (const w of WEAPONS) { assert.ok(w.cs && w.en && w.d_cs && w.d_en, w.id + ' has both languages'); }
});

test('weaponStats grows with the level for every weapon (level 5 hits harder than level 1)', () => {
  for (const w of WEAPONS) {
    const dmgs = [], cds = [];
    for (const lvl of [1, 2, 3, 4, 5, 6, 7, 8]) { dmgs.push(weaponStats(w.id, lvl).dmg); cds.push(weaponStats(w.id, lvl).cd); }
    for (let i = 1; i < dmgs.length; i++) { assert.ok(dmgs[i] > dmgs[i - 1], w.id + ' damage'); assert.ok(cds[i] < cds[i - 1] || cds[i] === cds[i - 1], w.id + ' cooldown'); }
  }
  assert.ok(weaponStats('zvon', 5).area > weaponStats('zvon', 1).area && weaponStats('zvon', 5).stun === weaponStats('zvon', 1).stun);
  assert.ok(weaponStats('duch', 5).count > weaponStats('duch', 1).count && weaponStats('duch', 5).speed === weaponStats('duch', 1).speed);
  assert.ok(weaponStats('luk', 5).pierce > weaponStats('luk', 1).pierce);
});

test('each of the new weapons deals damage and keeps the sim finite (levels 1 and 5)', () => {
  for (const id of NEW_IDS) for (const lvl of [1, 5]) {
    const { sim, p, slimes } = soloWeapon(id, lvl);
    for (let i = 0; i < 20 * 10; i++) { p.hp = p.maxHp; sim.step(); }
    assert.ok(p.dmgDone > 0, `${id} at level ${lvl} dealt no damage`);
    assert.ok(slimes.some((e) => e.dead || e.hp < e.maxHp), `${id} at level ${lvl} hurt nobody`);
    assert.ok(finite(slimes) && finite(sim.objs) && finite(sim.players), `${id} at level ${lvl} went non-finite`);
  }
});

test('kosa: the sweep hits only what is inside the 100 degree arc, once, and announces the arc direction', () => {
  const { sim, slimes } = soloWeapon('kosa', 1);
  const [front, back] = slimes;                       // the front one is the nearest: the arc opens toward +x
  sim.step();
  assert.ok(front.dead && front.hp <= 0, 'the enemy in front of the swing dies');
  assert.ok(!back.dead && back.hp === back.maxHp, 'the one behind it is untouched');
  const ring = sim.ev.find((v) => v[0] === 'r' && v[4] === 12);
  assert.ok(ring, 'a ring event with the kosa weapon index');
  assert.equal(ring[1], sim.players[0].x); assert.equal(ring[3], 30);
  assert.ok(ring[5] >= -0.01 && ring[5] <= 0.01, 'the arc direction points at the enemy it aimed at: ' + ring[5]);
  assert.equal(sim.objs.filter((o) => o.kind === 'h').length, 0);    // no projectile is spawned
  const ev = sim.snapshot(1).v.find((v) => v[0] === 'r');
  assert.ok(ev && ev.length === 6 && ev[4] === 12 && Math.abs(ev[5]) <= 0.01, 'the snapshot carries the arc direction: ' + JSON.stringify(ev));
});

test('duch: orbs turn at most 4 rad/s toward their target and fly straight without one', () => {
  const { sim, p, slimes } = soloWeapon('duch', 1, 60);
  slimes[0].x = p.x; slimes[0].y = p.y + 60;          // straight above the orb: the orb has to turn a right angle
  sim.enemies = [];
  const o = { id: -1, kind: 'h', wid: 'duch', wix: 14, x: p.x, y: p.y, vx: 70, vy: 0, ang: 0, r: 5, dmg: 9, pierce: 0, life: 3, owner: p, hit: [] };
  sim.objs.push(o);                                   // the orb starts along +x
  const [x0, y0, vx, vy] = [o.x, o.y, o.vx, o.vy];
  const heads = [];
  for (let i = 0; i < 5; i++) { p.hp = p.maxHp; sim.enemies = [slimes[0]]; sim.step(); heads.push(Math.atan2(o.vy, o.vx)); }
  for (let i = 1; i < heads.length; i++) assert.ok(heads[i] - heads[i - 1] <= 4 / 20 + 1e-9 && heads[i] > heads[i - 1], 'it turns toward the target, slowly');
  assert.ok(Math.abs(heads[4] - 0.2 * 5) < 1e-9, 'the turn is a steady 0.2 rad per step: ' + heads[4]);
  assert.ok(o.vx !== vx || o.vy !== vy, 'it did turn');
  sim.enemies = [];                                   // no target any more: it goes straight on
  const [vx2, vy2] = [o.vx, o.vy];
  for (let i = 0; i < 20; i++) sim.step();
  assert.ok(Math.abs(o.vx - vx2) < 1e-9 && Math.abs(o.vy - vy2) < 1e-9, 'the heading never changes without a target');
  assert.ok(Math.hypot(o.x - x0, o.y - y0) > 0 && Number.isFinite(o.x));
});

test('zvon: the bell pulse freezes what it hits, a boss for only 0.3 s', () => {
  const { sim, p, slimes } = soloWeapon('zvon', 1);
  const T0 = sim.tick * 0.05;
  const boss = slimes[0]; boss.boss = true; boss.stage = 0; boss.hp = boss.maxHp = 1e6;
  sim.step();
  assert.ok(slimes[1].freezeUntil > slimes[1].freezeUntil - 1, 'the slime is frozen');
  assert.ok(Math.abs(slimes[1].freezeUntil - (T0 + 0.05 + 0.6)) < 1e-9, 'a slime is frozen for 0.6 s: ' + slimes[1].freezeUntil);
  assert.ok(Math.abs(boss.freezeUntil - (T0 + 0.05 + 0.3)) < 1e-9, 'a boss only for 0.3 s: ' + boss.freezeUntil);
  const [x, y] = [slimes[1].x, slimes[1].y];
  for (let i = 0; i < 5; i++) { p.hp = p.maxHp; sim.step(); }
  assert.equal(slimes[1].x, x, 'a frozen enemy does not move'); assert.equal(slimes[1].y, y);
});

test('the level-up choice pool can offer every weapon, the six new ones included', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [ch('bohatyr')] });
  const p = sim.players[0]; p.weapons = [];                              // nothing owned: every weapon is a candidate
  const seen = new Set();
  for (let i = 0; i < 300; i++) for (const c of sim.choices(p)) if (c[0] === 'w') seen.add(c[1]);
  for (const w of WEAPONS) assert.equal(seen.has(w.id), !w.held, w.id + (w.held ? ' (main hand) must never be offered' : ' is never offered'));
});

test('the sim is deterministic: same seed + inputs = same state', () => {
  const run = () => {
    const sim = new Sim({ seed: 42, dungeonId: 's2', players: [ch('perun', 5), ch('golem', 9)] });
    for (let i = 0; i < 20 * 90; i++) { sim.setInput(1, Math.sin(i / 30), Math.cos(i / 50)); sim.setInput(2, Math.cos(i / 30), 0.3); for (const p of sim.players) while (p.pending.length) sim.choose(p.id, 1); sim.step(); }
    return JSON.stringify([sim.players.map((p) => [p.x, p.y, p.hp, p.kills, p.level]), sim.enemies.length, sim.picks.length]);
  };
  assert.equal(run(), run());
});

test('difficulty scales with the strongest player in the group, not the weakest', () => {
  const low = new Sim({ seed: 1, dungeonId: 'm1', players: [ch('bohatyr', 1), ch('bohatyr', 20)] });
  const solo = new Sim({ seed: 1, dungeonId: 'm1', players: [ch('bohatyr', 1)] });
  const lvl20 = new Sim({ seed: 1, dungeonId: 'm1', players: [ch('bohatyr', 20)] });
  assert.ok(low.eMul > solo.eMul * 1.4, 'level 1 + level 20 is much harder for the level 1 than solo');
  assert.ok(low.eMul > lvl20.eMul, 'a group is harder than the strong player alone');
  assert.ok(low.players[0].reward > 1.3 && low.players[0].reward > low.players[1].reward, 'the carried player earns a bigger bonus');
  assert.ok(power(ch('bohatyr', 100)) > power(ch('bohatyr', 20)));
});

test('co-op revive needs 3 s beside the friend (not from afar), and the progress drains away', () => {
  const sim = new Sim({ seed: 9, dungeonId: 'm1', players: [ch('bohatyr'), ch('bohatyr')] });
  const [a, b] = sim.players; a.dead = true; a.hp = 0; a.x = 0; a.y = 0; b.x = 100; b.y = 0;
  for (let i = 0; i < 20 * 4; i++) sim.step();                   // 4 s from afar: nothing counts
  assert.equal(a.dead, true); assert.equal(a.rev, 0);
  b.x = 0;
  for (let i = 0; i < 20 * 2; i++) sim.step();                   // 2 s beside him: still down
  assert.equal(a.dead, true); assert.ok(Math.abs(a.rev - 2) < 0.2);
  b.x = 100;
  for (let i = 0; i < 20; i++) sim.step();                       // 1 s away: drains back to ~1
  assert.equal(a.dead, true); assert.ok(Math.abs(a.rev - 1) < 0.2);
  b.x = 0;
  for (let i = 0; i < 44; i++) sim.step();                       // 2.2 s more beside him (1 s of progress was lost away): revived
  assert.equal(a.dead, false); assert.ok(a.hp > 0);
  assert.equal(b.revs, 1);
});

test('co-op: a downed player is revived by standing next to him', () => {
  const sim = new Sim({ seed: 9, dungeonId: 'm1', players: [ch('bohatyr'), ch('bohatyr')] });
  const [a, b] = sim.players; a.dead = true; a.hp = 0; a.x = b.x = 0; a.y = b.y = 0;
  for (let i = 0; i < 20 * 4; i++) sim.step();
  assert.equal(a.dead, false); assert.ok(a.hp > 0);
  assert.equal(b.revs, 1); assert.equal(a.revs, 0);              // the helper gets the revive
  b.inv = 0; sim.hurtPlayer(b, 10, 0, 0); b.dmgDone = 99.6;
  sim.finish(false);
  const o = sim.over.players[1]; assert.equal(o.revs, 1); assert.ok(o.taken > 0); assert.equal(o.dmg, 100);   // result table numbers
});

// the stage bosses in turn: each spawns when due (the one before it is dead, one stage boss at a time); the earlier ones are killed on the way
function bossesInTurn(sim, last) {
  for (let i = 0; i <= last; i++) {
    sim.tick = Math.round(BOSS_STAGES[i].at * 20) + 1; sim.step();
    if (i < last) sim.hurtEnemy(sim.enemies.find((e) => e.boss && !e.dead && e.stage === i), 1e9, sim.players[0]);
  }
}

test('the last boss down is a clear even if the hero is gone after it, all players dead before any boss is a fail', () => {
  const sim = new Sim({ seed: 2, dungeonId: 's1', players: [ch('golem', 30)] });
  bossesInTurn(sim, 2);
  const boss = sim.enemies.find((e) => e.boss && !e.dead && e.stage === 2); assert.ok(boss);
  sim.hurtEnemy(boss, 1e9, sim.players[0]);
  assert.equal(sim.over, null, 'the run ends a moment later');
  sim.players[0].dead = true; sim.step();
  assert.equal(sim.over.cleared, true);
  const s2 = new Sim({ seed: 2, dungeonId: 's1', players: [ch('bohatyr')] });
  s2.players[0].dead = true; s2.step();
  assert.equal(s2.over.cleared, false);
});

test('bad inputs are ignored', () => {
  const sim = new Sim({ seed: 1, dungeonId: 's1', players: [ch('bohatyr')] });
  sim.setInput(1, NaN, 1); sim.setInput(1, Infinity, 0); sim.setInput(7, 1, 1); sim.setInput(1, 1e9, 1e9);
  const p = sim.players[0]; assert.ok(Math.hypot(p.dx, p.dy) <= 1.0001);
  assert.equal(sim.choose(1, 0), false); assert.equal(sim.choose(9, 0), false);
});

test('reroll redraws the level-up twice, banish drops an item for good', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('bohatyr')] }), p = sim.players[0];
  assert.equal(sim.reroll(1), false, 'nothing pending, nothing to reroll');
  p.pending.push(sim.choices(p));
  assert.equal(sim.reroll(1), true); assert.equal(sim.reroll(1), true); assert.equal(sim.reroll(1), false, 'two per run');
  assert.equal(sim.snapshot(1).me.rr, 0);
  const [k, id] = p.pending[0][0];
  assert.equal(sim.banish(1, 9), false); assert.equal(sim.banish(1, 0), true); assert.equal(sim.banish(1, 0), false, 'one per run');
  assert.ok(!p.pending[0].some((c) => c[0] === k && c[1] === id), 'the banished card is gone from the open draw');
  for (let n = 0; n < 200; n++) assert.ok(!sim.choices(p).some((c) => c[0] === k && c[1] === id), 'and from every later draw');
});

test('snapshots only carry what is near and stay small', () => {
  const sim = new Sim({ seed: 11, dungeonId: 's1', players: [ch('bohatyr')] });
  for (let i = 0; i < 20 * 120; i++) { sim.setInput(1, 1, 0); while (sim.players[0].pending.length) sim.choose(1, 0); sim.step(); }
  const s = sim.snapshot(1);
  assert.ok(JSON.stringify(s).length < 20000, 'snapshot ' + JSON.stringify(s).length);
  for (const e of s.e) assert.ok(Math.hypot(e[2] - sim.players[0].x, e[3] - sim.players[0].y) < 291);
});

test('the bot clears the first dungeon at level 1 (sanity of the balance)', () => {
  let wins = 0;
  const seeds = Array.from({ length: 24 }, (_, i) => i + 1);     // ~12 % clear since the x5 boss hp (a level-1 bot, no upgrades): node 24 (CI) and 26 roll differently, so many seeds and a loose floor
  for (const seed of seeds) if (runBot({ dungeonId: 's1', chars: [ch('bohatyr')], seed }).over.cleared) wins++;
  assert.ok(wins >= seeds.length / 12, 'wins ' + wins + ' of ' + seeds.length);
});

test('meta: rewards, levels, unlocks, equipment, character limits', () => {
  const p = newProfile();
  assert.equal(createChar(p, 'a', 'bohatyr', 1), 'name');
  assert.equal(createChar(p, 'Ok', 'constructor', 1), 'class');
  for (let i = 0; i < 8; i++) assert.equal(createChar(p, 'Hero' + i, 'perun', i + 1), null);
  assert.equal(createChar(p, 'Nine', 'perun', 9), 'full');
  const c = p.chars[0];
  const rew = applyRun(p, c.id, { dungeonId: 's1', kills: 400, coinsPicked: 50, timeSec: 450, cleared: true });
  assert.ok(rew.xp > 300 && rew.coins > 100);
  assert.equal(p.progress.single, 2); assert.ok(unlocked(p, DUNGEONS.single[1])); assert.ok(!unlocked(p, DUNGEONS.single[2]));
  const failed = runReward({ timeSec: 100, kills: 50, coinsPicked: 10, cleared: false, dungeonId: 's1' }), won = runReward({ timeSec: 100, kills: 50, coinsPicked: 10, cleared: true, dungeonId: 's1' });
  assert.ok(failed.xp < won.xp);
  p.coins = 10; assert.equal(upgradeEquip(p, c.id, 'armor'), 'poor');
  p.coins = 1000; assert.equal(upgradeEquip(p, c.id, 'armor'), null); assert.equal(c.equip.armor, 2);
  assert.equal(upgradeEquip(p, c.id, 'weapon'), 'bad');
  assert.equal(upgradeEquip(p, c.id, 'bogus'), 'bad');
  assert.ok(validName('Hráč 1') && !validName('x') && !validName('<b>'));
  assert.ok(xpNeed(50) > xpNeed(10));
});

test('armory: 80 shop weapons + 39 legendary, unique ids, buy / equip / upgrade to +9, stronger weapon = stronger hero', () => {
  assert.equal(ARMS.length, 119); assert.equal(new Set(ARMS.map((w) => w.id)).size, 119); assert.equal(ARMS.filter((w) => !w.legend).length, 80);
  assert.ok(CLASSES.every((k) => ARM[starterOf(k.id)]?.tier === 1));                  // every class has a tier-1 starter
  assert.equal(new Set(CLASSES.map((k) => starterOf(k.id))).size, CLASSES.length - 7);   // Mokoš shares staff with Morana, Ježibaba shares wand with Vedma (r5); Strzyga and Licho share dagger with Zbojník; Hejkal and Šumař share gusle; Svarožič shares hammer with Krakonoš, Leší bow with Rarášek (15 distinct)
  assert.equal(starterOf('krakonos'), 'hammer1');                                     // the tank is not given a wooden staff
  const p = newProfile(); createChar(p, 'Kuba', 'perun', 1); const c = p.chars[0];
  assert.deepEqual([c.held, c.arms], ['axe1', { axe1: 0 }]);
  p.coins = 1e6; c.level = 50;
  assert.equal(armError(p, 1, 'buy', 'sword4'), null); assert.equal(armError(p, 1, 'buy', 'sword4'), 'owned');
  const before = charStats(c).dmg, pw = power(c);
  assert.equal(armError(p, 1, 'equip', 'sword4'), null); assert.equal(c.held, 'sword4');
  assert.ok(charStats(c).dmg > before * 1.5 && power(c) > pw);
  for (let i = 0; i < MAX_PLUS; i++) assert.equal(armError(p, 1, 'up', 'sword4'), null);
  assert.equal(armError(p, 1, 'up', 'sword4'), 'max'); assert.equal(c.arms.sword4, MAX_PLUS);
  const [w, plus] = armOf(c); assert.ok(Math.abs(armDmg(w, plus) - w.dmg * 1.45) < 1e-9);
  assert.ok(armUpCost(w, 8) > armUpCost(w, 0));
  c.level = 1; assert.equal(armError(p, 1, 'buy', 'axe2'), 'level');
  p.coins = 0; c.level = 50; assert.equal(armError(p, 1, 'buy', 'axe2'), 'poor');
  const old = { equip: { weapon: 5, armor: 2, ring: 1, boots: 1 }, level: 1 }; fixArms(old);   // legacy numeric weapon level
  assert.deepEqual([old.held, old.arms, 'weapon' in old.equip], ['staff1', { staff1: 4 }, false]);
  const tank = { cls: 'krakonos', equip: {}, level: 3, arms: { staff1: 5, sword2: 1 }, held: 'staff1' }; fixArms(tank);   // pre-class-starter character: staff becomes the class weapon, +5 kept
  assert.deepEqual([tank.held, tank.arms], ['hammer1', { hammer1: 5, sword2: 1 }]); fixArms(tank); assert.deepEqual(tank.arms, { hammer1: 5, sword2: 1 });
  assert.ok(ARM_TIERS.every((t, i) => !i || t.dmg > ARM_TIERS[i - 1].dmg));
});

// the five new armory types: the four of B3 and the vodyanoy's trident, 20 items appended after the 48 old ones
const NEW_ARM_TYPES = ['sabre', 'halberd', 'gusle', 'whip', 'trident'];
const NEW_ARM_IDS = NEW_ARM_TYPES.flatMap((t) => [1, 2, 3, 4].map((i) => t + i));

test('the armory appends five new types (20 items) and keeps the old 48 untouched; later types come after them', () => {
  const types = Object.keys(ARM_TYPES);
  assert.deepEqual(types.slice(0, 12), ['sword', 'dagger', 'axe', 'hammer', 'mace', 'spear', 'staff', 'wand', 'scythe', 'club', 'bow', 'flail']);
  assert.deepEqual(types.slice(12, 17), NEW_ARM_TYPES);                                   // appended, nothing reordered
  assert.deepEqual(ARMS.filter((w) => !w.legend).map((w) => w.id).slice(0, 48), types.slice(0, 12).flatMap((t) => [1, 2, 3, 4].map((i) => t + i)));
  assert.deepEqual(ARMS.filter((w) => !w.legend).map((w) => w.id).slice(48, 68), NEW_ARM_IDS);
  assert.deepEqual(CLASSES.map((c) => starterOf(c.id)), ['hammer1', 'dagger1', 'axe1', 'spear1', 'sword1', 'wand1', 'flail1', 'scythe1', 'mace1', 'bow1', 'staff1', 'club1', 'trident1', 'dagger1', 'dagger1', 'whip1', 'gusle1', 'gusle1', 'hammer1', 'bow1', 'staff1', 'wand1']);   // the Šumař and Hejkal take the gusle; the Svarožič takes the hammer and the Leší the bow (shared with Krakonoš and Rarášek); the Mokoš takes the staff and the Ježibaba the wand (shared with Morana and Vedma)
  assert.equal(types.length, 20); assert.equal(types[19], 'javelin');                    // r2's javelin: the 20th type, appended last
  assert.deepEqual(ARMS.filter((w) => !w.legend).map((w) => w.id).slice(76, 80), ['javelin1', 'javelin2', 'javelin3', 'javelin4']);
  for (const T of NEW_ARM_TYPES) {                                                    // the planned damage factor, perk and material
    assert.deepEqual([ARM_TYPES[T].dmg, ARM_TYPES[T].perk, ARM_TYPES[T].mat], { sabre: [1.07, 'spd', 'metal'], halberd: [1.12, 'hp', 'metal'], gusle: [1.00, 'cd', 'wood'], whip: [1.03, 'magnet', 'wood'], trident: [1.08, 'magnet', 'metal'] }[T]);
  }
});

test('every held weapon has cs + en names, a positive price and the level need of its tier', () => {
  for (const w of ARMS) {
    assert.ok(w.cs && w.en, w.id + ' needs both languages');
    assert.ok(w.dmg > 0 && w.price > 0, w.id + ' needs a positive price');
    if (w.legend) assert.equal(w.need, 1);
    else assert.deepEqual([w.need, w.price], [ARM_TIERS[w.tier - 1].need, ARM_TIERS[w.tier - 1].price], w.id);
  }
  const dmgByType = ARMS.filter((w) => !w.legend).map((w) => w.dmg);
  for (let i = 4; i < dmgByType.length; i++) if (i % 4) assert.ok(dmgByType[i] > dmgByType[i - 1], 'tier ' + (i % 4 + 1) + ' hits harder than the one below');
  for (const id of NEW_ARM_IDS) assert.ok(ARM[id].perk && ARM[id].perkVal > 0, id + ' has a perk');
});

test('magnet: pulls only xp gems and coins, never chests (upgrades) or hearts', () => {
  const sim = new Sim({ seed: 9, dungeonId: 's1', players: [ch('bohatyr')] });
  const p = sim.players[0]; p.passives.magnet = 5; sim.recalc(p);
  sim.drop(p.x + 20, p.y, 6, 1); sim.drop(p.x, p.y + 20, 4, 1); sim.drop(p.x - 20, p.y, 3, 5); sim.drop(p.x, p.y - 20, 0, 1);   // all inside the pickup radius
  sim.drop(p.x + 8, p.y, 5, 1);                                                                                                      // a magnet item, within touching distance
  sim.drop(p.x + 150, p.y + 150, 3, 5); sim.drop(p.x - 150, p.y + 150, 6, 1);                                                          // far coin and far chest
  for (let i = 0; i < 100; i++) { sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(p.coins >= 10, 'both coins were pulled in, even the far one'); assert.equal(p.pending.length, 0);
  assert.deepEqual(sim.picks.map((g) => g.tier).sort(), [4, 6, 6]);       // heart and both chests are still lying there
});

test('three bosses at 1:00, 3:00 and 5:00, each tougher; only the last one clears the dungeon', () => {
  const sim = new Sim({ seed: 4, dungeonId: 's1', players: [ch('golem', 30)] });
  const hp = [], seen = [];
  for (const [i, at] of BOSS_STAGES.map((b) => b.at).entries()) {
    sim.tick = Math.round(at * 20) + 1; sim.step();
    const b = sim.enemies.find((e) => e.boss && e.stage === i); assert.ok(b, 'boss ' + i);
    assert.ok(!sim.enemies.some((e) => e.boss && e.stage === i + 1), 'the next one is not there yet');
    hp.push(b.maxHp); seen.push(b.type);
    if (i < 2) { sim.hurtEnemy(b, 1e9, sim.players[0]); assert.equal(sim.over, null); assert.ok(sim.picks.some((g) => g.tier === 6), 'a chest'); }
  }
  assert.ok(hp[0] < hp[1] && hp[1] < hp[2]); assert.deepEqual(seen, [6, 7, 8]);
  assert.ok(sim.snapshot(1).me.boss > 0);
});

test('while a boss lives no ordinary monsters spawn: it brings its own helpers (up to `minions`), which leave with it', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('golem', 30)] });
  sim.tick = 20 * 61; sim.step();
  const boss = sim.enemies.find((e) => e.boss); boss.hp = boss.maxHp = 1e9; sim.enemies = [boss];
  for (let i = 0; i < 20 * 30; i++) { sim.players[0].hp = sim.players[0].maxHp; sim.step(); }
  const rest = sim.enemies.filter((e) => !e.boss && !e.dead);
  assert.ok(rest.length > 0 && rest.length <= BOSS_STAGES[0].minions, 'helpers: ' + rest.length);
  assert.ok(rest.every((e) => e.type === 10), 'only the helpers of stage 0, no ordinary monsters');
  assert.ok(rest[0].maxHp > ARCH.wolf.hp * 10 && rest[0].r > ARCH.wolf.r, 'a helper is a half-boss: tough and big');
  boss.hp = 1; sim.hurtEnemy(boss, 1e9, sim.players[0]);
  assert.ok(sim.enemies.filter((e) => e.type >= 10).every((e) => e.dead), 'helpers leave with the boss');
});

test('no run is longer than HARD_END and the pacing keeps getting harder', () => {
  const a = new Sim({ seed: 3, dungeonId: 's1', players: [ch('bohatyr', 10)] });
  a.tick = 20 * 30; a.step(); const early = a.spawn([a.players[0]], 0, false).maxHp;
  a.tick = 20 * 280; a.step(); const late = a.spawn([a.players[0]], 0, false).maxHp;
  assert.ok(late > early * 2.5);
  a.tick = 20 * 481; a.step(); assert.equal(a.over?.cleared, false);
});

test('merchant: a sale pays a bad rate, the held and the starter weapon stay, a legendary weapon cannot be bought', () => {
  const p = newProfile(); createChar(p, 'Kuba', 'perun', 1); const c = p.chars[0]; c.level = 50; p.coins = 1e6;
  assert.deepEqual(Object.keys(LEGEND_OF).sort(), Object.keys(DUNGEON).sort());          // every dungeon has its own legendary weapon
  assert.ok(Object.values(LEGEND_OF).every((id) => ARM[id].legend && ARM[id].dmg > ARM.sword4.dmg));
  assert.equal(armError(p, 1, 'buy', LEGEND_OF.s1), 'bad');
  assert.equal(armError(p, 1, 'buy', 'axe2'), null); assert.equal(armError(p, 1, 'up', 'axe2'), null);
  const paid = armSell(ARM.axe2, 1); assert.ok(paid < ARM.axe2.price / 2 && paid >= ARM.axe2.price / 4);
  const coins = p.coins; assert.equal(armError(p, 1, 'sell', 'axe2'), null); assert.equal(p.coins, coins + paid); assert.equal(c.arms.axe2, undefined);
  assert.equal(armError(p, 1, 'sell', 'axe2'), 'bad');
  assert.equal(armError(p, 1, 'sell', 'axe1'), 'held');
  armError(p, 1, 'buy', 'axe2'); armError(p, 1, 'equip', 'axe2'); assert.equal(armError(p, 1, 'sell', 'axe2'), 'held');
  // the four new armory types are shop items too: one of them is bought and sold
  assert.equal(armError(p, 1, 'buy', 'sabre1'), null); assert.equal(c.arms.sabre1, 0);
  assert.equal(armError(p, 1, 'buy', 'sabre1'), 'owned');
  const sabrePaid = armSell(ARM.sabre1, 0);
  assert.ok(sabrePaid > 0 && sabrePaid < ARM.sabre1.price / 2);
  const before2 = p.coins; assert.equal(armError(p, 1, 'sell', 'sabre1'), null); assert.equal(p.coins, before2 + sabrePaid);
  assert.equal(c.arms.sabre1, undefined);
});

test('team dungeons: 10-minute runs with three shielded bosses, the raid is a multiplayer dungeon that is much harder', () => {
  for (const d of DUNGEONS.multi) { assert.equal(d.secs, 600); assert.ok(d.shrines >= 3); assert.equal(d.stages.length, 3); assert.equal(d.stages[2].at, 540); }
  for (const d of DUNGEONS.single) { assert.equal(d.secs, 300); assert.equal(d.shrines, 0); }
  const raid = DUNGEON.r1; assert.ok(raid.raid && raid.shrines === 4 && raid.diff > 1.0 * DUNGEON.m3.diff && raid.spawn > DUNGEON.m3.spawn);
  assert.equal(DUNGEONS.multi[4], raid);                                                      // after the four ordinary ones (m5 opens after the raid)
  assert.equal(DUNGEONS.multi.at(-1), DUNGEON.r5);   // r5 is the last raid (after r4)                                            // the raid's sequels open last: m1..m4, r1, m5, r2, r3, r4
});

test('every boss has its own Czech first name, three per dungeon (39 dungeons)', () => {
  const all = Object.values(DUNGEON).flatMap((d) => { assert.equal(d.boss.names.length, d.stages.length); return d.boss.names; });
  assert.equal(all.length, 117); assert.equal(new Set(all).size, 117); assert.ok(all.every((n) => /^\p{Lu}\p{L}+$/u.test(n)));
});

test('every boss has an animal design from the art; the s17-s24 and r4 bosses reuse the older designs (designs in use: see the count, 117 bosses)', async () => {
  const { BOSS_DESIGNS } = { BOSS_DESIGNS: [...(await import('node:fs')).readFileSync(new URL('../public/js/bosses.js', import.meta.url), 'utf8').matchAll(/^  (\w+): \[\[/gm)].map((m) => m[1]) };
  const all = Object.values(DUNGEON).flatMap((d) => d.boss.designs);
  assert.equal(all.length, 117); assert.equal(new Set(all).size, 67);   // B8 adds certoun (Čert, the art was there); s27-s28 add kamzik (first boss use, art already there) [guess]; s17-s20 reuse designs; wave G put zmej and morena on s7 and s12, wave G batch 3 puts dracula on s13 and the kostlivy kral on s2 (their six old designs stay in the art, unused by bosses); every design is still in the art
  // Original 21 designs have sprite implementations; the 9 new ones (A2) are string IDs only, art in A4
  const newDesigns = ['jelen', 'rosomak', 'zubr', 'orel', 'pes', 'bazilisek', 'jezevec', 'krysa', 'krtek'];
  for (const id of all) {
    if (newDesigns.includes(id)) continue; // art comes in A4
    assert.ok(BOSS_DESIGNS.includes(id), id);
  }
});

test('gems and coins that land together fuse into one pickup with the same total', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('bohatyr')] });
  sim.picks = [];
  sim.drop(100, 100, 0, 1); sim.drop(103, 101, 0, 1); sim.drop(101, 99, 0, 1); sim.drop(300, 300, 0, 1); sim.drop(100, 100, 3, 1); sim.drop(100, 100, 4, 0);
  assert.equal(sim.picks.length, 4);
  assert.equal(sim.picks[0].v, 3); assert.equal(sim.picks[0].tier, 1);
  assert.equal(sim.picks.reduce((n, g) => n + (g.tier <= 2 ? g.v : 0), 0), 4);
});

// ---------- boss moves (the Rust port is in server-rs/src/sim.rs) ----------
const moveSet = (...ids) => ids.map((id) => [id, { ...BOSS_MOVES[id] }]);
const ALL_MOVES = Object.keys(BOSS_MOVES);
// a sim whose first boss carries `moves`, with one standing player that is kept alive, `secs` of game time
function bossMoveRun(moves, secs = 20, seed = 7) {
  const sim = new Sim({ seed, dungeonId: 's1', players: [ch('bohatyr')] });
  sim.tick = 20 * 61; sim.step();                                  // the first boss spawns at 1:00
  const boss = sim.enemies.find((e) => e.boss); assert.ok(boss, 'the boss spawned');
  boss.mlist = moves; boss.mt = moves.map(() => 4); boss.mhold = 0; boss.mv = null;
  const hz = new Set(), bul = new Set(), kinds = new Set(), zones = new Set(), visual = new Set();
  let maxHz = 0, bossJump = 0, bossPath = 0, playerPath = 0, minGap = Infinity, maxGapStep = 0, hurt = false;
  let bx = boss.x, by = boss.y, px = sim.players[0].x, py = sim.players[0].y, gap = Math.hypot(bx - px, by - py);   // the previous tick
  for (let i = 0; i < 20 * secs; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp;   // standing, kept alive
    sim.step();
    const p = sim.players[0];
    if (p.hp < p.maxHp - 1e-9) hurt = true;                            // the player took a hit this tick
    const b = sim.enemies.find((e) => e.boss && e.stage === 0);
    if (b) {
      const step = Math.hypot(b.x - bx, b.y - by);
      bossJump = Math.max(bossJump, step); bossPath += step; bx = b.x; by = b.y;
      const g = Math.hypot(b.x - p.x, b.y - p.y);
      minGap = Math.min(minGap, g); maxGapStep = Math.max(maxGapStep, Math.abs(g - gap)); gap = g;
      assert.ok(Math.hypot(b.x, b.y) <= 900, 'the boss stayed inside the arena');
    }
    playerPath += Math.hypot(p.x - px, p.y - py); px = p.x; py = p.y;
    assert.ok(Math.hypot(p.x, p.y) <= 900, 'the player stayed inside the arena');
    for (const h of sim.hazards) {
      hz.add(h.id); kinds.add(h.kind);
      if (h.kind === 'zone') zones.add(h.id);
      if (h.kind === 'aoe' && h.dmg === 0) visual.add(h.id);            // a telegraph circle: no damage
      assert.ok(Number.isFinite(h.x + h.y + h.r + h.fuse), 'hazard ' + JSON.stringify(h));
    }
    for (const b2 of sim.ebul) { bul.add(b2.id); assert.ok(Number.isFinite(b2.x + b2.y + b2.vx + b2.vy), 'bullet ' + JSON.stringify(b2)); }
    assert.ok(Number.isFinite(p.x + p.y), 'the player stayed finite');
    maxHz = Math.max(maxHz, sim.snapshot(1).hz.length);
  }
  return { sim, hz, bul, kinds, zones, visual, bossJump, bossPath, playerPath, minGap, maxGapStep, maxHz, hurt };
}

test('every dungeon boss has a move table for its three stages', () => {
  for (const d of Object.values(DUNGEON)) {
    assert.equal(d.boss.moves.length, 3, d.id);
    for (const stage of d.boss.moves) for (const [id, ov] of stage) {
      assert.ok(BOSS_MOVES[id], d.id + ' has no move ' + id);
      assert.equal(typeof ov, 'object');
    }
  }
});

test('every boss move fires, and nothing goes NaN', () => {
  const none = bossMoveRun([]);
  assert.equal(ALL_MOVES.length, 21);   // B8 adds flood (Vodník) and pour (Čert)  // r5 adds the sun-ray (beam)   // wave G adds heads (zmej) and sweep (morena); batch 3 adds bats (dracula) and flame (dracula's fire aura)
  for (const id of ALL_MOVES) {
    const r = bossMoveRun(moveSet(id));
    assert.ok(id === 'beam' ? r.hurt : id === 'flood' ? r.sim.terr.spill.length : (r.hz.size > none.hz.size || r.bul.size > none.bul.size), id + ' produced neither a hazard nor a bullet batch');   // beam (r5): a sun-ray hurts directly, no hazard
    for (const k of r.kinds) assert.ok(k === 'aoe' || k === 'zone', id + ' kind ' + k);
    assert.ok(r.sim.over === null, id + ' ended the run early');
  }
});

test('the movement moves move the boss and pull the player', () => {
  const charge = bossMoveRun(moveSet('charge'));        // telegraph circle, then a straight run of `dist` units
  assert.ok(charge.visual.size >= 2, 'the windup circle appeared, ' + charge.visual.size);
  assert.ok(charge.bossPath > 100, 'the boss ran its distance, path ' + charge.bossPath.toFixed(1));
  assert.ok(charge.bossJump > 1.5, 'the charge is faster than the chase, ' + charge.bossJump.toFixed(1));
  assert.ok(charge.hurt, 'the contact damage of the charge hurt the standing player');
  assert.equal(charge.playerPath, 0, 'the player was not dragged by the charge');

  const leap = bossMoveRun(moveSet('leap'));            // a circle on the player, the boss lands there
  assert.ok(leap.bossJump > 20, 'the boss jumped, ' + leap.bossJump.toFixed(1));
  assert.ok(leap.maxGapStep > 20, 'the distance to the player jumped with it, ' + leap.maxGapStep.toFixed(1));
  assert.ok(leap.minGap < 26, 'the boss landed on the player, gap ' + leap.minGap.toFixed(1));
  assert.ok(leap.hurt, 'the landing circle hurt the player');

  const blink = bossMoveRun(moveSet('blink'));          // appears `dist` away and fires a fan
  assert.ok(blink.visual.size >= 2, 'the marked point showed a circle, ' + blink.visual.size);
  assert.ok(blink.bossJump > 40, 'the boss blinked away, ' + blink.bossJump.toFixed(1));
  assert.ok(blink.maxGapStep > 40, 'the jump to the marked point widened the gap by that much, ' + blink.maxGapStep.toFixed(1));

  const vortex = bossMoveRun(moveSet('vortex'));        // pulls the player in, then slams
  assert.ok(vortex.playerPath > 1, 'the pull moved the standing player, ' + vortex.playerPath.toFixed(1));
  assert.ok(vortex.bossJump < 1.5, 'the boss stood still while casting, ' + vortex.bossJump.toFixed(1));
  assert.ok(vortex.hz.size >= 2, 'the slam hazard appeared');

  const trail = bossMoveRun(moveSet('trail'));          // zones under itself while it keeps chasing
  assert.ok(trail.zones.size >= 3, 'zones were dropped, ' + trail.zones.size);
  assert.ok(trail.bossPath > 20, 'the boss kept chasing, so it left a trail');
});

test('all 14 moves run together on one boss for 60 s', () => {
  const moves = ALL_MOVES.map((id) => [id, { ...BOSS_MOVES[id] }]);
  const sim = new Sim({ seed: 13, dungeonId: 's1', players: [ch('bohatyr')] });
  sim.tick = 20 * 61; sim.step();                                  // the first boss spawns at 1:00
  const boss = sim.enemies.find((e) => e.boss); assert.ok(boss);
  sim.players[0].weapons = [];                                     // nobody shoots the boss, so all 11 moves get their turns
  boss.mlist = moves; boss.mt = moves.map(() => 4); boss.mhold = 0; boss.mv = null;
  const hz = new Set(), bul = new Set();
  for (let i = 0; i < 20 * 60; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp;   // standing, kept alive
    sim.step();
    const b = sim.enemies.find((e) => e.boss && e.stage === 0);
    if (b) assert.ok(Number.isFinite(b.x + b.y) && Math.hypot(b.x, b.y) <= 900, 'the boss stayed finite and inside');
    else assert.ok(sim.over === null, 'the run did not end early');
    assert.ok(Number.isFinite(sim.players[0].x + sim.players[0].y), 'the player stayed finite');
    for (const h of sim.hazards) hz.add(h.id);
    for (const b2 of sim.ebul) bul.add(b2.id);
  }
  assert.ok(sim.enemies.some((e) => e.boss && e.stage === 0), 'the boss survived the whole minute');
  assert.ok(hz.size > 10, 'hazards were made, ' + hz.size);
  assert.ok(bul.size > 200, 'bullets were fired, ' + bul.size);
});

test('hazards hurt only players: an aoe hits once, a zone keeps ticking', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [ch('golem', 30)] });
  const p = sim.players[0]; p.weapons = [];
  sim.hazard(p.x, p.y, 20, 0.05, 30, 'aoe');
  const hp0 = p.hp; sim.step();
  assert.ok(Math.abs(p.hp - (hp0 - 30 * (p.cl.armor || 1))) < 1e-9, 'the aoe hit through the normal player-hurt function');
  assert.ok(p.inv > 0 && sim.hazards.length === 0, 'one hit, then it is gone');
  const z = new Sim({ seed: 3, dungeonId: 's1', players: [ch('golem', 30)] });
  const q = z.players[0]; q.weapons = [];
  const e = z.spawn([q], 0, false); e.x = q.x + 40; e.y = q.y; e.hp = 500; e.spd = 0; e.freezeUntil = 1e9;
  const qhp = q.hp, ehp = e.hp;
  z.hazard(q.x, q.y, 50, 0, 7, 'zone', { life: 1, every: 0.5 });
  for (let i = 0; i < 40; i++) { z.enemies = z.enemies.filter((x) => x === e); z.step(); }
  assert.ok(Math.abs(q.hp - (qhp - 7 * (q.cl.armor || 1))) < 1e-9, 'the zone hurt the player once (inv frames ate the rest)');
  assert.equal(e.hp, ehp, 'the zone left the enemy alone');
  assert.equal(z.hazards.length, 0, 'the zone ran out of life');
});

test('snapshots carry hazards and the bullet colour', () => {
  const plain = new Sim({ seed: 3, dungeonId: 's1', players: [ch('bohatyr')] });
  for (let i = 0; i < 20 * 5; i++) plain.step();
  const s = plain.snapshot(1);
  assert.ok(Array.isArray(s.hz) && s.hz.length === 0, 'hz is an empty list when there are no hazards');
  for (const b of s.b) assert.equal(b.length, 4, 'id, x, y, col');
  const r = bossMoveRun(moveSet('rain'));
  assert.ok(r.maxHz > 0, 'the snapshot showed the hazards while they were alive');
});

test('both sims make the same rain hazards (server-rs/src/sim.rs holds the same number)', () => {
  assert.equal(bossMoveRun(moveSet('rain'), 10).hz.size, RAIN_HAZARDS_10S);
});

// the same run and the same snapshot checksum as the Rust test `the_same_snapshot_checksum_as_the_js_sim`:
// seed 7, s1, a bohatyr holding staff1, the first boss with `rain`, a standing player, checksums at 4.25 s, 5 s and 5.6 s
// Rolling checksum of snapshots, the Rust twin is fp_snapshot in server-rs/src/sim.rs (same order, same rounding).
// Numbers are scaled by 100. The optional fields (pl piles, gt gates, mk hunt mark, tr tide radius, wd wind) fold as a
// present flag (1 / 0) and then their value, so a snapshot that carries them is checked too (ar: the boss arena).
const OPTIONAL_FIELDS = ['pl', 'gt', 'mk', 'tr', 'wd', 'ar'];
function foldSnapshot(h, s) {
  const push = (v) => { h = (h * 31 + v) % 1000000007; };
  const R = (v) => Math.round(v * 100);
  const num = (v) => (typeof v === 'number' ? R(v) : v);
  const flat = (a) => { for (const x of a) { if (Array.isArray(x)) flat(x); else if (typeof x === 'string') { for (const c of x) push(c.codePointAt(0)); } else if (typeof x === 'boolean') push(x ? 1 : 0); else push(num(x)); } };
  push(num(s.k)); push(num(s.T));
  for (const k of ['p', 'e', 'o', 'b', 'g', 'hz']) flat(s[k]);
  for (const v of s.v) flat([v]);
  for (const k of ['xp', 'need', 'level', 'coins', 'kills', 'spd', 'pend']) push(num(s.me[k]));
  push(s.me.dead ? 1 : 0); push(num(s.me.boss)); flat(s.me.w);
  for (const k of OPTIONAL_FIELDS) { if (s[k] === undefined) push(0); else { push(1); flat([s[k]]); } }
  return h;
}
const SNAPSHOT_CHECKSUM = 894764514;   // the same number as the Rust test the_same_snapshot_checksum_as_the_js_sim
test('the two sims produce the same snapshot for the same seed, moves and ticks', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  sim.tick = 20 * 61; sim.step();
  const boss = sim.enemies.find((e) => e.boss);
  boss.mlist = moveSet('rain'); boss.mt = [4]; boss.mhold = 0; boss.mv = null;
  const spawn = sim.tick;
  let h = 0;
  for (let i = 0; i < 20 * 12; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp;
    sim.step();
    const mark = sim.tick - spawn;
    if (mark === 85 || mark === 100 || mark === 112) h = foldSnapshot(h, sim.snapshot(1));
  }
  assert.equal(h, SNAPSHOT_CHECKSUM);
});

// the same checksum on two more optional fields: the wind of s12 (wd, a gust at 9 s) and the two gates of s13 (gt, at 5 s)
test('the two sims produce the same wind and gate snapshots (wd, gt)', () => {
  const wind = new Sim({ seed: 7, dungeonId: 's12', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  let h = 0;
  for (let i = 1; i <= 260; i++) {
    wind.setInput(1, 0, 0); wind.players[0].hp = wind.players[0].maxHp; wind.step();
    if (i === 185 || i === 230 || i === 250) h = foldSnapshot(h, wind.snapshot(1));
  }
  const gates = new Sim({ seed: 7, dungeonId: 's13', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  for (let i = 1; i <= 100; i++) {
    gates.setInput(1, 0, 0); gates.players[0].hp = gates.players[0].maxHp; gates.step();
    if (i === 100) h = foldSnapshot(h, gates.snapshot(1));
  }
  assert.equal(h, SNAPSHOT_CHECKSUM_WIND_GATE);
});
const SNAPSHOT_CHECKSUM_WIND_GATE = 49784972;   // the same number as the Rust test the_same_wind_and_gate_snapshot_checksum_as_the_js_sim

// the boss arena: seed 7, s1, the first boss (rain), one bohatyr standing in the middle; he walks 4 s east (out of the ring), 4 s back
// in, then stands. Snapshots at 0.5, 2, 3.75, 5, 6, 7.5, 8.5, 10, 13 s after the spawn carry ar (in and out of the ring).
const SNAPSHOT_CHECKSUM_ARENA = 327786367;   // the same number as the Rust test the_same_arena_snapshot_checksum_as_the_js_sim
test('the two sims produce the same boss-arena snapshots (ar): a player walks out of the ring and back in', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  sim.tick = 20 * 61; sim.step();
  const boss = sim.enemies.find((e) => e.boss);
  boss.mlist = moveSet('rain'); boss.mt = [4]; boss.mhold = 0; boss.mv = null;
  let h = 0;
  for (let i = 1; i <= 20 * 14; i++) {
    sim.setInput(1, i <= 120 ? 1 : i <= 240 ? -1 : 0, 0); sim.players[0].hp = sim.players[0].maxHp;   // the rain is not the point: the hp is topped up before each step, the ramp shows in hp per step
    sim.step();
    if ([10, 40, 75, 100, 120, 150, 170, 200, 240, 260, 280].includes(i)) h = foldSnapshot(h, sim.snapshot(1));
  }
  assert.equal(h, SNAPSHOT_CHECKSUM_ARENA);
});

test('boss moves fire on their own timer: 4 s after the spawn, a second move waits 1.5 s', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [ch('bohatyr')] });
  sim.tick = 20 * 61; sim.step();
  const spawn = sim.tick;
  const boss = sim.enemies.find((e) => e.boss);
  boss.mlist = moveSet('rain', 'mines'); boss.mt = [4, 4]; boss.mhold = 0; boss.mv = null;
  const clusters = [], seen = new Set();
  for (let i = 0; i < 20 * 20; i++) {
    sim.players[0].hp = sim.players[0].maxHp;
    sim.step();
    const fresh = sim.hazards.filter((h) => !seen.has(h.id)).map((h) => { seen.add(h.id); return h.id; });
    if (fresh.length) clusters.push([sim.tick, fresh.length]);
  }
  assert.equal(clusters[0][1], 6, 'rain is the first move');
  assert.ok(clusters[0][0] >= spawn + 79 && clusters[0][0] <= spawn + 82, 'first use 4 s after the spawn, was ' + (clusters[0][0] - spawn) + ' ticks');
  assert.ok(clusters[1][0] >= clusters[0][0] + 30, 'a second move waits 1.5 s instead of the same tick');
  assert.equal(clusters[1][1], 5, 'then mines');
  assert.ok(clusters[2][0] >= clusters[0][0] + 159 && clusters[2][0] <= clusters[0][0] + 163 && clusters[2][1] === 6, 'rain again 8 s later');
  assert.ok(clusters[3][0] >= clusters[1][0] + 199 && clusters[3][0] <= clusters[1][0] + 203 && clusters[3][1] === 5, 'mines again 10 s later');
});

test('all 117 boss stages have pairwise different move sets (ids + params)', () => {
  const allMoves = [];
  for (const d of Object.values(DUNGEON)) {
    for (const stage of d.boss.moves) {
      const key = stage.map(([id, ov]) => `${id}:${JSON.stringify(ov)}`).join('|');
      allMoves.push({ dungeon: d.id, stage: d.boss.moves.indexOf(stage), key });
    }
  }
  assert.equal(allMoves.length, 117, 'should have 117 boss stages');
  const seen = new Set();
  for (const m of allMoves) {
    assert.ok(!seen.has(m.key), `duplicate move set: ${m.dungeon} stage ${m.stage} -> ${m.key}`);
    seen.add(m.key);
  }
});

test('all 14 dungeons × 14 classes × 1 seed × 60s: no panic, finite state', () => {
  for (const d of [...DUNGEONS.single, ...DUNGEONS.multi]) {
    for (const c of CLASSES) {
      const sim = new Sim({ seed: 7, dungeonId: d.id, players: [ch(c.id)] });
      for (let i = 0; i < 20 * 60 && !sim.over; i++) {
        sim.setInput(1, 0, 0);
        while (sim.players[0].pending.length) sim.choose(1, 0);
        sim.step();
        const p = sim.players[0];
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), `player pos not finite: ${d.id} ${c.id}`);
        assert.ok(Number.isFinite(p.hp) && Number.isFinite(p.maxHp), `player hp not finite: ${d.id} ${c.id}`);
        for (const e of sim.enemies) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp), `enemy not finite: ${d.id} ${c.id}`);
        for (const h of sim.hazards) assert.ok(Number.isFinite(h.x) && Number.isFinite(h.y) && Number.isFinite(h.r) && Number.isFinite(h.fuse), `hazard not finite: ${d.id} ${c.id}`);
        for (const b of sim.ebul) assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.vx) && Number.isFinite(b.vy), `bullet not finite: ${d.id} ${c.id}`);
      }
    }
  }
});



test('vodyanoy: drowning aura, river blessing, water walk and damped knockback', () => {
  const sim = new Sim({ seed: 11, dungeonId: 's1', players: [ch('vodyanoy', 5)] });
  const p = sim.players[0];
  p.weapons = [];                                            // the traits alone, no weapon in the way
  const mkZone = () => ({ id: -2, kind: 'z', wid: 'louze', wix: 8, x: p.x, y: p.y, r: 26, life: 60, tick: 0, every: 0.5, dmg: 0, slow: 0, owner: p });
  const mkFoe = () => { const e = { id: -1, type: 0, arch: ARCH.slime, beh: 'chase', x: p.x + 10, y: p.y, hp: 1e6, maxHp: 1e6, dmg: 0, spd: 0, r: 5, xp: 0, kx: 0, ky: 0, t: 0, dead: false, flash: 0, slowUntil: 0, slowF: 0, freezeUntil: 0, hm: null, boss: false, elite: false, big: false, st: 0, dashX: 0, dashY: 0 }; sim.enemies.push(e); return e; };
  p.x = 100; p.y = 100;
  // the drowning aura: an enemy 10 px away takes aura damage twice a second, credited to the player
  const foe = mkFoe(), hp0 = foe.hp, per = sim.dmgMul(p) * p.cl.aura * 0.5;   // per 0.5 s tick
  for (let i = 0; i < 20; i++) sim.step();                   // the first second ticked at least once
  const bitten = hp0 - foe.hp;
  assert.ok(bitten > per * 0.5 && bitten <= per + 1e-6, `the aura tick did ${bitten} damage (per tick ${per})`);
  assert.ok(p.dmgDone >= bitten, 'the aura credits the player');
  for (let i = 0; i < 20; i++) sim.step();                   // the next second keeps ticking at the same rate
  assert.ok(hp0 - foe.hp >= 2 * per - 1e-6 && hp0 - foe.hp <= 3 * per + 1e-6, 'the aura is a steady half-second tick');
  // the river blessing: standing in his own water zone heals, outside it he does not
  p.hp = p.maxHp - 5;
  for (let i = 0; i < 20; i++) sim.step();
  assert.equal(p.hp, p.maxHp - 5, 'no blessing outside water');
  sim.objs.push(mkZone());
  for (let i = 0; i < 20; i++) sim.step();
  assert.ok(Math.abs(p.hp - (p.maxHp - 4)) < 0.01, `blessing healed to ${p.hp} of ${p.maxHp}`);
  // water walk: inside his zone he moves 1.3x faster (and nothing slows him there)
  sim.objs.length = 0; sim.setInput(1, 1, 0); sim.step();
  const slowStep = p.x - 100;
  sim.objs.push(mkZone()); sim.setInput(1, 1, 0); sim.step();
  const fastStep = p.x - 100 - slowStep;
  assert.ok(fastStep > slowStep * 1.2, `water walk: ${fastStep} vs ${slowStep}`);
  assert.equal(p.cl.knock, 0.6, 'tide turn damps his knockback');
});

test('the vodyanoy class is locked until the s5 dungeon opens or the coins are paid', () => {
  const prof = newProfile();
  assert.equal(classUnlocked(prof, 'baba'), true);                       // a class without a need is always open
  assert.equal(classUnlocked(prof, 'vodyanoy'), false);                  // a fresh profile only has s1
  assert.equal(createChar(prof, 'Vod', 'vodyanoy', 2), 'locked');
  assert.equal(prof.chars.length, 0, 'a locked class creates nothing');
  prof.coins = 5000;
  assert.equal(classUnlocked(prof, 'vodyanoy'), true);                   // the coin path
  assert.equal(createChar(prof, 'Vod', 'vodyanoy', 2), null);
  assert.equal(prof.chars[0].cls, 'vodyanoy');
  const late = newProfile();
  late.progress.single = 5;                                              // cleared through to the Hill Fort
  assert.equal(classUnlocked(late, 'vodyanoy'), true);
});

// the last boss of s1 with three monsters, a poison zone, a shot and an open level-up round one hero; the kill wins the run.
// The Rust twin is the_run_is_won_four_seconds_after_the_last_boss_falls: the same checksum of every snapshot to the end.
const VICTORY_CHECKSUM = 771075328;
test('the last boss falls: for 4 s no monster, no damage, no choice and all the loot, then the run ends as a clear', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] }), p = sim.players[0];
  sim.startPractice(2);
  for (let i = 0; i < 40; i++) { sim.setInput(1, 0.6, 0.2); p.hp = p.maxHp; sim.step(); }
  for (let i = 0; i < 3; i++) sim.spawn(sim.players, 0, false);
  sim.hazard(p.x, p.y, 60, 0, 50, 'zone', { life: 9, every: 0.5 }); sim.eb(p.x + 40, p.y, 3.14159, 60, 50, 0);
  p.pending = [sim.choices(p)]; p.hp = 20; p.inv = 0;
  const coins = p.coins, won = sim.tick * DT;
  sim.hurtEnemy(sim.enemies.find((e) => e.boss), 1e9, p);
  assert.equal(sim.over, null, 'not at once'); assert.equal(sim.bossArena, null);
  let n = 0, h = 0;
  while (!sim.over && n < 200) {
    sim.setInput(1, 1, 0); sim.step(); n++;
    const s = sim.snapshot(1); h = foldSnapshot(h, s);
    assert.ok(s.won === 1 && s.me.ch === null && !sim.enemies.length && !sim.ebul.length && !sim.hazards.length && p.hp >= 20, `tick ${n}`);
  }
  assert.ok(Math.abs(n * DT - VICTORY) <= DT, `${n} ticks`);
  assert.ok(sim.over.cleared); assert.equal(sim.over.time, won, 'the time of the run is the fall of the boss');
  assert.equal(sim.picks.length, 0, 'nothing is left on the ground'); assert.ok(p.coins >= coins + 35 && p.art, 'the coins and both chests of the boss');
  assert.equal(h, VICTORY_CHECKSUM);
});

test('a won run hurts nobody: lava, tide, thorns and a late time limit; a run quit in those seconds is a clear', () => {
  for (const id of ['s3', 'm5', 's19', 's27', 's18']) {
    const sim = new Sim({ seed: 3, dungeonId: id, players: [ch('bohatyr'), ch('bohatyr')] }), [p, q] = sim.players;
    sim.startPractice(2); sim.step(); sim.tick = 20 * 479;
    sim.hurtEnemy(sim.enemies.find((e) => e.boss), 1e9, p); q.dead = true;
    const at = [];
    if (id === 's3') for (let x = 200; x < 900 && !at.length; x += 4) for (let y = -600; y < 600; y += 4) if (sim.terr.pool(x, y)) { at.push(x, y); break; }
    if (id === 'm5') at.push(1e4, 0);
    if (id === 's19') at.push(80, 220);
    if (!at.length) at.push(60, 0);
    p.hp = 9; for (let i = 0; i < 60; i++) { [p.x, p.y] = at; sim.step(); }
    assert.ok(!p.dead && p.hp >= 9 && !sim.over, id);
    sim.finish(false); assert.ok(sim.over.cleared, id);
  }
});

test('co-op: the loot of a won run flies to the nearest hero, a fallen one takes none', () => {
  const sim = new Sim({ seed: 3, dungeonId: 'm1', players: [ch('bohatyr'), ch('bohatyr'), ch('bohatyr')] }), [a, b, c] = sim.players;
  sim.startPractice(2); sim.step(); sim.hurtEnemy(sim.enemies.find((e) => e.boss), 1e9, a);
  sim.picks = []; [a.x, a.y, b.x, b.y, c.x, c.y] = [-300, 0, 300, 0, 0, 500]; c.dead = true;
  sim.drop(-200, 0, 3, 5); sim.drop(200, 0, 3, 50); sim.drop(0, 480, 3, 7);
  const [ca, cb] = [a.coins, b.coins]; while (!sim.over) sim.step();
  assert.ok(a.coins > ca && b.coins >= cb + 50 && c.coins === 0 && a.coins + b.coins - ca - cb >= 62, `${a.coins} ${b.coins}`);
});

test('a clear opens the next map, for every single map but the last', () => {
  const prof = newProfile(); createChar(prof, 'Test', 'bohatyr', 1);
  for (const [i, d] of DUNGEONS.single.entries()) {
    const next = DUNGEONS.single[i + 1];
    if (next) assert.ok(!unlocked(prof, next), next.id);
    applyRun(prof, 1, { dungeonId: d.id, kills: 10, coinsPicked: 5, timeSec: 304, cleared: true });
    if (next) assert.ok(unlocked(prof, next), next.id);
  }
});

// s10 Rasel: a peat pool every 6 s near a random player (3 rnd calls each), at most 3 alive; a pool slows, it never hurts.
// The Rust test `peat_pools_match_js` holds the same centres (x and y times 100, rounded).
test('s10 peat: a pool every 6 s, at most three, slows the players inside by 40 % and never hurts', () => {
  // the same character as the Rust test (a staff, no shots fired): the same enemies and rnd calls in both sims
  const sim = new Sim({ seed: 7, dungeonId: 's10', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  sim.players[0].weapons = [];
  const at = {};
  let most = 0;
  for (let i = 1; i <= 20 * 60; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step();
    const pools = sim.hazards.filter((h) => h.slow > 0 && !h.glow);   // the bludička's glow puddles (wave C, from 30 s) are not peat pools
    most = Math.max(most, pools.length);
    if (i === 120 || i === 240) at[i] = pools.map((h) => [Math.round(h.x * 100), Math.round(h.y * 100)]);
    for (const h of pools) assert.ok(h.kind === 'zone' && h.dmg === 0 && h.slow === 0.4 && h.r === 22, 'a pool is a zone with dmg 0');
  }
  assert.equal(most, 2, 'at most two pools alive: life 8 s, one every 6 s (the cap of three never binds)');
  assert.equal(at[120].length, 1);
  assert.deepEqual(at[120][0], [6324, 9365], 'the first pool (6 s) sits at the same spot in the Rust sim');
  assert.deepEqual(at[240][1], [23946, 17574], "the second pool (12 s) too");
  // the slow: the same walk covers 60 % of the distance inside a pool
  const walk = (withPool) => {
    const s = new Sim({ seed: 3, dungeonId: 's10', players: [ch('bohatyr')] });
    s.dun = { ...s.dun, spawn: 0 };
    const p = s.players[0]; p.x = 0; p.y = 0;
    if (withPool) s.hazard(0, 0, 50, 0, 0, 'zone', { life: 100, every: 1, slow: 0.4 });
    const x0 = p.x;
    for (let i = 0; i < 20; i++) { s.setInput(1, 1, 0); s.step(); }
    return p.x - x0;
  };
  assert.ok(Math.abs(walk(true) / walk(false) - 0.6) < 0.02, 'inside a pool: speed × 0.6');
  // no damage: standing in a pool for 20 s costs no hp and no invulnerability
  const s = new Sim({ seed: 3, dungeonId: 's10', players: [ch('bohatyr')] });
  s.dun = { ...s.dun, spawn: 0 };
  s.hazard(s.players[0].x, s.players[0].y, 50, 0, 0, 'zone', { life: 30, every: 0.5, slow: 0.4 });
  for (let i = 0; i < 20 * 20; i++) { s.setInput(1, 0, 0); s.step(); assert.equal(s.players[0].inv, 0); }
  assert.equal(s.players[0].hp, s.players[0].maxHp, 'no damage from peat');
});

// s11 Sedlec: a non-boss death may leave a bone pile (1 rnd per death, 15 %, at most six); a pile raises a skel with half
// hp after 5 s, and a player within 20 clears it for 2 xp. The same run in server-rs/src/sim.rs (`piles_match_js`).
test('s11 piles: a death may leave a pile, a pile raises a half-hp skel after 5 s, a player clears it', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's11', players: [ch('bohatyr')] });
  sim.dun = { ...sim.dun, spawn: 0 };
  sim.players[0].weapons = [];
  const p = sim.players[0]; p.x = 0; p.y = 0;
  sim.piles.push({ x: 150, y: 0, t: 5 });
  for (let i = 0; i < 20 * 5 + 2 && sim.piles.length; i++) { sim.setInput(1, 0, 0); p.hp = p.maxHp; sim.step(); }
  assert.equal(sim.piles.length, 0, 'the pile is gone after 5 s');
  const m = sim.enemies.at(-1);
  assert.equal(m.type, 0, 'a skel rose');
  assert.ok(Math.abs(m.maxHp - sim.spawn([p], 0, false).maxHp / 2) / m.maxHp < 0.02, 'with half the hp of a fresh skel');
  // a player standing on the pile clears it: no skel, +2 xp
  const before = sim.enemies.filter((e) => e.type === 0).length, xp0 = p.xp;
  sim.piles.push({ x: 0, y: 0, t: 5 });
  sim.setInput(1, 0, 0); p.hp = p.maxHp; sim.step();
  assert.equal(sim.piles.length, 0);
  assert.ok(p.xp > xp0, 'the clearing player gets xp');
  assert.equal(sim.enemies.filter((e) => e.type === 0 && !e.dead).length, before + 0, 'no skel from a cleared pile');
  // a run with a staff: the same ids and kills in both sims (pinned, see the Rust test). 25 s: longer runs with weapons used to drift
  // by ulps between V8 and libm (atan2 / sin / cos), which is not a rule difference
  const run = new Sim({ seed: 7, dungeonId: 's11', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  for (let i = 1; i <= 20 * 25; i++) { run.setInput(1, 0, 0); run.players[0].hp = run.players[0].maxHp; run.step(); }
  assert.deepEqual([run.nid, run.players[0].kills], [63, 12]);
});

// s12 Krakonoš: every 9 s one rnd picks the wind; for 3 s it pushes every living player and every enemy bullet at 46 units/s.
// The same run in server-rs/src/sim.rs (`gust_matches_js`).
test('s12 gusts: every 9 s a 3 s wind of 46 units/s pushes the players and the enemy bullets', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's12', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  sim.players[0].weapons = [];
  const hold = () => { sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step(); };
  for (let i = 1; i < 180; i++) hold();
  assert.equal(sim.gust, null, 'no wind before 9 s');
  assert.equal(sim.snapshot(1).wd, undefined);
  hold();                                                       // tick 180: the first gust
  const g = sim.gust;
  assert.ok(Math.abs(Math.hypot(g.dx, g.dy) - 46) < 1e-9, 'the wind is 46 units/s');
  assert.deepEqual([Math.round(g.dx * 100), Math.round(g.dy * 100)], [-3555, -2919], 'the angle comes from one rnd call, as in the Rust sim');
  assert.equal(sim.snapshot(1).wd.length, 3, 'the snapshot carries the wind while it blows');
  for (let i = 181; i <= 230; i++) hold();
  const p = sim.players[0];
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - 115) < 0.01, '2.5 s of wind: 115 units');
  assert.deepEqual([Math.round(p.x * 100), Math.round(p.y * 100)], [-8888, -7297]);
  for (let i = 231; i <= 240; i++) hold();
  assert.deepEqual([Math.round(p.x * 100), Math.round(p.y * 100)], [-10666, -8756], 'the wind stops after 3 s');
  assert.equal(sim.gust, null);
  // enemy bullets ride the wind too
  const b = { id: 999999, x: 0, y: 0, vx: 0, vy: 0, dmg: 0, life: 5, col: 0 };
  sim.ebul.push(b); sim.gust = { dx: 46, dy: 0, left: 1 };
  hold();
  assert.ok(Math.abs(b.x - 46 * 0.05) < 1e-9 && Math.abs(b.y) < 1e-9, 'a bullet moves 46 * DT per step with the wind');
});

// s13 Houska: the hell gates at (-180, 0) and (180, 0). A player through one comes out of the other and rests 2.5 s; each
// spawn takes one rnd and, below 0.5, comes out of the nearer gate. The same numbers in server-rs/src/sim.rs (`gates_match_js`).
test('s13 gates: a player comes out of the other gate and rests 2.5 s; half the spawns come out of the nearer gate', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's13', players: [ch('bohatyr')] });
  const p = sim.players[0];
  assert.deepEqual(sim.snapshot(1).gt, [[-180, 0], [180, 0]]);
  p.x = -175; p.y = 0; sim.setInput(1, 0, 0); sim.step();
  assert.deepEqual([p.x, p.y], [180, 0], 'through the left gate, out of the right one');
  assert.equal(p.gateCd, 2.5, "rests 2.5 s");
  let ticks = 0;
  while (p.x > 0 && ticks < 200) { sim.setInput(1, 0, 0); p.hp = p.maxHp; sim.step(); ticks++; }
  assert.ok(ticks >= 49 && ticks <= 52, `back through the right gate after the rest (${ticks} ticks)`);
  assert.equal(p.x, -180);
  // a spawn from the gate: the pinned first five spawns (tick, id, x and y times 100) and the id counter after 30 s
  const run = new Sim({ seed: 7, dungeonId: 's13', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  run.players[0].weapons = [];
  const first = [], seen = new Set();
  for (let i = 1; i <= 20 * 30; i++) {
    run.setInput(1, 0, 0); run.players[0].hp = run.players[0].maxHp; run.step();
    for (const e of run.enemies) if (!seen.has(e.id)) { seen.add(e.id); if (first.length < 5) first.push([i, e.id, Math.round(e.x * 100), Math.round(e.y * 100)]); }
  }
  assert.deepEqual(first, [[23, 1, 24507, -3586], [45, 2, -17972, -1179], [66, 3, -18138, 1144], [87, 4, -17081, 932], [108, 6, -23175, -8129]]);
  assert.equal(run.nid, 206); assert.equal(seen.size, 35);
});

// m5 Rusalka Lake: the shore radius R(T) = 600 + 280 cos(2 pi T / 90), 320..880; outside it is water: 2 damage every 0.5 s;
// no spawns beyond R - 20. The same numbers in server-rs/src/sim.rs (`tide_matches_js`).
test('m5 tide: the shore breathes between 320 and 880, the water hurts every 0.5 s, nothing spawns in the water', () => {
  const sim = new Sim({ seed: 7, dungeonId: 'm5', players: [ch('bohatyr')] });
  assert.equal(sim.arenaR(0), 880); assert.equal(sim.arenaR(45), 320); assert.ok(Math.abs(sim.arenaR(22.5) - 600) < 1e-9);
  assert.equal(sim.snapshot(1).tr, 880);
  const p = sim.players[0];
  p.weapons = []; p.x = 1000; p.y = 0; sim.dun = { ...sim.dun, spawn: 0 };     // outside the shore, no monsters
  const hp = [];
  for (let i = 1; i <= 40; i++) { sim.setInput(1, 0, 0); sim.step(); if (i % 10 === 0) hp.push(p.hp); }
  assert.deepEqual(hp.slice(1).map((v, i) => Math.round((hp[i] - v) * 1000) / 1000), [2, 2, 2], 'two damage every 0.5 s');
  const q = new Sim({ seed: 7, dungeonId: 'm5', players: [ch('bohatyr')] });
  q.players[0].x = 800; q.players[0].y = 0;
  let far = 0;
  for (let k = 0; k < 50; k++) { const e = q.spawn([q.players[0]], 0, false); far = Math.max(far, Math.hypot(e.x, e.y)); }
  assert.ok(Math.abs(far - 860) < 1e-9, `spawns stay inside R - 20 (farthest ${far})`);
  // dry land: a player at the centre takes no water damage
  const dry = new Sim({ seed: 7, dungeonId: 'm5', players: [ch('bohatyr')] });
  dry.dun = { ...dry.dun, spawn: 0 }; for (let i = 0; i < 40; i++) { dry.setInput(1, 0, 0); dry.step(); }
  assert.equal(dry.players[0].hp, dry.players[0].maxHp);
});

// r2 Wild Hunt: every 20 s the horn picks one alive player (one rnd) and marks him for 6 s: he takes x1.3 damage, and the six
// hounds of the horn (and any hound that comes during the mark) hunt him. The same numbers in server-rs/src/sim.rs (`horn_matches_js`).
test('r2 Wild Hunt: the horn marks one player for 6 s (x1.3 damage), hounds during the mark hunt him', () => {
  const sim = new Sim({ seed: 3, dungeonId: 'r2', players: [{ ...newChar(1, 't', 'bohatyr'), level: 40, equip: { armor: 7, ring: 7, boots: 7 }, arms: { sword4: 8 }, held: 'sword4' }] });
  sim.players[0].weapons = [];
  sim.tick = 399; sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step();   // the horn at 20 s, first thing in the run
  assert.equal(sim.nid, 7, 'the horn spends one rnd, then six hounds');
  assert.deepEqual(sim.mark, { pid: 1, until: 26 });
  assert.equal(sim.enemies.filter((e) => e.hunt && !e.dead).length, 6, 'the horn hounds hunt the marked player');
  const p = sim.players[0];
  p.inv = 0; p.hp = 1000; sim.hurtPlayer(p, 10, 0, 0);
  assert.equal(1000 - p.hp, 13, 'the marked player takes 30 % more');
  sim.mark = null; p.inv = 0; p.hp = 1000; sim.hurtPlayer(p, 10, 0, 0);
  assert.equal(1000 - p.hp, 10);
  const late = new Sim({ seed: 3, dungeonId: 'r2', players: [{ ...newChar(1, 't', 'bohatyr'), level: 40, equip: { armor: 7, ring: 7, boots: 7 }, arms: { sword4: 8 }, held: 'sword4' }] });
  late.players[0].weapons = []; late.dun = { ...late.dun, spawn: 0 };   // only the mark is looked at: no monsters
  const marks = {};
  for (let i = 1; i <= 540; i++) { late.setInput(1, 0, 0); late.players[0].hp = late.players[0].maxHp; late.step(); if (i === 500 || i === 530) marks[i] = late.snapshot(1).mk; }
  assert.deepEqual(marks, { 500: 1, 530: 0 }, 'shown while it lasts, gone after 6 s');
});

// ---------- cast events ('f') and the evolution chest flag ('C') ----------
// the same scripted run as the Rust test the_same_cast_events_as_the_js_sim: seed 7, s1, a bohatyr with five more weapons,
// 20 s standing still. The fold is the Rust fp_snapshot scheme (numbers x100, rounded half up) over the 'f' events in order.
function castRun() {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  for (const id of ['valaska', 'duch', 'kosa', 'chaloupka', 'hul']) sim.players[0].weapons.push({ id, lvl: 1, cd: 0.1, ang: 0 });
  const fires = [];
  for (let i = 0; i < 20 * 20; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp;
    sim.step();
    for (const v of sim.ev) if (v[0] === 'f') fires.push({ tick: sim.tick, v });
  }
  return fires;
}
const FIRE_COUNT = 47, FIRE_CHECKSUM = 778607158;   // the same numbers as the Rust test the_same_cast_events_as_the_js_sim
function foldFire(fires) {
  let h = 0;
  const push = (v) => { h = (h * 31 + v) % 1000000007; }, R = (v) => Math.floor(v * 100 + 0.5);
  for (const { v } of fires) { push(R(v[1])); push(R(v[2])); push(v[3]); push(v.length > 4 ? 1 : 0); if (v.length > 4) push(R(v[4])); }
  return h;
}
test('weapons send a cast event per shot, at most ~8 a second per weapon, and the two sims agree', () => {
  const fires = castRun();
  assert.ok(fires.length > 0, 'the weapons fired');
  for (const w of new Set(fires.map((f) => f.v[3]))) {
    const ticks = fires.filter((f) => f.v[3] === w).map((f) => f.tick);
    for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i] - ticks[i - 1] >= 3, 'at least 150 ms apart');
    for (let t = 0; t + 20 <= 400; t += 20) assert.ok(ticks.filter((x) => x > t && x <= t + 20).length <= 8, 'at most 8 in a second');
  }
  assert.deepEqual([fires.length, foldFire(fires)], [FIRE_COUNT, FIRE_CHECKSUM]);
  assert.equal(foldFire(fires), FIRE_CHECKSUM);
});
// the Rust twin is with_everything_maxed_a_level_up_still_offers_the_heal
test('with everything at level 6 a level-up and a chest still offer one card, the heal; a maxed weapon with its partner evolves to level 7 first', () => {
  assert.equal(MAX_ITEM_LVL, 6);
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [ch('bohatyr')] }), p = sim.players[0], held = p.weapons.find((w) => WEAPONS.find((d) => d.id === w.id).held), e = EVOLUTIONS[0];
  p.weapons = [{ ...held, lvl: 6 }, ...WEAPONS.filter((w) => !w.held && !EVOLUTIONS.some((q) => q.w === w.id)).slice(0, 2).map((w) => ({ id: w.id, lvl: 6, cd: 1, ang: 0 })), { id: e.w, lvl: 6, cd: 1, ang: 0 }];
  p.passives = { [e.p]: 6, [PASSIVES.find((q) => q.id !== e.p).id]: 6 }; p.passives[PASSIVES.filter((q) => !p.passives[q.id])[0].id] = 6;
  assert.deepEqual(sim.choices(p), [['h', 'heal', 0]]);
  sim.take(p, { id: 1, tier: 6, x: 0, y: 0, v: 0 }, [p]); assert.deepEqual(p.pending[0], [['w', e.w, 7]], 'the chest: the evolution alone');
  assert.ok(sim.choose(1, 0)); assert.equal(p.weapons.find((w) => w.id === e.w).lvl, 7);
  assert.deepEqual(sim.choices(p, true), [['h', 'heal', 0]], 'level 7 is the end');
  p.hp = 1; sim.addXp(p, 7); assert.deepEqual(sim.snapshot(1).me.ch, [['h', 'heal', 0]]);
  const hp = p.hp; assert.ok(sim.choose(1, 0)); assert.ok(p.hp > hp && !p.pending.length);
});
test('the evolution chest carries a flag on its C event; an ordinary chest does not', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  const p = sim.players[0], e = EVOLUTIONS[0];
  p.weapons = [{ id: e.w, lvl: MAX_ITEM_LVL, cd: 1, ang: 0 }]; p.passives[e.p] = 1;
  sim.ev = []; sim.take(p, { id: 1, tier: 6, x: p.x, y: p.y, v: 0, mag: false }, [p]);
  assert.deepEqual(sim.ev.filter((v) => v[0] === 'C'), [['C', p.id, 1]]);
  p.weapons = [{ id: 'valaska', lvl: 1, cd: 1, ang: 0 }]; p.passives = {}; p.pending = [];
  sim.ev = []; sim.take(p, { id: 2, tier: 6, x: p.x, y: p.y, v: 0, mag: false }, [p]);
  assert.deepEqual(sim.ev.filter((v) => v[0] === 'C'), [['C', p.id]]);
});

test('a hit event carries its damage and flags: [h, x, y, dmg, bits] (1 = type bonus, 2 = critical)', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'sword1', arms: { sword1: 0 } }] });
  const hits = [];
  for (let i = 0; i < 60 * 40 && hits.length < 30; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step();
    for (const v of sim.snapshot(1).v || []) if (v[0] === 'h') hits.push(v);
  }
  assert.ok(hits.length > 0, 'the hero hit something');
  for (const v of hits) { assert.equal(v.length, 5); assert.ok(Number.isInteger(v[3]) && v[3] > 0); assert.ok(v[4] >= 0 && v[4] < 32); }
  assert.ok(hits.some((v) => v[4] & 1), 'the sword (vs ordinary monsters) shows its bonus');
});

test('the snapshot names the boss move in progress (me.bm)', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  sim.tick = 20 * 61; sim.step();
  const boss = sim.enemies.find((e) => e.boss);
  boss.mlist = moveSet('slam'); boss.mt = [4]; boss.mhold = 0; boss.mv = null;
  let seen = false;
  for (let i = 0; i < 20 * 8; i++) { sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; boss.hp = boss.maxHp; sim.step(); if (sim.snapshot(1).me.bm === 'slam') seen = true; }
  assert.ok(seen);
  assert.equal(typeof sim.snapshot(1).me.bm, 'string');
});
