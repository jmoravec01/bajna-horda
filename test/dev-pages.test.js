// The dev pages must load in a browser: every import they use must exist in the module they import
// from, the ?style= reader must run before the module imports, and the pages must not import the
// removed js/data.js. bosses.html/dungeons.html were broken (an ART import that does not exist,
// a stale ../js/data.js path) and are fixed here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');

// the exports each module really offers, keyed by the ../-relative specifier the pages use
const exportsOf = async (mod) => Object.fromEntries(Object.entries(await import(mod)).map(([k, v]) => [k, v]));
const modules = {
  '../shared/data.js': await exportsOf('../shared/data.js'),
  '../js/sprites.js': await exportsOf('../public/js/sprites.js'),
  '../js/bosses.js': await exportsOf('../public/js/bosses.js'),
  '../js/i18n.js': await exportsOf('../public/js/i18n.js'),
};
const has = (spec, name) => name in modules[spec];

for (const page of ['bosses', 'dungeons', 'weapons', 'compare']) {
  test(`dev/${page}.html only imports names the modules export`, () => {
    const html = read('public/dev/' + page + '.html');
    const imports = [...html.matchAll(/import \{([^}]+)\} from '(\.\.\/[\w./]+)'/g)];
    assert.ok(imports.length > 0, `${page}.html imports nothing`);
    for (const [, names, spec] of imports) {
      const mod = modules[spec];
      assert.ok(mod, `${page}.html imports from unknown ${spec}`);
      for (const n of names.split(',').map((s) => s.trim()).filter(Boolean))
        assert.ok(has(spec, n), `${page}.html imports ${n} from ${spec}, which does not export it`);
    }
  });

  test(`dev/${page}.html sets ?style= before the module import`, () => {
    const html = read('public/dev/' + page + '.html');
    const pos = (s) => html.indexOf(s);
    if (page === 'compare') return assert.match(html, /setStyle\('classic'\)/, 'the compare page builds classic itself, both columns');   // it drives both styles
    assert.ok(html.includes("new URLSearchParams(location.search).get('style')"), `${page}.html reads ?style=`);
    assert.ok(pos("get('style')") < pos('type="module"'), `${page}.html reads ?style= before the hoisted module imports`);
  });
}

test('the dev pages cover the sprite families the plan names', () => {
  installCanvasStub();
  const heroCount = modules['../shared/data.js'].CLASSES.length;
  assert.equal(heroCount, 12, '12 heroes in the data');
  assert.equal(modules['../js/bosses.js'].BOSS_DESIGNS.length, 30, '30 bosses');
  const compare = read('public/dev/compare.html');
  for (const [re, what] of [[/CLASSES/, '12 heroes'], [/BOSS_DESIGNS\.slice\(0, 6\)/, '6 bosses'], [/\.slice\(0, 9\)/, '9 enemies'], [/slice\(0, 3\)/, '3 ground tiles']])
    assert.match(compare, re, `compare.html covers ${what}`);
});