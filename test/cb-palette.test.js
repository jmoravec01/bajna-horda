// Colour-blind palettes (public/js/cb.js): the toggle prefs.cb and the type prefs.cbt (okabe, protan, deutan, tritan)
// cover bullets, hazards, pickups and HUD bars. Client only. Each role that must stay apart is checked under the
// deficiency its palette is tuned for (Machado 2009 simulation, CIE76 dE); the pickups are recoloured sprites, no outline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { CB_MODES, CB_PAL, cbPalette, cbCssVars, pickMap, simulate, deltaE, applyCb } = await import('../public/js/cb.js');
const { loadPrefs } = await import('../public/js/fx.js');
const { BULLET_CB, HAZARD_CB, BULLET_COL } = await import('../public/js/render.js');
const { pickSprite, PICK_COLS } = await import('../public/js/sprites.js');

const minDe = (arr, type) => {
  let m = Infinity, pair = '';
  for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
    const d = deltaE(simulate(arr[i], type), simulate(arr[j], type));
    if (d < m) { m = d; pair = `${i}-${j}`; }
  }
  return { m, pair };
};

test('the toggle: off gives no palette; on gives the chosen type, junk types fall back to okabe', () => {
  assert.equal(cbPalette({ cb: false, cbt: 'protan' }), null, 'off = the normal colours');
  assert.equal(cbPalette({ cb: true }), CB_PAL.okabe, 'on, no type = okabe (the old palette)');
  assert.equal(cbPalette({ cb: true, cbt: 'tritan' }), CB_PAL.tritan);
  assert.equal(cbPalette({ cb: true, cbt: 'ultra' }), CB_PAL.okabe, 'unknown type = okabe');
  assert.deepEqual(CB_MODES, ['okabe', 'protan', 'deutan', 'tritan']);
});

test('every palette has the roles: 5 bullets, a hazard, 8 pickups, 4 HUD colours, all hex', () => {
  for (const mode of CB_MODES) {
    const p = CB_PAL[mode];
    assert.equal(p.bullets.length, 5, mode); assert.equal(p.pick.length, 8, mode);
    for (const h of [...p.bullets, p.hazard, ...p.pick, ...Object.values(p.hud)]) assert.match(h, /^#[0-9a-f]{6}$/, mode + ' ' + h);
    assert.deepEqual(Object.keys(p.hud).sort(), ['boss', 'elite', 'hp', 'shield']);
  }
});

test('the palettes stay apart under their own deficiency (dE: bullets >= 15, pickups >= 14, HUD >= 15)', () => {
  for (const [mode, type] of [['protan', 'protan'], ['deutan', 'deutan'], ['tritan', 'tritan']]) {
    const p = CB_PAL[mode];
    const b = minDe(p.bullets, type), k = minDe(p.pick, type), h = minDe(Object.values(p.hud), type);
    assert.ok(b.m >= 15, `${mode} bullets ${b.m.toFixed(1)} at ${b.pair}`);
    assert.ok(k.m >= 14, `${mode} pickups ${k.m.toFixed(1)} at ${k.pair}`);
    assert.ok(h.m >= 15, `${mode} HUD ${h.m.toFixed(1)} at ${h.pair}`);
  }
});

test('okabe (the general set) keeps its roles apart under all three deficiencies (dE >= 12)', () => {
  for (const type of ['protan', 'deutan', 'tritan']) {
    const p = CB_PAL.okabe;
    for (const arr of [p.bullets, p.pick, Object.values(p.hud)]) assert.ok(minDe(arr, type).m >= 12, `okabe under ${type}`);
  }
});

test('the okabe set is the old palette: the bullets and the hazard the code exports are unchanged', () => {
  assert.deepEqual(BULLET_CB, ['#e69f00', '#56b4e9', '#f0e442', '#cc79a7', '#ffffff']);
  assert.equal(HAZARD_CB, '#d55e00');
  assert.equal(BULLET_COL.length, 5);
});

test('CSS variables: set for the palette, removed when the toggle is off', () => {
  const vars = cbCssVars(CB_PAL.protan);
  assert.equal(vars['--cb-hp'], CB_PAL.protan.hud.hp);
  assert.equal(vars['--cb-boss'], CB_PAL.protan.hud.boss);
  assert.deepEqual(cbCssVars(null), {});
  const set = {}, removed = [];
  const doc = { documentElement: { style: { setProperty: (k, v) => { set[k] = v; }, removeProperty: (k) => removed.push(k) } } };
  applyCb({ cb: true, cbt: 'tritan' }, doc);
  assert.equal(set['--cb-shield'], CB_PAL.tritan.hud.shield);
  applyCb({ cb: false }, doc);
  assert.deepEqual(removed.sort(), ['--cb-boss', '--cb-elite', '--cb-hp', '--cb-shield']);
});

test('pickMap: base colour -> palette colour, in PICK_COLS order', () => {
  const m = pickMap(CB_PAL.tritan, PICK_COLS);
  assert.equal(m['#5ff0ff'], CB_PAL.tritan.pick[0]);
  assert.equal(m['#e33'], CB_PAL.tritan.pick[4]);
  assert.equal(pickMap(null, PICK_COLS), null);
});

test('pickups: a palette recolours gem tier 1 (green in normal vision) and leaves the normal sprite alone', () => {
  const colours = (spr) => {
    const out = new Set();
    for (let i = 0; i < spr.ctx.buf.length; i += 4) if (spr.ctx.buf[i + 3]) out.add(spr.ctx.buf[i] + ',' + spr.ctx.buf[i + 1] + ',' + spr.ctx.buf[i + 2]);
    return out;
  };
  const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
  const normal = pickSprite(1), tr = pickSprite(1, CB_PAL.protan);
  assert.equal(pickSprite(1), normal, 'the normal cache is unchanged');
  assert.notEqual(tr, normal);
  assert.equal(tr.width, normal.width); assert.equal(tr.height, normal.height);
  assert.ok(colours(tr).has(rgbOf(CB_PAL.protan.pick[1])), 'the palette colour is on the sprite');
  assert.ok(!colours(tr).has(rgbOf(PICK_COLS[1])), 'the green is gone');
  assert.ok(colours(normal).has(rgbOf(PICK_COLS[1])), 'the normal sprite keeps its green');
  assert.equal(pickSprite(1, CB_PAL.protan), tr, 'the palette sprite is cached');
});

test('loadPrefs keeps a known colour-blind type and drops anything else', () => {
  assert.equal(loadPrefs({ cbt: 'deutan' }).cbt, 'deutan');
  assert.equal(loadPrefs({ cbt: 'ultra' }).cbt, undefined);
  assert.equal(loadPrefs({ cb: true, cbt: 'tritan' }).cb, true);
});
