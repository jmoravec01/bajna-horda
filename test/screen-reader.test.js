// screen-reader announcements (client only): the three sentences exist in cs and en, the builders fill them, the hooks are wired.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// i18n.js sets document.documentElement.lang on setLang(); announce.js only creates its region when a body exists (none in node)
globalThis.document = { documentElement: {} };
const { t, setLang } = await import('../public/js/i18n.js');
const { levelUpLine, bossLine, resultLine, fmtTime, announce } = await import('../public/js/announce.js');

const KEYS = ['sr_levelup', 'sr_boss', 'sr_win', 'sr_lose'];
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('screen-reader strings exist in both cs and en, with the same placeholders', () => {
  for (const k of KEYS) {
    setLang('cs'); const cs = t(k);
    setLang('en'); const en = t(k);
    setLang('cs');
    assert.ok(cs && cs !== k, `${k} missing in cs`);
    assert.ok(en && en !== k, `${k} missing in en`);
    assert.equal(placeholders(en), placeholders(cs), `${k}: placeholders differ between cs and en`);
  }
});

test('level-up line names the choices, in both languages', () => {
  for (const lang of ['cs', 'en']) {
    setLang(lang);
    const s = levelUpLine(['Ostří', 'Magnet']);
    assert.match(s, /Ostří, Magnet/, lang);
    assert.match(s, /2/, `${lang}: the count is in the sentence`);
    assert.ok(!/\{\w+\}/.test(s), `${lang}: no unfilled placeholder`);
  }
  setLang('cs');
});

test('boss line carries the stage and the name', () => {
  for (const lang of ['cs', 'en']) {
    setLang(lang);
    const s = bossLine(2, 3, 'Vodník');
    assert.match(s, /2/, lang);
    assert.match(s, /3/, lang);
    assert.match(s, /Vodník/, lang);
    assert.ok(!/\{\w+\}/.test(s), `${lang}: no unfilled placeholder`);
  }
  setLang('cs');
});

test('result line: outcome, time as m:ss and kills', () => {
  for (const lang of ['cs', 'en']) {
    setLang(lang);
    const win = resultLine({ cleared: true, time: 192.7, kills: 40 });
    const lose = resultLine({ cleared: false, time: 5, kills: 0 });
    assert.match(win, /3:12/, `${lang} win time`);
    assert.match(win, /40/, `${lang} win kills`);
    assert.match(lose, /0:05/, `${lang} lose time`);
    assert.notEqual(win, lose, `${lang}: win and lose read differently`);
  }
  setLang('cs');
});

test('fmtTime: m:ss, junk becomes 0:00', () => {
  assert.equal(fmtTime(0), '0:00');
  assert.equal(fmtTime(65.9), '1:05');
  assert.equal(fmtTime(undefined), '0:00');
  assert.equal(fmtTime(-3), '0:00');
});

test('announce is a no-op without a DOM (node)', () => {
  assert.doesNotThrow(() => announce('x'));
  assert.doesNotThrow(() => announce('x', true));
});

test('hooks: boss spawn, level-up sheet and run result call the announcer', () => {
  const game = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  assert.match(game, /announce\(bossLine\(k, n, this\.bossName\), true\)/, 'boss spawn is assertive');
  assert.match(game, /announce\(levelUpLine\(/, 'level-up sheet announces the card names');
  assert.match(main, /announce\(resultLine\(res\)\)/, 'run result is announced');
  assert.match(main, /announcedRes\.has\(res\)/, 'result is read once per result object');
});

test('the live region has its CSS class', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.sr-only\s*\{[^}]*clip/, '.sr-only hides the region visually');
});
