import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar, newProfile } from '../shared/meta.js';
import { recordKills, checkAchievements, achStats, monTypes, monCoinMul } from '../shared/achievements.js';
import { applyRun } from '../shared/meta.js';
import { ACHIEVEMENTS, BESTIARY, BOSS_LORE, DUNGEONS, ARCH, MAX_ITEM_LVL } from '../shared/data.js';

// the same numbers as the achievement tests in server-rs/src/meta.rs (parity)
const BOSS_KEYS = [...DUNGEONS.single, ...DUNGEONS.multi].map((d) => 'b:' + d.id);

test('achievements: ids are unique and every need key is one the stats provide', () => {
  assert.equal(ACHIEVEMENTS.length, 30);   // v3 added 10 (meta-weekly); relics added 5 (per-dungeon-boards)
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, 30);
  const keys = Object.keys(achStats(newProfile()));
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.cs && a.en && a.cs_d && a.en_d, a.id + ' has cs/en titles and descriptions');
    assert.ok(a.coins > 0, a.id + ' pays coins');
    for (const k of Object.keys(a.need)) assert.ok(keys.includes(k), a.id + ' needs ' + k);
  }
});

test('achievements: granted once when the account meets them, and the coins are credited', () => {
  const p = newProfile();
  recordKills(p, { slime: 1 });
  assert.deepEqual(checkAchievements(p), ['first_kill']);
  assert.equal(p.coins, 50);
  assert.deepEqual(checkAchievements(p), [], 'not granted twice');
  assert.equal(p.coins, 50, 'no second payment');
});

test('achievements: the kill thresholds are exact (99 is not 100)', () => {
  const p = newProfile();
  recordKills(p, { slime: 99 });
  assert.deepEqual(checkAchievements(p), ['first_kill']);
  recordKills(p, { bat: 1 });
  assert.deepEqual(checkAchievements(p), ['kills_100']);
  assert.equal(p.coins, 50 + 100);
  recordKills(p, { ogre: 900 });
  assert.deepEqual(checkAchievements(p), ['kills_1000', 'mon_first'], 'an ogre with 900 kills is a completed type too');
});

test('achievements: one boss is "first boss", every boss is "boss hunter"', () => {
  const p = newProfile();
  recordKills(p, { 'b:s1': 1 });
  assert.deepEqual(checkAchievements(p), ['first_kill', 'boss_first']);
  recordKills(p, Object.fromEntries(BOSS_KEYS.slice(1, -1).map((k) => [k, 2])));
  assert.deepEqual(checkAchievements(p), ['boss_5', 'boss_15'], 'all but one boss is not every boss (the v3 boss counts do fire)');
  recordKills(p, { [BOSS_KEYS.at(-1)]: 1 });
  assert.deepEqual(checkAchievements(p), ['boss_all']);
});

test('achievements: clear, level, evolve, talent and companion each unlock on their own condition', () => {
  const p = newProfile();
  p.chars.push(newChar(1, 'Kuba', 'perun'));
  assert.deepEqual(checkAchievements(p, 0), [], 'a fresh account has none');
  p.best.s1 = 300;
  assert.deepEqual(checkAchievements(p), ['clear']);
  p.chars[0].level = 10;
  assert.deepEqual(checkAchievements(p), ['level_10']);
  p.chars[0].level = 30;
  assert.deepEqual(checkAchievements(p), ['level_30']);
  assert.deepEqual(checkAchievements(p, MAX_ITEM_LVL + 1), ['evolve'], 'an evolved weapon in the run that just ended');
  p.talents = { p1: 1 };
  assert.deepEqual(checkAchievements(p), ['talent']);
  p.companion = 'domovoj';
  assert.deepEqual(checkAchievements(p), ['companion']);
  assert.equal(p.ach.length, 6);
});

