// WCAG contrast ratio tool (POLISH-PLAN.md A1): prints, for every dungeon, the ground average
// and the contrast ratio of the outline colours (bullet ring, hazard ring) against it.
// Run as a script for a table; the readability test imports the functions.
import { installCanvasStub } from './canvas-stub.mjs';
const mk = installCanvasStub();
const { DUNGEONS } = await import('../shared/data.js');
const { ground } = await import('../public/js/sprites.js');

const lin = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const lum = (rgb01) => 0.2126 * lin(rgb01[0]) + 0.7152 * lin(rgb01[1]) + 0.0722 * lin(rgb01[2]);
// WCAG contrast ratio of a hex colour against a ground average given as RGB 0..1
export const contrast = (hexA, rgbArray01) => {
  const h = hexA.slice(1).match(/../g).map((x) => parseInt(x, 16) / 255);
  const [l1, l2] = [lum(h), lum(rgbArray01)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
};
// the real rendered tile average of one dungeon, as RGB 0..1
export const groundAvg = (dungeon) => {
  const cv = ground(mk(1, 1).getContext('2d'), dungeon).img;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < cv.ctx.buf.length; i += 4) { r += cv.ctx.buf[i]; g += cv.ctx.buf[i + 1]; b += cv.ctx.buf[i + 2]; }
  const n = cv.width * cv.height * 255;
  return [r / n, g / n, b / n];
};
const hex = (c) => '#' + c.map((v) => Math.min(255, Math.max(0, Math.round(v * 255))).toString(16).padStart(2, '0')).join('');
const OUTLINES = ['#ffffff'];   // the bullet ring (A2) and the outer hazard ring (A3)

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = [...DUNGEONS.single, ...DUNGEONS.multi].map((d) => {
    const a = groundAvg(d);
    return { id: d.id, avg: hex(a), ratios: OUTLINES.map((c) => [c, contrast(c, a)]) };
  });
  const cw = (s, n) => String(s).padEnd(n);
  console.log(cw('dungeon', 8) + cw('ground avg', 12) + OUTLINES.map((c) => cw('ratio ' + c, 14)).join(''));
  for (const r of rows)
    console.log(cw(r.id, 8) + cw(r.avg, 12) + r.ratios.map(([, v]) => cw(v.toFixed(2) + (v >= 3 ? '' : ' !!'), 14)).join(''));
  const bad = rows.flatMap((r) => r.ratios.filter(([, v]) => v < 3));
  console.log(bad.length ? `FAIL: ${bad.length} outline colour(s) below 3.0` : 'OK: every outline colour >= 3.0 on all 10 dungeons');
  process.exit(bad.length ? 1 : 0);
}