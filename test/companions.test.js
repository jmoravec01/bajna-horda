import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar, newProfile, charStats, companionError, applyRun } from '../shared/meta.js';
import { COMPANIONS, COMPANION } from '../shared/data.js';
import { installCanvasStub } from '../tools/canvas-stub.mjs';

installCanvasStub();
const { companionSprite } = await import('../public/js/sprites.js');

// the same numbers as the companion tests in server-rs/src/meta.rs and sim.rs (parity)
const prof = (best = {}) => ({ ...newProfile(), best, chars: [newChar(1, 'Kuba', 'perun')] });

test('companions: three pets, each unlocked by clearing one existing single dungeon', () => {
  assert.deepEqual(COMPANIONS.map((c) => c.id), ['domovoj', 'cerna_kocka', 'bludicka']);
  assert.deepEqual(COMPANIONS.map((c) => c.dun), ['s1', 's3', 's5']);
  assert.equal(new Set(COMPANIONS.map((c) => c.dun)).size, 3);
  for (const c of COMPANIONS) assert.ok(c.cs && c.en && c.cs_d && c.en_d, c.id);
});

test('companions: locked until the dungeon is cleared, bad ids refused, the pick can be cleared', () => {
  const p = prof();
  assert.equal(companionError(p, 'domovoj'), 'locked');
  assert.equal(companionError(p, 'nope'), 'bad');
  assert.equal(companionError(p, '__proto__'), 'bad');
  assert.equal(companionError(p, 'constructor'), 'bad');
  assert.equal(p.companion, '');
  p.best.s1 = 300;
  assert.equal(companionError(p, 'domovoj'), null); assert.equal(p.companion, 'domovoj');
  assert.equal(companionError(p, 'cerna_kocka'), 'locked');       // s3 not cleared yet
  assert.equal(companionError(p, ''), null); assert.equal(p.companion, '');
});

test('companions: a real clear of the dungeon (applyRun) is what unlocks it', () => {
  const p = prof();
  applyRun(p, 1, { dungeonId: 's3', cleared: false, timeSec: 0, kills: 0, coinsPicked: 0 });
  assert.equal(p.best.s3, undefined);                              // a lost run does not count
  assert.equal(companionError(p, 'cerna_kocka'), 'locked');
  applyRun(p, 1, { dungeonId: 's3', cleared: true, timeSec: 412.7, kills: 50, coinsPicked: 100 });
  assert.equal(p.best.s3, 412);
  assert.equal(companionError(p, 'cerna_kocka'), null);
});

test('companions: passives are the small multipliers (domovoj HP, black cat coins, wisp pickup range)', () => {
  const c = newChar(1, 'Kuba', 'perun');
  const base = charStats(c, {}, '');
  assert.equal(base.coin, 1);
  assert.ok(Math.abs(charStats(c, {}, 'domovoj').hp / base.hp - 1.06) < 1e-9);
  assert.ok(Math.abs(charStats(c, {}, 'cerna_kocka').coin - 1.1) < 1e-9);
  assert.ok(Math.abs(charStats(c, {}, 'bludicka').magnet / base.magnet - 1.15) < 1e-9);
  assert.equal(charStats(c, {}, 'domovoj').coin, 1);               // one passive only
  assert.equal(charStats(c, {}, 'unknown').hp, base.hp);
  assert.equal(COMPANION.domovoj.fx, 'hp');
});

test('companions: the sim applies the picked companion to the hero stats; no companion = the old stats', () => {
  const hero = (companion) => ({ name: 'Kuba', cls: 'bohatyr', level: 5, equip: { armor: 1, ring: 1, boots: 1 }, arms: { sword1: 0 }, held: 'sword1', ...(companion ? { companion } : {}) });
  const none = new Sim({ seed: 7, dungeonId: 's1', players: [hero()] }).players[0];
  const cat = new Sim({ seed: 7, dungeonId: 's1', players: [hero('cerna_kocka')] }).players[0];
  assert.equal(none.st.coin, 1);
  assert.ok(Math.abs(cat.st.coin - 1.1) < 1e-9);
  assert.equal(cat.st.hp, none.st.hp);
});

test('companions: every companion has a pixel sprite, unknown ids have none', () => {
  for (const c of COMPANIONS) assert.ok(companionSprite(c.id), c.id);
  assert.equal(companionSprite('nope'), undefined);
});
