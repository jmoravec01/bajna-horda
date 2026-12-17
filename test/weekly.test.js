import test from 'node:test';
import assert from 'node:assert/strict';

import { WEEKLY, ACHIEVEMENTS, CLASS } from '../shared/data.js';
import { newProfile } from '../shared/meta.js';
import { achStats, checkAchievements } from '../shared/achievements.js';
import { weekGoals, cleanWeekly, weeklyFix, weeklyRun, weeklyClaim, recordRun, weekEndMs, freshWeekly } from '../shared/weekly.js';

// day numbers (UTC days since 1970-01-01); weekNumber(day) = floor((day + 3) / 7)
const goalOf = (id) => WEEKLY.find((g) => g.id === id);
const DAY_A = 20432, DAY_B = DAY_A + 7;
const weekA = Math.floor((DAY_A + 3) / 7), weekB = Math.floor((DAY_B + 3) / 7);

test('the weekly pool has 12 unique goals with a known kind, a target and a coin reward', () => {
  assert.equal(WEEKLY.length, 12);
  assert.equal(new Set(WEEKLY.map((g) => g.id)).size, 12);
  const kinds = new Set(['kills', 'clears', 'clear', 'fast', 'level', 'coins', 'bosses', 'coop', 'coopclear', 'runs', 'types']);
  for (const g of WEEKLY) {
    assert.ok(kinds.has(g.kind), g.id);
    assert.ok(g.target > 0 && g.coins > 0 && g.coins <= 150, g.id);
    assert.ok(g.cs && g.en, g.id);
  }
  assert.ok(WEEKLY.find((g) => g.kind === 'clear').dun, 'a dungeon goal names its dungeon');
});

test('weekGoals picks 3 distinct goals, the same for the same week, and not the same every week', () => {
  const a = weekGoals(weekA).map((g) => g.id);
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);
  assert.deepEqual(weekGoals(weekA).map((g) => g.id), a);
  const seen = new Set();
  for (let w = 2900; w < 2940; w++) for (const g of weekGoals(w)) seen.add(g.id);
  assert.equal(seen.size, 12, 'every pool entry shows up within 40 weeks');
});

test('weekGoals is pinned (the Rust server picks the same goals: meta.rs week_goals test)', () => {
  assert.deepEqual(weekGoals(2917).map((g) => g.id), ['coins1500', 'clear_s3', 'level10']);
  assert.deepEqual(weekGoals(2857).map((g) => g.id), ['fast8', 'coins1500', 'level20']);
});

test('weeks end on Monday 00:00 UTC (the week after week w starts on day 7w+4)', () => {
  const w = weekA;
  assert.equal(weekEndMs(w) % 86400000, 0);
  assert.equal(new Date(weekEndMs(w)).getUTCDay(), 1, 'a Monday');
  assert.equal(Math.floor((weekEndMs(w) / 86400000 + 3) / 7), w + 1);
});

test('a saved weekly value keeps only known goals, clamps progress and claims only finished goals', () => {
  const g = weekGoals(weekA);
  const raw = { w: weekA, prog: { [g[0].id]: 9999, [g[1].id]: 1.7, bogus: 5, [g[2].id]: -3 }, got: [g[0].id, g[1].id, 'bogus', g[0].id] };
  const c = cleanWeekly(raw);
  assert.equal(c.prog[g[0].id], g[0].target, 'clamped to the target');
  assert.equal(c.prog[g[1].id], 1, 'whole progress');
  assert.equal(c.prog.bogus, undefined);
  assert.equal(c.prog[g[2].id], undefined, 'no negative progress');
  assert.deepEqual(c.got, [g[0].id, g[1].id].filter((id) => c.prog[id] >= goalOf(id).target), 'unfinished and unknown claims are dropped, duplicates removed');
  assert.deepEqual(cleanWeekly({}), { w: -1, prog: {}, got: [] }, 'a guest profile with no weekly value starts fresh');
  assert.deepEqual(cleanWeekly('x'), { w: -1, prog: {}, got: [] });
});

test('a new week replaces the stored week and lapses the unclaimed goals of the old one', () => {
  const p = newProfile();
  weeklyFix(p, DAY_A);
  const g = weekGoals(weekA)[0];
  p.weekly.prog[g.id] = 3;
  weeklyFix(p, DAY_A + 1);
  assert.equal(p.weekly.prog[g.id], 3, 'same week: kept');
  weeklyFix(p, DAY_B);
  assert.deepEqual(p.weekly, freshWeekly(weekB), 'next week: fresh');
});