test('bestiary: every monster and every dungeon boss has its name and lore in both languages', () => {
  for (const id of Object.keys(ARCH)) assert.ok(BESTIARY[id], id);
  for (const [id, b] of Object.entries(BESTIARY)) assert.ok(b.cs && b.en && b.lore.cs && b.lore.en, id);
  for (const d of [...DUNGEONS.single, ...DUNGEONS.multi]) {
    assert.ok(BOSS_LORE[d.id]?.cs && BOSS_LORE[d.id]?.en, d.id + ' boss lore');
    assert.equal(d.boss.names.length, 3, d.id + ' three boss names');
  }
});

test('bestiary: a kill is counted under its archetype, a boss under its dungeon, and an evolved weapon is reported', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 5 }] });
  const p = sim.players[0];
  sim.kill(sim.spawn(sim.players, 0, false), p);     // the first roster entry of Louka: a slime
  sim.kill(sim.spawn(sim.players, 5, true), p);      // the elite: an ogre
  sim.kill(sim.spawn(sim.players, 6, true), p);      // the first boss of Louka
  assert.deepEqual(p.kinds, { slime: 1, ogre: 1, 'b:s1': 1 });
  assert.equal(p.kills, 3);
  p.weapons[0].lvl = MAX_ITEM_LVL + 1;
  sim.finish(false);
  const op = sim.over.players[0];
  assert.deepEqual(op.kinds, { slime: 1, ogre: 1, 'b:s1': 1 });
  assert.equal(op.evo, 1);
  assert.equal(op.kills, 3);
});

test('bestiary: the counters add up across runs and a guest keeps them in the profile', () => {
  const p = newProfile();
  recordKills(p, { slime: 2, 'b:s1': 1 });
  recordKills(p, { slime: 3 });
  assert.deepEqual(p.kills, { slime: 5, 'b:s1': 1 });
  assert.equal(achStats(p).kills, 6);
  assert.equal(achStats(p).bosses, 1);
  assert.equal(achStats(p).boss_all, 0);
  assert.deepEqual(p.ach, [], 'counting alone grants nothing');
});

test('bestiary reward: each monster type with 100 kills adds 1 % coins, capped at 10 types', () => {
  const p = newProfile();
  assert.equal(monCoinMul(p), 1, 'no completed type, no bonus');
  recordKills(p, { slime: 99 });
  assert.equal(monTypes(p.kills), 0, '99 is not completed');
  recordKills(p, { slime: 1 });
  assert.ok(Math.abs(monCoinMul(p) - 1.01) < 1e-9);
  for (const k of Object.keys(ARCH).slice(1, 12)) recordKills(p, { [k]: 100 });
  assert.equal(monTypes(p.kills), 12);
  assert.ok(Math.abs(monCoinMul(p) - 1.1) < 1e-9, 'capped at +10 %');
});

test('bestiary reward: applyRun pays the bonus coins, and a save without kills pays as before', () => {
  const r = { dungeonId: 's1', timeSec: 300, kills: 50, coinsPicked: 200, cleared: true };
  const plain = newProfile(); plain.chars.push(newChar(1, 'Kuba', 'perun'));
  const base = applyRun(plain, 1, r).coins;
  const old = newProfile(); old.chars.push(newChar(1, 'Kuba', 'perun')); delete old.kills;
  assert.equal(applyRun(old, 1, r).coins, base, 'old save without kills');
  const rich = newProfile(); rich.chars.push(newChar(1, 'Kuba', 'perun'));
  recordKills(rich, { slime: 100, bat: 100, skel: 100 });
  const rew = applyRun(rich, 1, r);
  assert.equal(rew.coins, Math.floor(base * 1.03), 'three types: +3 %');
  assert.equal(rich.coins, rew.coins, 'the account gets the reward it reports');
});

test('bestiary: the biome achievement needs every monster of one single dungeon at 100 kills', () => {
  const roster = DUNGEONS.single.find((d) => d.id === 's1').roster.map((r) => r[0]);
  const p = newProfile();
  recordKills(p, Object.fromEntries(roster.slice(0, -1).map((k) => [k, 100])));
  assert.equal(achStats(p).biome, 0, 'one monster short');
  recordKills(p, { [roster.at(-1)]: 100 });
  assert.equal(achStats(p).biome, 1);
  assert.ok(checkAchievements(p).includes('biome_all'));
});
