// Settings > Controls: every action has a default binding, bindings survive the prefs round trip, conflicts swap,
// reserved keys are refused, the gamepad stick uses the touch stick's dead zone, and the new text exists in cs and en.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.document ??= { documentElement: {} };   // i18n.setLang writes <html lang>; there is no DOM in node
const C = await import('../public/js/controls.js');
const { loadPrefs, prefs } = await import('../public/js/fx.js');
const { t, setLang } = await import('../public/js/i18n.js');

const roundTrip = (p) => loadPrefs(JSON.parse(JSON.stringify(p)));

test('every key action has a default key, and the default keys do not clash', () => {
  for (const a of C.KEY_ACTIONS) {
    const k = C.DEFAULT_KEYS[a];
    assert.ok(C.bindableKey(k), `${a} default "${k}" is bindable`);
  }
  const vals = C.KEY_ACTIONS.map((a) => C.DEFAULT_KEYS[a]);
  assert.equal(new Set(vals).size, vals.length, 'no two actions share a default key');
  assert.equal(Object.keys(C.DEFAULT_KEYS).length, C.KEY_ACTIONS.length, 'no stray default keys');
});

test('every gamepad action has a default button, and the buttons do not clash', () => {
  for (const a of C.PAD_ACTIONS) assert.ok(C.bindablePad(C.DEFAULT_PAD[a]), `${a} has a button`);
  const vals = C.PAD_ACTIONS.map((a) => C.DEFAULT_PAD[a]);
  assert.equal(new Set(vals).size, vals.length, 'no two pad actions share a button');
});

test('the defaults keep the old keyboard map (WASD, 1-5 pings, 6-9 emotes)', () => {
  assert.equal(C.DEFAULT_KEYS.up, 'w'); assert.equal(C.DEFAULT_KEYS.right, 'd');
  assert.equal(C.DEFAULT_KEYS.mark0, '1'); assert.equal(C.DEFAULT_KEYS.mark4, '5');
  assert.equal(C.DEFAULT_KEYS.emo0, '6'); assert.equal(C.DEFAULT_KEYS.emo3, '9');
  assert.deepEqual(prefs.keys, C.DEFAULT_KEYS);
  assert.deepEqual(prefs.pad, C.DEFAULT_PAD);
});

test('default bindings round-trip through prefs validation unchanged', () => {
  const out = roundTrip({ keys: C.DEFAULT_KEYS, pad: C.DEFAULT_PAD });
  assert.deepEqual(out.keys, C.DEFAULT_KEYS);
  assert.deepEqual(out.pad, C.DEFAULT_PAD);
});

test('custom bindings round-trip through prefs validation', () => {
  let keys = C.DEFAULT_KEYS, pad = C.DEFAULT_PAD;
  keys = C.assignKey(keys, 'up', 'i').map;          // a plain rebind
  keys = C.assignKey(keys, 'emo0', 'x').map;        // a plain rebind (arrows are only for moves)
  keys = C.assignKey(keys, 'pick1', 'space').map;
  pad = C.assignPad(pad, 'pick', 7).map;
  const out = roundTrip({ keys, pad });
  assert.equal(out.keys.up, 'i'); assert.equal(out.keys.emo0, 'x'); assert.equal(out.keys.pick1, 'space');
  assert.equal(out.pad.pick, 7);
  assert.deepEqual(out.keys, keys);
  assert.deepEqual(out.pad, pad);
});

test('a swap keeps every action bound to exactly one key', () => {
  const r = C.assignKey(C.DEFAULT_KEYS, 'pause', 'w');   // w belongs to up
  assert.equal(r.swapped, 'up');
  assert.equal(r.map.pause, 'w');
  assert.equal(r.map.up, 'p', 'up takes the old pause key');
  assert.equal(new Set(Object.values(r.map)).size, C.KEY_ACTIONS.length);
  const b = C.assignPad(C.DEFAULT_PAD, 'emo1', 4);      // button 4 belongs to emo0
  assert.equal(b.swapped, 'emo0'); assert.equal(b.map.emo0, 5); assert.equal(b.map.emo1, 4);
});

