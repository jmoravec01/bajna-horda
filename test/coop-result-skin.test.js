// HD6: the co-op result share card gives my skin only to my own party entry (matched by room id, not by name).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const render = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');

test('co-op result: party entries carry a me flag from the room id and the member skin', () => {
  assert.match(main, /party: \(S\.room\?\.members \|\| \[\]\)\.map\(\(q\) => \(\{ name: q\.name, cls: q\.cls, level: q\.level, skin: q\.skin \|\| '', me: q\.id === S\.room\?\.you \}\)\)/);
});

test('share card: skin goes only to the entry flagged me, name is a fallback only', () => {
  assert.match(render, /const isMe = \(p\) => \(p\.me != null \? !!p\.me : !!char && p\.name === char\.name\);/);
  assert.match(render, /const skinFor = \(p\) => \(isMe\(p\) && char \? char\.skin \|\| '' : wornSkin\(p\.skin\)\);/);
  assert.doesNotMatch(render, /const skinFor = \(p\) => \(char && p\.name === char\.name/, 'no name-only skin match left');
});
