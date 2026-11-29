// Prints an FNV-1a hash of every dungeon ground tile, so the classic look can be compared between
// branches (the voxel pass may not change it). Reads the style from process.env.HORDE_STYLE.
import { installCanvasStub } from './canvas-stub.mjs';
if (process.env.HORDE_STYLE) globalThis.HORDE_STYLE = process.env.HORDE_STYLE;
installCanvasStub();
const { ground, STYLE } = await import('../public/js/sprites.js');
const { DUNGEONS } = await import('../shared/data.js');
const fnv = (cv) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < cv.ctx.buf.length; i++) { h ^= cv.ctx.buf[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return ('00000000' + h.toString(16)).slice(-8);
};
const cv = document.createElement('canvas'); cv.width = 1; cv.height = 1;
const ctx = cv.getContext('2d');
console.log('STYLE=' + STYLE);
for (const d of [...DUNGEONS.single, ...DUNGEONS.multi]) {
  const t = ground(ctx, d).img;
  console.log(`${d.id} ${t.width}x${t.height} ${fnv(t)}`);
}