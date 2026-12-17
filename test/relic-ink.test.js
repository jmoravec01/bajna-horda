// Relic chip glyphs: every relic's glyph colour must reach at least 3:1 contrast on its chip (WCAG 1.4.11, graphical objects).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RELICS } from '../shared/data.js';
import { relicInk, contrast, luminance } from '../public/js/relic-ink.js';

test('black on white is 21:1 and luminance of white is 1', () => {
  assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 1e-9);
  assert.ok(Math.abs(luminance('#fff') - 1) < 1e-9);
});

test('dark relic chips get a light glyph', () => {
  assert.equal(relicInk('#2b2d42'), '#ffffff');   // vrana
  assert.equal(relicInk('#3d3d4f'), '#ffffff');   // kikimora
  assert.equal(relicInk('#6b2d5c'), '#ffffff');   // mora
});

test('light relic chips keep the dark glyph', () => {
  assert.equal(relicInk('#f2c94c'), '#111111');   // zlatovlas
  assert.equal(relicInk('#e8e8e8'), '#111111');   // keen
});

test('every relic chip reaches 3:1 with its glyph colour', () => {
  for (const r of RELICS) {
    const c = contrast(relicInk(r.col), r.col);
    assert.ok(c >= 3, `${r.id} ${r.col} ${c.toFixed(2)}`);
  }
});