test('reserved and unusable keys are refused', () => {
  for (const k of ['escape', 'tab', 'enter', 'shift', 'control', 'f5', '', 'arrowsideways', '\u00e9x']) {
    assert.equal(C.assignKey(C.DEFAULT_KEYS, 'up', k), null, `refused: ${k}`);
  }
  assert.equal(C.assignPad(C.DEFAULT_PAD, 'pause', -1), null);
  assert.equal(C.assignPad(C.DEFAULT_PAD, 'pause', 32), null);
  assert.equal(C.assignPad(C.DEFAULT_PAD, 'pause', 1.5), null);
  assert.equal(C.assignKey(C.DEFAULT_KEYS, 'nope', 'x'), null, 'unknown action');
  assert.equal(C.assignKey(C.DEFAULT_KEYS, 'emo0', 'arrowleft'), null, 'arrows are for the moves only');
  assert.ok(C.assignKey(C.DEFAULT_KEYS, 'left', 'arrowleft'), 'a move may take an arrow');
});

test('keyName: the space bar is "space", letters are lower case', () => {
  assert.equal(C.keyName(' '), 'space'); assert.equal(C.keyName('Q'), 'q'); assert.equal(C.keyName('ArrowUp'), 'arrowup');
});

test('prefs validation: bad, missing or clashing stored bindings fall back to the defaults', () => {
  const bad = roundTrip({ keys: { up: 'escape', down: 42, pick1: 'w', emo0: 'arrowdown' }, pad: { pause: 'x', emo0: 99 } });
  assert.equal(bad.keys.emo0, '6', 'an arrow on a non-move action → default');
  assert.equal(bad.keys.up, 'w', 'reserved value → default');
  assert.equal(bad.keys.down, 's', 'non-string → default');
  assert.equal(bad.keys.pick1, 'q', 'key held by an earlier action → default');
  assert.equal(new Set(Object.values(bad.keys)).size, C.KEY_ACTIONS.length, 'still conflict-free');
  assert.equal(bad.pad.pause, 9); assert.equal(bad.pad.emo0, 4);
  assert.deepEqual(roundTrip({ keys: 'nope' }), {}, 'not an object: nothing stored');
});

test('prefs validation: a stored map where every action wants one key still comes back conflict-free', () => {
  const same = Object.fromEntries(C.KEY_ACTIONS.map((a) => [a, 'x']));
  const out = roundTrip({ keys: same });
  assert.equal(out.keys.up, 'x', 'the first action keeps the key');
  assert.equal(new Set(Object.values(out.keys)).size, C.KEY_ACTIONS.length);
  assert.equal(out.keys.down, 's', 'the others take their defaults');
});

test('stick: inside the dead zone is [0,0]; outside it grows to length 1', () => {
  assert.equal(C.STICK_DEADZONE, 0.12, 'the touch stick dead zone');
  assert.deepEqual(C.stickVec(0.05, -0.05), [0, 0]);
  const [x, y] = C.stickVec(1, 0);
  assert.equal(x, 1); assert.equal(y, 0);
  const [a, b] = C.stickVec(0.2, 0);
  assert.ok(Math.abs(Math.hypot(a, b) - (0.2 - 0.12) / (1 - 0.12)) < 1e-9, 'linear past the dead zone');
  const [c, d] = C.stickVec(3, 4);   // over-range is clamped to length 1
  assert.ok(Math.abs(Math.hypot(c, d) - 1) < 1e-9);
  assert.deepEqual(C.stickVec(NaN, 0), [0, 0]);
});

test('padPressed: the actions whose button is down', () => {
  const gp = { buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 9 || i === 5 })) };
  assert.deepEqual([...C.padPressed(gp, C.DEFAULT_PAD)].sort(), ['emo1', 'pause']);
  assert.equal(C.padPressed(null, C.DEFAULT_PAD).size, 0);
});

test('actionFor: the bound action, arrows as the fallback for the moves', () => {
  assert.equal(C.actionFor(C.DEFAULT_KEYS, 'w'), 'up');
  assert.equal(C.actionFor(C.DEFAULT_KEYS, 'arrowleft'), 'left');
  assert.equal(C.actionFor(C.DEFAULT_KEYS, 'z'), '');
});

test('controls text exists in cs and en for every action and label', () => {
  const keys = [...C.KEY_ACTIONS, ...C.PAD_ACTIONS].map((a) => 'ctl_' + a);
  const extra = ['controls', 'controls_d', 'controls_open', 'grp_move', 'grp_play', 'grp_ping', 'grp_emo', 'grp_pad', 'ctl_hint',
    'ctl_press_key', 'ctl_press_pad', 'ctl_cancel', 'ctl_refused', 'ctl_ok', 'ctl_swapped', 'ctl_reset', 'ctl_reset_done'];
  for (const l of ['cs', 'en']) {
    setLang(l);
    for (const k of [...new Set([...keys, ...extra])]) assert.notEqual(t(k), k, `${l}: ${k}`);
  }
});
