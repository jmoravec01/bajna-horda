import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SKINS } from '../shared/data.js';
import { installCanvasStub } from '../tools/canvas-stub.mjs';

installCanvasStub();
const { heroSprite, wornSkin } = await import('../public/js/sprites.js');

// the server sends `skin` on room members and run players only when it is a known id (server-rs rooms.rs worn_skin);
// a missing key is the default look. The client accepts the same set and nothing else.
test('co-op skins: a known id passes, anything else is the default look', () => {
  for (const s of SKINS) assert.equal(wornSkin(s.id), s.id);
  for (const bad of [undefined, null, '', 'nahodny-kod', 'ZLATY', 7, {}, ['zlaty'], 'constructor', '__proto__']) {
    assert.equal(wornSkin(bad), '', String(bad));
  }
});

test('co-op skins: a team mate with a skin draws another sprite than the default look', () => {
  assert.notEqual(heroSprite('perun', 0, wornSkin('zlaty')), heroSprite('perun', 0, ''));
  assert.equal(heroSprite('perun', 0, wornSkin(undefined)), heroSprite('perun', 0, ''));
});

// wiring guards: the lobby card and the run's other players read the field the server sends
test('co-op skins: lobby cards and team mates in the run read the server field', () => {
  const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  const render = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  assert.match(main, /heroCv\(m\.cls, 3, null, wornSkin\(m\.skin\)\)/);
  assert.match(render, /e\[0\] === sc\.meId \? sc\.skin : wornSkin\(pl\.skin\)/);
});

// the HTML result list and a spectator read the same field: team rows carry each member's skin, a watcher sees player 1's skin, not their own
test('co-op skins: result list rows and the spectator camera wear the run skins', () => {
  const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /skin: q\.id === run\?\.meId \? run\.skin \|\| '' : wornSkin\(p\?\.skin\)/);
  assert.match(main, /heroCv\(q\.cls, 1, null, q\.skin \|\| ''\)/);
  assert.match(main, /skin: spec \? wornSkin\(m\.players\.find\(\(q\) => q\.id === 1\)\?\.skin\)/);
});
