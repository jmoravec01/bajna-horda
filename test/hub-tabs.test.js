// B2 (hub tab bar + class grid): the new strings exist in both languages, the home hub has the five tabs, the class screen shows the unlock hint
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
globalThis.document ??= { documentElement: {} };   // i18n.setLang writes <html lang>; there is no DOM in node
const { t, setLang } = await import('../public/js/i18n.js');
const main = read('public/js/main.js');
const css = read('public/style.css');
const KEYS = ['tab_heroes', 'tab_shop', 'tab_coop', 'unlock_hint', 'unlock_open'];

test('hub tabs: the new strings exist in cs and en', () => {
  for (const k of KEYS) {
    setLang('cs'); assert.notEqual(t(k), k, `cs lookup: ${k}`);
    setLang('en'); assert.notEqual(t(k), k, `en lookup: ${k}`);
  }
  setLang('cs');
  assert.match(t('unlock_hint'), /\{d\}.*\{c\}/);
});

test('hub tabs: the home bar has the five tabs in order Play, Heroes, Armory, Shop, Co-op', () => {
  const home = main.slice(main.indexOf('  home() {'), main.indexOf('  create() {'));
  const order = ['single', 'chars', 'arms', 'inv', 'multi'].map((g) => home.indexOf(`tab('${g}'`));
  order.forEach((i, j) => assert.ok(i > 0, `tab ${j} exists`));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(home, /tab\('inv', 'coinic'/, 'the shop tab uses the pixel coin');
});

test('hub tabs: the tab icons are defined in the stylesheet', () => {
  for (const ic of ['--ic-play', '--ic-hero', '--ic-arm', '--ic-coop']) assert.match(css, new RegExp(ic + ':\\s*url\\('), ic);
});

test('class select: the grid and the detail panel are built, a locked class shows its unlock hint', () => {
  const create = main.slice(main.indexOf('  create() {'), main.indexOf('  single() {'));
  assert.match(create, /class="cpick"/);
  assert.match(create, /unlock_hint/);
  assert.match(create, /class="card detail"/);
});
