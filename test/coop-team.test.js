// Co-op team view: render() must not throw with off-screen teammates (alive and down), teamHud builds the HP rows and the spectate button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');
const { DUNGEON } = await import('../shared/data.js');
const { Run } = await import('../public/js/game.js');

const me = { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [], ps: {}, dead: 0, boss: 0 };
const snap = (p) => ({ k: 1, T: 1, p, e: [], o: [], b: [], g: [], v: [], me });
const players = [{ id: 1, name: 'Anna', cls: 'bohatyr' }, { id: 2, name: 'Bara', cls: 'perun' }, { id: 3, name: 'Cyril<b>', cls: 'perun' }];

test('render draws edge markers for far teammates without throwing', () => {
  const sc = new Scene(DUNGEON.s2, 1, players);
  sc.push(snap([[1, 200, 200, 100, 100, 0, 1, 0, 0], [2, 900, 200, 60, 100, 0, 1, 0, 0], [3, 200, 900, 0, 100, 1, 1, 0, 1.5]]), 0);
  render(mk(320, 180).getContext('2d'), 320, 180, sc, 70, 0);
  sc.spectate = 2; sc.camOverride = [900, 200];
  render(mk(320, 180).getContext('2d'), 320, 180, sc, 70, 0);
});

test('teamHud: rows, escaped names, spectate button only while down with a living mate', () => {
  const els = { '.team': { innerHTML: '' }, '.spec': { hidden: true, textContent: '' } };
  const g = { meId: 1, players, spec: 0, last: {}, q: (s) => els[s] };
  const hud = (p) => { const s = snap(p); Run.prototype.teamHud.call(g, s, s.p.find((x) => x[0] === 1)); };
  hud([[1, 0, 0, 100, 100, 0, 1, 0, 0], [2, 0, 0, 50, 100, 0, 1, 0, 0], [3, 0, 0, 0, 100, 1, 1, 0, 1.5]]);
  assert.match(els['.team'].innerHTML, /width:50%/); assert.match(els['.team'].innerHTML, /width:50%.*tm down|tm down.*width:50%/s);
  assert.ok(els['.team'].innerHTML.includes('Cyril&lt;b>')); assert.equal(els['.spec'].hidden, true);
  hud([[1, 0, 0, 0, 100, 1, 1, 0, 0], [2, 0, 0, 50, 100, 0, 1, 0, 0], [3, 0, 0, 0, 100, 1, 1, 0, 1.5]]);
  assert.equal(els['.spec'].hidden, false); assert.match(els['.spec'].textContent, /Bara/);
});
