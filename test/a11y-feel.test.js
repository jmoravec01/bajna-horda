// client-only feel options: stored prefs are clamped and validated on load (shake 0-100 %, booleans, known ui/gfx values)
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { loadPrefs } = await import('../public/js/fx.js');

test('loadPrefs: shake is clamped to 0..1 (0-100 %)', () => {
  assert.equal(loadPrefs({ shake: 2 }).shake, 1, 'old 200 % values cap at 100 %');
  assert.equal(loadPrefs({ shake: -0.5 }).shake, 0, 'negative clamps to 0');
  assert.equal(loadPrefs({ shake: 0.35 }).shake, 0.35, 'in-range values are kept');
  assert.equal(loadPrefs({ shake: 'abc' }).shake, undefined, 'junk is dropped, the default stays');
});

test('loadPrefs: booleans only, ui and gfx limited to known values', () => {
  const out = loadPrefs({ dmg: false, cb: 'yes', reduce: true, ui: 1.25, gfx: 'ultra' });
  assert.equal(out.dmg, false, 'the damage-number toggle survives a reload');
  assert.equal(out.cb, undefined, 'a non-boolean colour-blind flag is dropped');
  assert.equal(out.reduce, true);
  assert.equal(out.ui, 1.25);
  assert.equal(out.gfx, undefined, 'unknown graphics level is dropped');
});

test('loadPrefs: missing or broken input gives an empty patch', () => {
  assert.deepEqual(loadPrefs(undefined), {});
  assert.deepEqual(loadPrefs(null), {});
  assert.deepEqual(loadPrefs('garbage'), {});
});
