import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
// the game is served under a prefix (/horde/), so an import that climbs above the site root (../../shared) works on the LAN and 404s on the public URL
test('client imports never climb above the site root', () => {
  const bad = [];
  for (const f of readdirSync(new URL('../public/js/', import.meta.url)).filter((n) => n.endsWith('.js')))
    for (const m of readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.\.\/\.\.\/[^'"]*)['"]/g)) bad.push(f + ' -> ' + m[1]);
  assert.deepEqual(bad, []);
});
