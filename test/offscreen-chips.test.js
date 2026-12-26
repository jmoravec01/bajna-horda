// Off-screen chips (chests, shrines, partners): the pure edge clamp (inside, each edge, corners), the distance fade, the chip,
// the pref and the strings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { edgeClamp, offAlpha, offChip, OFF_PAD, OFF_FADE_FROM, OFF_FADE_TO, OFF_COL } from '../public/js/offscreen.js';
import { prefs, loadPrefs } from '../public/js/fx.js';

const W = 360, H = 640;   // a 360x640 phone, in logical px
const sym = { l: OFF_PAD, t: OFF_PAD, r: OFF_PAD, b: OFF_PAD };

test('edge clamp: a target on screen (inside the view) gets no chip', () => {
  assert.equal(edgeClamp(0, 0, W, H, sym), null, 'top-left corner of the view is on screen');
  assert.equal(edgeClamp(W, H, W, H, sym), null, 'bottom-right corner of the view is on screen');
  assert.equal(edgeClamp(180, 320, W, H, sym), null, 'centre');
  assert.equal(edgeClamp(10, 600, W, H, sym), null, 'inside the padding is still on screen');
});

test('edge clamp: each side puts the chip on that side, 24 px in', () => {
  const left = edgeClamp(-50, 320, W, H, sym), right = edgeClamp(W + 50, 320, W, H, sym);
  const top = edgeClamp(180, -50, W, H, sym), bottom = edgeClamp(180, H + 50, W, H, sym);
  assert.deepEqual([left.x, left.y], [24, 320]);
  assert.deepEqual([right.x, right.y], [W - 24, 320]);
  assert.deepEqual([top.x, top.y], [180, 24]);
  assert.deepEqual([bottom.x, bottom.y], [180, H - 24]);
  assert.ok(Math.abs(left.a - Math.PI) < 1e-9, 'left points left');
  assert.ok(Math.abs(bottom.a - Math.PI / 2) < 1e-9, 'bottom points down');
});

test('edge clamp: corners land inside the padded box, never outside it', () => {
  for (const [px, py] of [[-500, -500], [900, -300], [-400, 1200], [700, 900]]) {
    const c = edgeClamp(px, py, W, H, sym);
    assert.ok(c.x >= 24 && c.x <= W - 24, `x in box for ${px},${py}: ${c.x}`);
    assert.ok(c.y >= 24 && c.y <= H - 24, `y in box for ${px},${py}: ${c.y}`);
  }
  // a target on the diagonal of the box (the ray through its two corners) lands exactly on the corner
  const tl = edgeClamp(180 - 156 * 10, 320 - 296 * 10, W, H, sym);
  assert.deepEqual([tl.x, tl.y], [24, 24], 'up-left on the diagonal: the top-left corner of the box');
  const br = edgeClamp(180 + 156 * 10, 320 + 296 * 10, W, H, sym);
  assert.deepEqual([br.x, br.y], [W - 24, H - 24], 'down-right on the diagonal: the bottom-right corner of the box');
  const far = edgeClamp(-1000, -1000, W, H, sym);
  assert.equal(far.x, 24, 'far up-left, off the diagonal: the chip sits on the left edge');
  const tr = edgeClamp(W + 40, -40, W, H, sym);
  assert.equal(tr.x, W - 24, 'up-right, steep: meets the right edge of the box');
  assert.ok(tr.y > 24 && tr.y < 320, 'and sits above the middle');
});

test('edge clamp: insets move the box (a top bar pushes the top edge down)', () => {
  const c = edgeClamp(180, -50, W, H, { l: 24, t: 100, r: 24, b: 24 });
  assert.equal(c.y, 100, 'the chip is clear of a 100 px top inset');
});

test('fade: full strength up to 900 px, gone by 1200 px, linear in between', () => {
  assert.equal(OFF_FADE_FROM, 900);
  assert.equal(offAlpha(0), 1);
  assert.equal(offAlpha(900), 1);
  assert.equal(offAlpha(1050), 0.5);
  assert.equal(offAlpha(OFF_FADE_TO), 0);
  assert.equal(offAlpha(5000), 0);
});

test('chip: null when on screen or faded out; base scales the strength (held shrine 0.5)', () => {
  assert.equal(offChip(100, 100, W, H, 50), null, 'on screen');
  assert.equal(offChip(-50, 320, W, H, 1500), null, 'too far');
  assert.equal(offChip(-50, 320, W, H, 300).alpha, 1);
  assert.equal(offChip(-50, 320, W, H, 300, undefined, 0.5).alpha, 0.5);
  assert.ok(OFF_COL.chest && OFF_COL.shrine, 'chest and shrine colours exist');
});

test('pref: offscreen is on by default, kept as a boolean, dropped otherwise', () => {
  assert.equal(prefs.offscreen, true);
  assert.equal(loadPrefs({ offscreen: false }).offscreen, false);
  assert.equal(loadPrefs({ offscreen: true }).offscreen, true);
  assert.equal('offscreen' in loadPrefs({ offscreen: 'no' }), false);
});

test('strings: the settings label exists in all six languages', () => {
  const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
  assert.equal((i18n.match(/offscreen_ind: '[^']+'/g) || []).length, 6, 'one string per language');
});
