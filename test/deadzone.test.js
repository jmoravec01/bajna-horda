// stick dead zone setting: stored values are clamped to 4-30 % in steps of 2 %, the default is the old 12 %
import { test } from 'node:test';
import assert from 'node:assert/strict';

const C = await import('../public/js/controls.js');
const { loadPrefs, prefs } = await import('../public/js/fx.js');

test('clampDz: range 0.04..0.30, step 0.02, junk gives the default 0.12', () => {
  assert.equal(C.clampDz(0.5), 0.3, 'over the top caps at 30 %');
  assert.equal(C.clampDz(0), 0.04, 'under the bottom caps at 4 %');
  assert.equal(C.clampDz(0.2), 0.2, 'a step value is kept');
  assert.equal(C.clampDz('0.1'), 0.1, 'a string number is read');
  assert.equal(C.clampDz(0.11), 0.12, 'off-step values round to the step');
  assert.equal(C.clampDz('abc'), C.STICK_DEADZONE, 'junk gives the default');
  assert.equal(C.clampDz(null), C.STICK_DEADZONE, 'null gives the default');
  assert.equal(C.clampDz(''), C.STICK_DEADZONE, 'empty gives the default');
});

test('the default dead zone is the old fixed 12 %, so feel is unchanged', () => {
  assert.equal(C.STICK_DEADZONE, 0.12);
  assert.equal(prefs.dz, 0.12);
  assert.deepEqual(C.stickVec(0.05, -0.05), [0, 0]);
  assert.deepEqual(C.stickVec(0.2, 0), C.stickVec(0.2, 0, 0.12));
});

test('stickVec uses the dead zone it is given', () => {
  assert.deepEqual(C.stickVec(0.15, 0, 0.2), [0, 0], 'inside a 20 % zone');
  const [x] = C.stickVec(0.15, 0, 0.1);
  assert.ok(x > 0, 'outside a 10 % zone it moves');
  const [full] = C.stickVec(1, 0, 0.3);
  assert.equal(full, 1, 'full deflection is still length 1 with a wide zone');
});

test('loadPrefs: dz is clamped when stored, junk is dropped', () => {
  assert.equal(loadPrefs({ dz: 0.5 }).dz, 0.3);
  assert.equal(loadPrefs({ dz: 0.2 }).dz, 0.2);
  assert.equal(loadPrefs({ dz: 'x' }).dz, undefined, 'junk keeps the default');
  assert.equal(loadPrefs({ dz: null }).dz, undefined, 'null keeps the default');
  assert.equal(loadPrefs({}).dz, undefined, 'no stored value keeps the default');
});
