import test from 'node:test';
import assert from 'node:assert/strict';
import { newChar, newProfile, skinError, skinUnlocked } from '../shared/meta.js';
import { SKINS, SKIN, CLASS } from '../shared/data.js';
import { checkAchievements } from '../shared/achievements.js';
import { installCanvasStub } from '../tools/canvas-stub.mjs';

installCanvasStub();
const { heroSprite } = await import('../public/js/sprites.js');

// the same numbers as the skin tests in server-rs/src/meta.rs (parity)
const prof = () => ({ ...newProfile(), chars: [newChar(1, 'Kuba', 'perun')] });

test('skins: four palettes, each with a name, a tint and one unlock route', () => {
  assert.deepEqual(SKINS.map((s) => s.id), ['zlaty', 'mesicni', 'ohnivy', 'lesni']);
  for (const s of SKINS) {
    assert.ok(s.cs && s.en && s.cs_d && s.en_d, s.id);
    assert.match(s.tint, /^#[0-9a-f]{6}$/i, s.id);
    assert.ok(s.coins > 0 || s.ach, `${s.id} needs a price or an achievement`);
  }
  assert.equal(SKIN.zlaty.coins, 400);
  assert.equal(SKIN.zlaty.ach, '');
});

test('skins: the default look is free and always selectable', () => {
  const p = prof();
  assert.equal(p.skins.sel, '');
  assert.equal(skinError(p, 'equip', ''), null);
  assert.equal(p.skins.sel, '');
});

test('skins: a coin skin is bought once, then only equipped; a poor account is refused', () => {
  const p = prof();
  assert.equal(skinError(p, 'equip', 'zlaty'), 'locked');
  p.coins = 399;
  assert.equal(skinError(p, 'buy', 'zlaty'), 'poor');
  assert.equal(p.coins, 399);
  p.coins = 1000;
  assert.equal(skinError(p, 'buy', 'zlaty'), null);
  assert.equal(p.coins, 600);
  assert.deepEqual(p.skins.own, ['zlaty']);
  assert.equal(skinError(p, 'buy', 'zlaty'), 'owned');
  assert.equal(p.coins, 600);
  assert.equal(skinError(p, 'equip', 'zlaty'), null);
  assert.equal(p.skins.sel, 'zlaty');
});

test('skins: achievement skins unlock with their achievement and cannot be bought', () => {
  const p = prof();
  assert.equal(skinUnlocked(p, 'lesni'), false);
  assert.equal(skinError(p, 'buy', 'lesni'), 'locked');
  assert.equal(skinError(p, 'equip', 'lesni'), 'locked');
  p.stats.runs = 50;
  assert.deepEqual(checkAchievements(p, 0), ['runs_50']);
  assert.equal(skinUnlocked(p, 'lesni'), true);
  assert.equal(skinError(p, 'equip', 'lesni'), null);
  assert.equal(p.skins.sel, 'lesni');
  assert.equal(skinError(p, 'buy', 'lesni'), 'owned');
});

test('skins: unknown ids and unknown ops are refused, prototype keys included', () => {
  const p = prof();
  p.coins = 9999;
  assert.equal(skinError(p, 'equip', 'nope'), 'bad');
  assert.equal(skinError(p, 'equip', '__proto__'), 'bad');
  assert.equal(skinError(p, 'equip', 'constructor'), 'bad');
  assert.equal(skinError(p, 'buy', 'toString'), 'bad');
  assert.equal(skinError(p, 'sell', 'zlaty'), 'bad');
  assert.equal(p.coins, 9999);
  assert.equal(p.skins.sel, '');
});

test('skins: a profile saved before skins loads with the default look', () => {
  const old = prof(); delete old.skins;
  assert.equal(skinError(old, 'equip', ''), null);
  assert.equal(skinError(old, 'buy', 'zlaty'), 'poor');
  assert.deepEqual(old.skins, { own: [], sel: '' });
});

for (const cls of ['perun', 'golem']) test(`skins: a recoloured ${cls} has the same size and shape, only the body colour changes`, () => {
  const base = heroSprite(cls, 0);
  const gold = heroSprite(cls, 0, 'zlaty');
  assert.equal(gold.width, base.width);
  assert.equal(gold.height, base.height);
  const a = base.getContext('2d').getImageData(0, 0, base.width, base.height).data;
  const b = gold.getContext('2d').getImageData(0, 0, gold.width, gold.height).data;
  let changed = 0, alphaDiff = 0;
  for (let i = 0; i < a.length; i += 4) {
    if ((a[i + 3] > 0) !== (b[i + 3] > 0)) alphaDiff++;
    if (a[i + 3] && (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2])) changed++;
  }
  assert.equal(alphaDiff, 0, 'no outline or shape change');
  assert.ok(changed > 0, 'the tunic changed');
  assert.notEqual(CLASS[cls].col, SKIN.zlaty.tint);
  assert.equal(heroSprite(cls, 0), base, 'the default look is cached as before');
  assert.equal(heroSprite(cls, 0, 'zlaty'), gold, 'a skin is cached per skin');
});
