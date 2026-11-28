// The client-side half of the weapons that can be checked without a browser: the icons, the attack
// animations in atkFx and the level-up card. The canvas stub records every fillRect into a real
// pixel buffer, so render() and sprites.js run exactly as they do in the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub, painted } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { objSprite } = await import('../public/js/sprites.js');
const { Scene, render } = await import('../public/js/render.js');
const { WEAPONS, WEAPON_IDX, DUNGEON } = await import('../shared/data.js');
const { SWEEP_ARC } = await import('../shared/sim.js');
const { Run } = await import('../public/js/game.js');
const { t, setLang } = await import('../public/js/i18n.js');

const W = 200, H = 120, HX = 100, HY = 60;      // the hero stands in the middle, the camera starts at 0,0
const ATK = ['a', HX, HY, 1, 12];               // the kosa fired (['a', x, y, playerId, wix])
const RARC = 40, RING = 40;                      // ring radii of the fx events
// one frame of the game: a single hero in an empty dungeon; `events` is the snapshot's event list
function frame(events, now = 70, dun = 's1') {
  const cv = mk(W, H), ctx = cv.getContext('2d');
  const sc = new Scene(DUNGEON[dun], 1, [{ id: 1, name: 'Tester', cls: 'bohatyr', arm: 'sword2', plus: 3 }]);
  sc.push({ k: 1, T: 1, p: [[1, HX, HY, 100, 100, 0, 1, 0, 0]], e: [], o: [], b: [], g: [], v: events,
    me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [], ps: {}, dead: 0, boss: 0 } }, 0);
  render(ctx, W, H, sc, now, 0);
  return cv;
}
const pxAt = (cv, dx, dy) => cv.ctx.buf[((HY + dy) * W + HX + dx) * 4 + 3] > 0;
const near = (cv, dx, dy, r = 1) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (pxAt(cv, dx + i, dy + j)) return true; return false; };
const band = (cv, from, to) => { let n = 0; for (let dy = from; dy <= to; dy++) for (let dx = -12; dx <= 12; dx++) if (pxAt(cv, dx, dy)) n++; return n; };
const ringR = (r, d, now) => Math.round(r * Math.min(1, now / d * 2.2));    // how far the ring has grown
const IDLE = () => painted(frame([]));
const fakeEl = () => { const e = { hidden: false, html: '', classList: { toggle() {} }, querySelectorAll: () => [] }; Object.defineProperty(e, 'innerHTML', { get: () => e.html, set: (v) => { e.html = v; } }); return e; };

test('all 18 in-run weapons have an icon that paints pixels', () => {
  for (const w of WEAPONS) {
    const s = objSprite(WEAPON_IDX[w.id]);
    assert.ok(s, `objSprite(${WEAPON_IDX[w.id]}) missing for ${w.id}`);
    assert.ok(painted(s) >= 8, `${w.id} icon paints only ${painted(s)} px`);
  }
  assert.equal(WEAPONS.length, 18);
});

test('the six new icons are 5..12 px art and are cached', () => {
  for (const w of WEAPONS.filter((x) => WEAPON_IDX[x.id] >= 12)) {
    const s = objSprite(WEAPON_IDX[w.id]);
    assert.ok(s.width - 2 >= 5 && s.width - 2 <= 12 && s.height - 2 >= 5 && s.height - 2 <= 12, `${w.id} is ${s.width - 2}x${s.height - 2} px art`);
    assert.equal(objSprite(WEAPON_IDX[w.id]), s, 'the icon cache must hand back the same canvas');
  }
});

test('every weapon kind has an attack animation that paints', () => {
  const still = IDLE();
  for (const w of WEAPONS) {
    const wix = WEAPON_IDX[w.id];
    assert.ok(painted(frame([['a', HX, HY, 1, wix]])) > still, `${w.id} (${w.kind}) paints nothing when it fires`);
  }
});

test('the kosa sweep is drawn as an arc, a pulse as a full ring', () => {
  const a = ringR(RARC, 200, 70), g = ringR(RING, 260, 70);      // 200 ms for the arc, 260 ms for a ring
  const arc = frame([['r', HX, HY, RARC, 12, 0]]);               // wix 12 = kosa, the arc centre is east
  assert.ok(near(arc, a, 0), 'nothing painted along the arc');
  assert.ok(!near(arc, -a, 0) && !near(arc, 0, -a), 'the arc leaked outside the 100 degree slice');
  for (const wix of [8, 16]) {                                   // wix 8 pest and wix 16 zvon are ordinary pulses
    const r = frame([['r', HX, HY, RING, wix]]);
    assert.ok(near(r, g, 0) && near(r, -g, 0) && near(r, 0, -g), `wix ${wix} must pulse as a full ring`);
  }
  assert.ok(Math.abs(SWEEP_ARC - 1.745) < 0.01, 'the sweep arc is 100 degrees');
});

test('the kosa swing moves across the arc while it lasts', () => {
  const mask = (cv) => Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => pxAt(cv, i - HX, j - HY)));
  const stillPx = IDLE();
  const early = frame([ATK], 20), late = frame([ATK], 290);
  assert.ok(painted(early) > stillPx && painted(late) > stillPx, 'the swing paints while it lasts');
  assert.notDeepEqual(mask(early), mask(late), 'the blade is somewhere else by the end of the swing');
  assert.equal(painted(frame([ATK], 320)), stillPx, 'after the animation the hero is idle again');
});

test('the level-up card shows a new weapon with its name, description and the stun stat', () => {
  const box = fakeEl(), run = Object.assign(new Run({ root: {}, mode: 'single', dun: 0, players: [{ id: 1, name: 'T', cls: 'bohatyr' }], meId: 1 }), { q: () => box });
  run.levelCards({ ch: [['w', 'zvon', 1]], w: [], ps: {} });
  assert.match(box.html, /Zvon/);
  assert.match(box.html, /Dosah 46/, 'the bell shows its area');
  assert.match(box.html, /0\.6 s/, 'the stun number is shown');
  assert.match(box.html, /Omr/, 'the stun stat has its cs label');
  box.html = ''; run.shown = null;
  run.levelCards({ ch: [['w', 'kosa', 1]], w: [], ps: {} });
  assert.match(box.html, /Kosa/);
  assert.match(box.html, /Dosah 30/, 'the sweep shows its area');
});

test('the stun stat has a cs and an en label', () => {
  setLang('cs'); assert.equal(t('st_stun'), 'Omráčení');
  setLang('en'); assert.equal(t('st_stun'), 'Stun');
  setLang('cs');
});