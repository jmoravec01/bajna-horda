// Co-op team view: render() must not throw with off-screen teammates (alive and down), teamHud builds the HP rows and the spectate button.
import { readFileSync } from 'node:fs';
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

test('pings and phrases: marker in view and at the edge, bubble over a hero, both expire', () => {
  const sc = new Scene(DUNGEON.s2, 1, players);
  sc.push(snap([[1, 200, 200, 100, 100, 0, 1, 0, 0], [2, 230, 200, 60, 100, 0, 1, 0, 0]]), 0);
  const g = { scene: sc, players, toast() {}, mark: Run.prototype.mark, say: Run.prototype.say };
  g.mark({ pid: 2, k: 2, x: 210, y: 210 }); g.mark({ pid: 2, k: 1, x: 2000, y: 2000 }); g.say({ pid: 2, k: 3 });
  assert.equal(sc.marks.length, 2); assert.equal(sc.says[2].k, 3);
  const t0 = performance.now();
  render(mk(320, 180).getContext('2d'), 320, 180, sc, t0 + 100, 0);
  render(mk(320, 180).getContext('2d'), 320, 180, sc, t0 + 5000, 0);
  assert.equal(sc.marks.length, 0);
});

test('in portrait the team list starts under the relic row', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const top = (sel) => +css.match(new RegExp(`^\\${sel} \\{[^}]*?top: (\\d+)px`, 'm'))[1];
  assert.ok(top('.team') >= top('.relics') + 24);
});