test('a finished run moves each goal of the week by its own rule, capped at the target', () => {
  const p = newProfile();
  const maxed = { cleared: true, dun: 's3', timeSec: 100, kills: 1000, coins: 5000, level: 30, kinds: { 'b:s3': 1, 'b:s1': 2, slime: 4, bat: 1, ogre: 1, mole: 1, zmok: 1, imp: 1 }, coop: true, evo: 0, endless: 0 };
  weeklyRun(p, maxed, DAY_A);
  const want = { kills150: 150, clears3: 1, clear_s3: 1, fast8: 1, level10: 10, level20: 20, coins1500: 1500, bosses3: 3, coop2: 1, coopclear: 1, runs5: 1, types6: 6 };
  for (const g of weekGoals(weekA)) assert.equal(p.weekly.prog[g.id], Math.min(g.target, want[g.id]), g.id);
  weeklyRun(p, maxed, DAY_A);
  for (const g of weekGoals(weekA)) assert.ok(p.weekly.prog[g.id] <= g.target, g.id + ' never above target');
});

test('goal rules: a lost run, a slow clear or another dungeon counts for nothing', () => {
  const p = newProfile();
  const g = weekGoals(weekA);
  const pick = (kind) => g.find((x) => x.kind === kind);
  weeklyRun(p, { cleared: false, dun: 's3', timeSec: 60, kills: 0, coins: 0, level: 1, kinds: {}, coop: false, evo: 0, endless: 0 }, DAY_A);
  for (const x of g) if (x.kind !== 'runs') assert.ok(!p.weekly.prog[x.id], x.id + ' got nothing from a failed run');   // a finished run counts for 'runs' even when lost
  const fast = pick('fast');
  if (fast) { weeklyRun(p, { cleared: true, dun: 's1', timeSec: fast.sec + 1, kills: 0, coins: 0, level: 1, kinds: {}, coop: false, evo: 0, endless: 0 }, DAY_A); assert.ok(!p.weekly.prog[fast.id]); }
  const clr = pick('clear');
  if (clr) { weeklyRun(p, { cleared: true, dun: 's1', timeSec: 1, kills: 0, coins: 0, level: 1, kinds: {}, coop: false, evo: 0, endless: 0 }, DAY_A); assert.ok(!p.weekly.prog[clr.id], 'the other dungeon does not count'); }
});

test('claims: locked until the target is reached, paid once, only this week goals', () => {
  const p = newProfile();
  const g = weekGoals(weekA)[0];
  assert.equal(weeklyClaim(p, g.id, DAY_A), 'locked');
  p.weekly.prog[g.id] = g.target;   // what a finished run would have written
  assert.equal(weeklyClaim(p, g.id, DAY_A), null);
  assert.equal(p.coins, g.coins, 'the reward is paid');
  assert.equal(weeklyClaim(p, g.id, DAY_A), 'claimed');
  assert.equal(p.coins, g.coins, 'not paid twice');
  const other = WEEKLY.find((x) => !weekGoals(weekA).includes(x));
  assert.equal(weeklyClaim(p, other.id, DAY_A), 'bad');
  assert.equal(weeklyClaim(p, 'nope', DAY_A), 'bad');
});

test('run counters: runs, co-op runs, evolved weapons and the best endless seconds', () => {
  const p = newProfile();
  recordRun(p, { coop: false, evo: 0, endless: 0 });
  recordRun(p, { coop: true, evo: 2, endless: 95.7 });
  recordRun(p, { coop: true, evo: 1, endless: 30 });
  assert.deepEqual(p.stats, { runs: 3, coop: 2, evos: 3, endless: 95, relics: [], relic3: 0, relic3clear: 0 });
  assert.equal(achStats(p).runs, 3);
  assert.equal(achStats(p).evos, 3);
  assert.equal(achStats(p).endless, 95);
});

test('achievements v3: 10 new entries, unique ids, each need reads a counter achStats gives', () => {
  const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
  assert.equal(ids.size, ACHIEVEMENTS.length);
  assert.equal(ACHIEVEMENTS.length, 30);   // + 5 relic achievements
  const st = achStats(newProfile());
  for (const a of ACHIEVEMENTS) for (const k of Object.keys(a.need)) assert.ok(k in st, `${a.id} needs ${k}`);
});

test('achievements v3 grant from the counters and pay their coins', () => {
  const p = newProfile();
  p.stats = { runs: 50, coop: 10, evos: 5, endless: 180 };
  p.coins = 0;
  const got = checkAchievements(p, 0);
  for (const id of ['runs_50', 'coop_1', 'coop_10', 'evo_5', 'endless_1', 'endless_3']) assert.ok(got.includes(id), id);
  assert.ok(!got.includes('classes_all'), 'classes are not all open at 0 coins');
  // every class is open once the coin price is paid: the classes counter counts the open ones
  p.coins = 1e6;
  assert.equal(achStats(p).classes, Object.keys(CLASS).length);
  assert.ok(checkAchievements(p, 0).includes('classes_all'));
});

test('the translated strings of the weekly panel exist in both languages (i18n.js)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
  const cs = src.slice(src.indexOf('  cs: {'), src.indexOf('  en: {')), en = src.slice(src.indexOf('  en: {'));
  for (const k of ['wk_title', 'wk_claim', 'wk_claimed', 'wk_reset', 'err_claimed', 'err_locked', 'err_bad']) {
    assert.ok(cs.includes(k + ':'), 'cs ' + k);
    assert.ok(en.includes(k + ':'), 'en ' + k);
  }
});
