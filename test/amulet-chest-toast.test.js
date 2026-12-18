// Amulet chest readability (sprite 13x11, lit lid, no outline) and its pickup toast (game.js case 'A').
// Debug panel: hidden while the level-up cards are open (style.css). Client only; no sim change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { pickSprite } = await import('../public/js/sprites.js');
const { AMULETS } = await import('../shared/data.js');

test('amulet chest (tier 7) is 13x11, bigger than the gold chest (9x8)', () => {
  const mint = pickSprite(7), gold = pickSprite(6);
  assert.equal(mint.lw, 13);
  assert.equal(mint.lh, 11);
  assert.ok(mint.lw * mint.lh > gold.lw * gold.lh, 'larger than the gold chest');
});

test('amulet pickup toast: a text for "found" and every amulet name in cs and en', () => {
  const src = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
  const cs = src.slice(src.indexOf('cs: {'), src.indexOf('en: {'));
  const en = src.slice(src.indexOf('en: {'), src.indexOf('export function setLang'));
  for (const part of [cs, en]) {
    assert.match(part, /amulet_got: '[^']+'/);
    for (const id of AMULETS) assert.ok(part.includes(`amulet_${id}:`), `amulet_${id}`);
  }
});

test('game.js shows the toast only to the hero who took the chest, with the amulet name', () => {
  const src = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
  const line = src.split('\n').find((l) => l.includes("case 'A':"));
  assert.ok(line, "case 'A' exists");
  assert.ok(line.includes('v[1] === this.meId'), 'only my hero');
  assert.ok(line.includes("this.toast(`${t('amulet_got')} ${t('amulet_' + snap.me.am)}`)"), 'toast text');
});

test('debug panel steps aside while the level-up sheet is open (style.css)', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.play:has\(> \.sheet\.lvlup:not\(\[hidden\]\)\) \.dbg \{[^}]*visibility: hidden/);
});
