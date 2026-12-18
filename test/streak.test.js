import test from 'node:test';
import assert from 'node:assert/strict';

import { newProfile } from '../shared/meta.js';
import { streakReward, STREAK_CAP, freshStreak, cleanStreak, streakNow, streakPreview, streakClaim } from '../shared/streak.js';
globalThis.document ??= { documentElement: {} };   // i18n.setLang writes <html lang>; there is no DOM in node
const { t, setLang } = await import('../public/js/i18n.js');

const DAY = 20432;

test('the reward grows by 5 coins a day from 10 and stops at day 7', () => {
  assert.equal(STREAK_CAP, 7);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 30].map(streakReward), [10, 15, 20, 25, 30, 35, 40, 40, 40]);
  assert.equal(streakReward(0), 10, 'below one day counts as day one');
});

test('a new profile has no streak yet and a saved value is cleaned', () => {
  assert.deepEqual(newProfile().streak, { last: -1, n: 0 });
  assert.deepEqual(freshStreak(), { last: -1, n: 0 });
  assert.deepEqual(cleanStreak(undefined), { last: -1, n: 0 });
  assert.deepEqual(cleanStreak({ last: -4, n: 3 }), { last: -1, n: 0 }, 'no claim day, no streak');
  assert.deepEqual(cleanStreak({ last: 7, n: 0 }), { last: 7, n: 0 });
  assert.deepEqual(cleanStreak({ last: 7.5, n: 2 }), { last: -1, n: 0 }, 'whole days only');
  assert.deepEqual(cleanStreak({ last: DAY, n: 'x' }), { last: DAY, n: 0 });
});

test('the first claim pays 10 coins and starts the streak at 1', () => {
  const p = newProfile();
  assert.equal(streakClaim(p, DAY), null);
  assert.deepEqual(p.streak, { last: DAY, n: 1 });
  assert.equal(p.coins, 10);
});

test('a second claim on the same UTC day is refused and pays nothing', () => {
  const p = newProfile();
  streakClaim(p, DAY);
  assert.equal(streakClaim(p, DAY), 'claimed');
  assert.equal(p.coins, 10);
  assert.equal(streakPreview(p.streak, DAY), null);
});

test('consecutive days grow the streak and the reward, then the reward is capped', () => {
  const p = newProfile();
  for (let i = 0; i < 9; i++) assert.equal(streakClaim(p, DAY + i), null);
  assert.equal(p.streak.n, 9);
  assert.equal(p.coins, 10 + 15 + 20 + 25 + 30 + 35 + 40 + 40 + 40);
});

test('a missed day shows 0 and the next claim starts the streak again', () => {
  const p = newProfile();
  streakClaim(p, DAY); streakClaim(p, DAY + 1);
  assert.equal(streakNow(p.streak, DAY + 1), 2);
  assert.equal(streakNow(p.streak, DAY + 2), 2, 'yesterday was claimed: still on');
  assert.equal(streakNow(p.streak, DAY + 3), 0, 'day DAY+2 was missed');
  assert.deepEqual(streakPreview(p.streak, DAY + 3), { n: 1, coins: 10 });
  streakClaim(p, DAY + 3);
  assert.deepEqual(p.streak, { last: DAY + 3, n: 1 });
  assert.equal(p.coins, 10 + 15 + 10);
});

test('the streak and the preview are the same whether or not the chest was opened yet today', () => {
  const s = { last: DAY - 1, n: 4 };
  assert.deepEqual(streakPreview(s, DAY), { n: 5, coins: 30 });
  assert.equal(streakNow(s, DAY), 4);
  assert.equal(streakNow({ last: -1, n: 0 }, DAY), 0);
});

test('the chest texts exist in both languages (cs default, en)', () => {
  const keys = ['ds_title', 'ds_series', 'ds_none', 'ds_lost', 'ds_claim', 'ds_wait', 'ds_got'];
  setLang('cs');
  for (const k of keys) assert.notEqual(t(k), k, `cs ${k}`);
  setLang('en');
  for (const k of keys) assert.notEqual(t(k), k, `en ${k}`);
  assert.ok(t('ds_got').includes('{c}') && t('ds_series').includes('{n}'));
  assert.equal(t('ds_title'), 'Daily chest');
  setLang('cs');
  assert.equal(t('ds_title'), 'Denní truhla', 'cs is the default language');
  assert.equal(t('ds_claim'), 'Otevřít truhlu');
});
