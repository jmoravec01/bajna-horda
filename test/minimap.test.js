// Corner minimap: the world -> minimap mapping (hero at the centre, clipped to the square), the dots for one frame,
// the pref default (on for a mouse, off on touch) and the setting strings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { miniPoint, miniDots, MM_SIZE, MM_RANGE, MM_COL, MM_PARTNER } from '../public/js/minimap.js';
import { prefs, loadPrefs } from '../public/js/fx.js';

test('mapping: the hero is the centre, the range edge is the square edge, outside is null', () => {
  assert.equal(MM_SIZE, 96);
  assert.deepEqual(miniPoint(0, 0), { x: 48, y: 48 }, 'hero at the centre');
  assert.deepEqual(miniPoint(MM_RANGE / 2, 0), { x: 72, y: 48 }, 'half the range right: 24 px from the centre');
  assert.deepEqual(miniPoint(-MM_RANGE / 2, -MM_RANGE / 2), { x: 24, y: 24 }, 'half the range up-left: the corner of the inner half');
  assert.equal(miniPoint(MM_RANGE, 0), null, 'the range edge is already off the square');
  assert.equal(miniPoint(2000, 0), null, 'far off: null');
});

test('mapping: 700 px up is inside the 1000 px range, scaled by 48/1000', () => {
  assert.deepEqual(miniPoint(0, -700), { x: 48, y: 48 - Math.round(700 * 48 / 1000) });
});

test('dots: foes, chests (tiers 6-7 only), shrines, partners in the ping colour, hazards dimmed; the hero on top', () => {
  const c = {
    e: [[1, 0, 100, 0], [2, 6, 0, 100]],       // a plain foe 100 px right; a boss-type 100 px down
    g: [[9, 6, -200, 0], [8, 2, 50, 50]],      // a tier-6 chest 200 px left; a tier-2 pickup is not a chest
    sh: [[300, 0, 0, false]],                  // a shrine 300 px right
    p: [[1, 0, 0], [2, -50, 50, 0]],           // me (id 1) at the hero; partner id 2 at (-50, 50)
    hz: [[5, 0, -100, 30, 0, 0]],              // a hazard 100 px up
  };
  const d = miniDots(c, 0, 0, 1);
  const foe = d.find((q) => q.col === MM_COL.foe);
  assert.deepEqual([foe.x, foe.y, foe.s], [53 - 1, 48 - 1, 2], 'foe 100 px right: 5 px right of the centre, 2 px square');
  assert.ok(d.some((q) => q.col === MM_COL.boss && q.s === 3), 'a boss-type foe is 3 px');
  assert.equal(d.filter((q) => q.col === MM_COL.chest).length, 1, 'the tier-6 chest only; the tier-2 pickup is not drawn');
  assert.ok(d.some((q) => q.col === MM_COL.shrine), 'a shrine');
  assert.ok(d.some((q) => q.col === MM_PARTNER[1]), 'partner id 2 takes the second ping colour');
  assert.ok(d.some((q) => q.col === MM_COL.hazard && q.alpha < 1), 'hazard dimmed');
  assert.equal(d.at(-1).col, MM_COL.me, 'the hero is drawn last, on top');
  assert.equal(d.filter((q) => q.col === MM_PARTNER[0] && q.s === 3).length, 0, 'me is not drawn as a partner (the gold chest is 2 px, partner 1 is gold too)');
});

test('dots: low graphics drops the hazards; a missing snapshot gives no dots', () => {
  const c = { e: [], g: [], sh: [], p: [[1, 0, 0]], hz: [[5, 0, 0, 30, 0, 0]] };
  assert.equal(miniDots(c, 0, 0, 1, true).filter((q) => q.alpha < 1).length, 0, 'no hazard dots on gfx low');
  assert.deepEqual(miniDots(null, 0, 0, 1), []);
});

test('pref: minimap is on for a mouse device (node has no matchMedia), kept as a boolean, dropped otherwise', () => {
  assert.equal(prefs.minimap, true);
  assert.equal(loadPrefs({ minimap: false }).minimap, false);
  assert.equal(loadPrefs({ minimap: true }).minimap, true);
  assert.equal('minimap' in loadPrefs({ minimap: 'yes' }), false);
});

test('strings: the settings label exists in cs and en', () => {
  const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
  assert.equal((i18n.match(/ minimap: '[^']+'/g) || []).length, 6, 'one string per language (cs, en, sk, de, pl, ru)');
});
