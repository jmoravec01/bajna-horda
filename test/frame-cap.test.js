// D3 frame-rate cap (client only): frameDue decides which frames draw, the pref whitelist, and the wiring in game.js and main.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FPS_CAPS, FPS_DEFAULT, frameDue } from '../public/js/frame-cap.js';
import { prefs, loadPrefs } from '../public/js/fx.js';

const game = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');

test('frameDue: unlimited draws every frame, 30 draws about every 33 ms', () => {
  assert.deepEqual(FPS_CAPS, ['max', '30']);
  assert.equal(FPS_DEFAULT, 'max', 'the default is today\'s behaviour');
  assert.equal(frameDue(16, 0, 'max'), true);
  assert.equal(frameDue(16, 15.9, 'max'), true, 'unlimited never waits');
  assert.equal(frameDue(1000, undefined, '30'), true, 'the first frame always draws');
  assert.equal(frameDue(1000, 1000 - 16.7, '30'), false, 'a 60 Hz frame after a draw is skipped');
  assert.equal(frameDue(1000, 1000 - 33.4, '30'), true, 'the next 30 fps step draws');
  assert.equal(frameDue(1000, 1000 - 29.5, '30'), true, 'rAF jitter (4 ms slack) does not drop it');
  assert.equal(frameDue(1000, 1000 - 28, '30'), false);
});

test('frameDue: a 60 Hz screen under the 30 cap draws every second frame', () => {
  let last; const drawn = [];
  for (let n = 0; n < 12; n++) {
    const now = n * (1000 / 60);
    if (frameDue(now, last, '30')) { last = now; drawn.push(n); }
  }
  assert.deepEqual(drawn, [0, 2, 4, 6, 8, 10]);
});

test('loadPrefs accepts only max and 30 for the frame cap', () => {
  assert.equal(loadPrefs({ fps: '30' }).fps, '30');
  assert.equal(loadPrefs({ fps: 'max' }).fps, 'max');
  assert.equal('fps' in loadPrefs({ fps: '60' }), false);
  assert.equal('fps' in loadPrefs({ fps: 30 }), false, 'a number is not the string value');
  assert.equal('fps' in loadPrefs({}), false);
  assert.equal(prefs.fps, 'max', 'the default is unlimited');
});

test('wiring: game.js gates only the draw and keeps the sim running every frame', () => {
  assert.match(game, /import \{ frameDue \} from '\.\/frame-cap\.js'/);
  assert.match(game, /if \(frameDue\(now, this\.drawAt, prefs\.fps\)\) \{/);
  const gate = game.slice(game.indexOf('if (frameDue(now, this.drawAt'));
  const body = gate.slice(0, gate.indexOf('this.raf = requestAnimationFrame((n) => this.frame(n));'));
  assert.match(body, /render\(this\.ctx, this\.W, this\.H, this\.scene, now/, 'the render is inside the gate');
  assert.match(body, /this\.drawAt = now;/);
  assert.doesNotMatch(body, /this\.sim\.step|sendInput|predict\(/, 'the sim and input stay outside the gate');
});

test('settings: the frame-rate card sits in Display with a handler and labels in six languages', () => {
  const from = main.indexOf("grp('screen'");
  const screen = main.slice(from, main.indexOf('</div>`', from + 10));
  assert.match(screen, /t\('fps_cap'\)[\s\S]*'data-fps'[\s\S]*t\('ui_scale'\)/, 'in Display, before UI size');
  assert.match(main, /closest\('\[data-fps\]'\)[\s\S]*\['max', '30'\]\.includes\(fp\.dataset\.fps\)/);
  for (const k of ['fps_cap', 'fps_max', 'fps_30', 'fps_d']) {
    assert.equal(i18n.split(`${k}:`).length - 1, 6, `${k} in cs, en, sk, de, pl and ru`);
  }
});
