// Headless check of the in-run weapon icons: every one must exist, paint clearly and fit its size.
// No browser: the canvas stub in canvas-stub.mjs records every fillRect into a real pixel buffer,
// so make()/outline()/fromArt() run exactly as they do in the client.
//   node tools/check-weapons.mjs              -> checks + writes the ascii dump
//   node tools/check-weapons.mjs --no-dump    -> checks only
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { installCanvasStub, painted } from './canvas-stub.mjs';
installCanvasStub();
const { objSprite } = await import('../public/js/sprites.js');
const { WEAPONS, WEAPON_IDX } = await import('../shared/data.js');

const NEW = WEAPONS.filter((w) => WEAPON_IDX[w.id] >= 12);         // the six added in this card
const MIN_PX = 8, MIN_ART = 5, MAX_ART = 12;

const rows = [];
for (const w of WEAPONS) {
  const wix = WEAPON_IDX[w.id], s = objSprite(wix);
  assert.ok(s, `objSprite(${wix}) is missing for weapon ${w.id}`);
  const art = [s.width - 2, s.height - 2];                          // the 1px outline pad is not part of the art
  const n = painted(s);
  assert.ok(n >= MIN_PX, `${w.id} (wix ${wix}) paints only ${n} px`);
  if (wix >= 12) {                                                  // the new six are 5..12 px art
    assert.ok(art[0] >= MIN_ART && art[0] <= MAX_ART && art[1] >= MIN_ART && art[1] <= MAX_ART,
      `${w.id} (wix ${wix}) is ${art[0]}x${art[1]} px art, expected ${MIN_ART}..${MAX_ART}`);
  }
  rows.push(`${String(wix).padStart(2)} ${w.id.padEnd(11)} ${w.kind.padEnd(10)} art ${String(art[0]).padStart(2)}x${String(art[1]).padStart(2)}  painted ${String(n).padStart(3)} px${wix >= 12 ? '  <-- new' : ''}`);
}

if (!process.argv.includes('--no-dump')) {
  const out = [];
  for (const w of NEW) {
    const s = objSprite(WEAPON_IDX[w.id]);
    out.push(`# ${WEAPON_IDX[w.id]} ${w.id} / ${w.kind}  (${s.width - 2}x${s.height - 2} art)`, s.ascii(), '');
  }
  await mkdir('/home/hermes/bajna-test/results', { recursive: true });
  await writeFile('/home/hermes/bajna-test/results/weapon-ascii.txt', 'weapon icons: ascii dump of the six new in-run objects (objSprite 12..17)\nletters = colours, first seen first; "." = transparent\n\n' + out.join('\n'));
  console.log(`ascii dump: /home/hermes/bajna-test/results/weapon-ascii.txt (${NEW.length} icons)`);
}
console.log(rows.join('\n'));
console.log(`\nok: ${WEAPONS.length} icons checked (${NEW.length} new, 5..${MAX_ART} px, >= ${MIN_PX} painted px)`);