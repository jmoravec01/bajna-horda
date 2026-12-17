// The dev pages must load in a browser: every import they use must exist in the module they import
// from, and the pages must not import the removed js/data.js.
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
  '../js/juice.js': await exportsOf('../public/js/juice.js'),
};
const has = (spec, name) => name in modules[spec];

for (const page of ['bosses', 'dungeons', 'weapons', 'juice']) {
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
}

test('the dev pages cover the sprite families the plan names', () => {
  installCanvasStub();
  assert.equal(modules['../shared/data.js'].CLASSES.length, 22, '22 heroes in the data');
  assert.equal(modules['../js/bosses.js'].BOSS_DESIGNS.length, 76, '76 bosses (wave G: morena, zmej; batch 3: dracula, kostlivy kral)');
});
