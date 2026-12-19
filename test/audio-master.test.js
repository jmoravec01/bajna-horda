// Master volume, the hidden-tab mute switch: the pure gain rule in audio.js, stored prefs, cs/en strings,
// and the settings row + wiring. The default output stays as before (master gain 0.8 at 100 %).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.window = {}; globalThis.document = { addEventListener() {}, hidden: false };
const { masterGain } = await import('../public/js/audio.js');
const { loadPrefs, prefs } = await import('../public/js/fx.js');

const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
const audio = readFileSync(new URL('../public/js/audio.js', import.meta.url), 'utf8');

test('masterGain: 100 % is the old fixed 0.8, muted is 0, level is clamped', () => {
  assert.equal(masterGain(false, 1), 0.8, 'default output unchanged');
  assert.equal(masterGain(false), 0.8, 'no level means 100 %');
  assert.equal(masterGain(true, 1), 0, 'muted wins');
  assert.equal(masterGain(false, 0), 0, 'zero is silent');
  assert.ok(Math.abs(masterGain(false, 0.5) - 0.4) < 1e-9, 'half is half');
  assert.equal(masterGain(false, 3), 0.8, 'above 100 % caps');
  assert.equal(masterGain(false, -1), 0, 'below 0 % caps');
  assert.equal(masterGain(false, 'x'), 0.8, 'junk falls back to 100 %');
});

test('prefs: vmaster defaults to 100 %, hideMute defaults to ON (today behaviour)', () => {
  assert.equal(prefs.vmaster, 1);
  assert.equal(prefs.hideMute, true);
});

test('loadPrefs: vmaster is clamped to 0-100 %, junk dropped; hideMute only as boolean', () => {
  assert.equal(loadPrefs({ vmaster: 2 }).vmaster, 1);
  assert.equal(loadPrefs({ vmaster: -0.5 }).vmaster, 0);
  assert.equal(loadPrefs({ vmaster: 0.4 }).vmaster, 0.4);
  assert.equal(loadPrefs({ vmaster: 'x' }).vmaster, undefined);
  assert.equal(loadPrefs({ vmaster: null }).vmaster, undefined);
  assert.equal(loadPrefs({ hideMute: false }).hideMute, false);
  assert.equal(loadPrefs({ hideMute: 'no' }).hideMute, undefined, 'strings are not booleans');
});

test('audio: setHideMute is exported and the hidden-tab handler respects it', () => {
  assert.match(audio, /export function setHideMute\(on\)/);
  assert.match(audio, /if \(hideMute && ctx && ctx\.state === 'running'\)/, 'suspend only when the switch is on');
  assert.match(audio, /export function setVolumes\(sfxV, musV, masterV = 1\)/);
});

test('settings: master slider first in the sound group, hide-on-blur switch next to it', () => {
  assert.match(main, /grp\('sound', slider\('vmaster', 'vol_master'\) \+ slider\('vsfx', 'vol_sfx'\) \+ slider\('vmus', 'vol_music'\) \+ tog\('hideMute', 'hide_mute'\)\)/);
  assert.match(main, /setVolumes\(prefs\.vsfx, prefs\.vmus, prefs\.vmaster\)/);
  assert.match(main, /setHideMute\(prefs\.hideMute\)/);
});

test('strings: cs and en for both new labels', () => {
  for (const k of ['vol_master', 'hide_mute']) {
    const hits = i18n.match(new RegExp(k + ":", 'g')) || [];
    assert.equal(hits.length, 6, k + ' in cs, en, sk, de, pl and ru');
  }
});
