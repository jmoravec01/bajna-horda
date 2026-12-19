// Kill-streak banner (public/js/killstreak.js, wired in game.js 'd' event): logic, wiring and i18n keys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { STREAK_GAP_MS, STREAK_MILESTONES, newStreak, streakKill, streakLine } = await import('../public/js/killstreak.js');

test('a fresh chain starts at zero and the first kill is not a milestone', () => {
  const s = newStreak();
  assert.equal(s.n, 0);
  assert.equal(streakKill(s, 1000), 0);
  assert.equal(s.n, 1);
});

test('kills inside the gap build the chain; the milestones fire once each', () => {
  const s = newStreak();
  const hits = [];
  for (let i = 0; i < 50; i++) { const m = streakKill(s, 1000 + i * 500); if (m) hits.push(m); }
  assert.deepEqual(hits, [5, 10, 20, 35, 50]);
  assert.deepEqual(hits, STREAK_MILESTONES);
});

test('a gap longer than STREAK_GAP_MS resets the chain; exactly the gap still counts', () => {
  const s = newStreak();
  for (let i = 0; i < 4; i++) streakKill(s, 1000 + i * 100);
  assert.equal(s.n, 4);
  assert.equal(streakKill(s, 1300 + STREAK_GAP_MS), 5);   // exactly the gap: still the same chain, and 5 is a milestone
  assert.equal(s.n, 5);
  assert.equal(streakKill(s, 1300 + STREAK_GAP_MS + STREAK_GAP_MS + 1), 0);   // over the gap: restart
  assert.equal(s.n, 1);
});

test('a reset chain can reach the milestone again', () => {
  const s = newStreak();
  let t = 0;
  for (let i = 0; i < 5; i++) streakKill(s, t += 100);
  t += STREAK_GAP_MS + 1;
  const hits = [];
  for (let i = 0; i < 5; i++) { const m = streakKill(s, t += 100); if (m) hits.push(m); }
  assert.deepEqual(hits, [5]);
});

test('streakLine fills the count into every language line (no plural forms)', () => {
  assert.equal(streakLine(10), 'Série 10!');
  assert.doesNotMatch(streakLine(5), /\{n\}/);
});

test('wiring: game.js keeps a chain per run and checks it on the kill event', () => {
  const src = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
  assert.match(src, /import \{ newStreak, streakKill, streakLine \} from '\.\/killstreak\.js'/);
  assert.match(src, /this\.streak = newStreak\(\)/);
  const at = src.indexOf("case 'd': {");
  const hook = src.indexOf('streakKill(this.streak, performance.now())');
  assert.ok(at > 0 && hook > at && hook < src.indexOf("case 'B'"), 'check sits in the kill event case');
  assert.match(src, /banner\(\[\[line, 1\]\], 900, 'streak'\)/);
});

test('i18n: streak_n exists in all six languages', () => {
  const src = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
  const keys = [...src.matchAll(/^\s{4}streak_n: '/gm)];
  assert.equal(keys.length, 6);
});
