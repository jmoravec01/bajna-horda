// Prints FNV-1a hashes of sample sprites, so the classic look can be compared between branches.
// Reads the style from process.env.HORDE_STYLE (defaults to the module default).
import { installCanvasStub } from './canvas-stub.mjs';
if (process.env.HORDE_STYLE) globalThis.HORDE_STYLE = process.env.HORDE_STYLE;
installCanvasStub();
const { heroSprite, enemySprite, armSprite, objSprite, STYLE } = await import('../public/js/sprites.js');
const { bossSprite } = await import('../public/js/bosses.js');

export const fnv = (cv) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < cv.ctx.buf.length; i++) { h ^= cv.ctx.buf[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return ('00000000' + h.toString(16)).slice(-8);
};
const SAMPLES = {
  hero: heroSprite('bohatyr', 0),
  enemy: enemySprite('slime', ['#4fc3f7', '#2a6a8a', '#fff'])[0],
  boss: bossSprite('fox')[0],
  icon: objSprite(2),
  arm: armSprite('sword3'),
};
if (process.argv[1].endsWith('sprite-hash.mjs')) {
  console.log('STYLE=' + STYLE);
  for (const [k, v] of Object.entries(SAMPLES)) console.log(`${k} ${v.width}x${v.height} ${fnv(v)}`);
}