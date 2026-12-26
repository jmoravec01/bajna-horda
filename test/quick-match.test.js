// Quick match (Co-op tab): the room picker and the wiring of the button, the create-and-list step and the strings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { quickPick } = await import('../public/js/invite.js');

const room = (code, players, max = 6) => ({ code, host: 'x', dun: 'r1', players, max });

test('no rooms gives an empty code', () => {
  assert.equal(quickPick([]), '');
  assert.equal(quickPick(undefined), '');
  assert.equal(quickPick(null), '');
});

test('full rooms are skipped; all full gives an empty code', () => {
  assert.equal(quickPick([room('AAA', 6), room('BBB', 6)]), '');
  assert.equal(quickPick([room('AAA', 6), room('BBB', 2)]), 'BBB');
});

test('the fullest non-full room is picked; ties go by code', () => {
  assert.equal(quickPick([room('CCC', 1), room('BBB', 3), room('AAA', 2)]), 'BBB');
  assert.equal(quickPick([room('ZZZ', 2), room('AAA', 2)]), 'AAA');
});

test('rows with a bad code or count are skipped', () => {
  assert.equal(quickPick([{ code: '<x>', players: 1, max: 6 }, room('KKK', 1)]), 'KKK');
  assert.equal(quickPick([{ code: 'QQQ', players: 'n/a', max: 6 }]), '');
  assert.equal(quickPick([null, room('MMM', 0)]), 'MMM');
});

test('the picked code is upper-case and valid', () => {
  assert.equal(quickPick([room('abc1', 1)]), 'ABC1');
});

test('the button, its handler and the list-and-set-public step are wired', () => {
  const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /data-act="quick"/);
  assert.match(main, /closest\('\[data-act=quick\]'\)\) return quickMatch\(\)/);
  assert.match(main, /S\.quick && m\.hostId === m\.you[^\n]*t: 'public', v: true/);
  assert.match(main, /data-act=mine\]'\)\) \{[^\n]*S\.quick = false/);
});

test('all six languages have the quick match strings', () => {
  const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
  const hits = i18n.match(/quick: '[^']+', quick_d: '[^']+'/g) || [];
  assert.equal(hits.length, 6);
});
