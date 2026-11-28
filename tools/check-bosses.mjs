// Mock canvas for testing boss sprites without a browser
// Records pixel writes into a Uint8 array and validates constraints

import { readFileSync } from 'fs';
import { writeFileSync } from 'fs';

// Read the bosses.js file and extract ART by evaluating in a function scope
const bossesCode = readFileSync('/home/hermes/bajna-dev/public/js/bosses.js', 'utf8');

// Strip imports, exports, and helper declarations - keep only the ART object and its functions
const codeWithoutImport = bossesCode
  .replace("import { make } from './sprites.js';\n", '')
  .replace('export const BOSS_DESIGNS = Object.keys(ART);\n', '')
  .replace('export function bossSprite(id) {', 'function bossSprite(id) {')
  .replace("const K = '#111', W = '#fff';\n", '')
  .replace("const R = (x, px, py, w, h, c) => { x.fillStyle = c; x.fillRect(px, py, w, h); };\n", '')
  .replace("const E = (x, cx, cy, rx, ry, c) => { x.fillStyle = c; for (let j = -ry; j <= ry; j++) { const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / (ry * ry + 0.6)))); x.fillRect(cx - hw, cy + j, hw * 2 + 1, 1); } };\n", '')
  .replace("const T = (x, px, py, w, h, c) => { x.fillStyle = c; for (let j = 0; j < h; j++) { const ww = Math.max(1, Math.round(w * (j + 1) / h)); x.fillRect(px + ((w - ww) >> 1), py + j, ww, 1); } };\n", '')
  .replace("const eye = (x, px, py, c) => { R(x, px, py, 2, 2, c); R(x, px + 1, py, 1, 1, K); };\n", '')
  .replace("const legs = (x, xs, y, h, w, c) => xs.forEach((l) => R(x, l, y, w, h, c));\n", '')
  .replace('const ART = ', 'ART = '); // Make it global

const K = '#111', W = '#fff';
const R = (x, px, py, w, h, c) => { x.fillStyle = c; x.fillRect(px, py, w, h); };
const E = (x, cx, cy, rx, ry, c) => { x.fillStyle = c; for (let j = -ry; j <= ry; j++) { const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / (ry * ry + 0.6)))); x.fillRect(cx - hw, cy + j, hw * 2 + 1, 1); } };
const T = (x, px, py, w, h, c) => { x.fillStyle = c; for (let j = 0; j < h; j++) { const ww = Math.max(1, Math.round(w * (j + 1) / h)); x.fillRect(px + ((w - ww) >> 1), py + j, ww, 1); } };
const eye = (x, px, py, c) => { R(x, px, py, 2, 2, c); R(x, px + 1, py, 1, 1, K); };
const legs = (x, xs, y, h, w, c) => xs.forEach((l) => R(x, l, y, w, h, c));

const fn = new Function('K', 'W', 'R', 'E', 'T', 'eye', 'legs', codeWithoutImport + '\nreturn ART;');
const ART = fn(K, W, R, E, T, eye, legs);

if (!ART) {
  console.error('ART not found after eval');
  process.exit(1);
}

console.log('Testing', Object.keys(ART).length, 'boss designs...\n');

// Mock canvas that records pixel writes
function createMockCanvas(width, height) {
  const pixels = new Uint8Array(width * height * 4); // RGBA
  const ctx = {
    fillStyle: '#000',
    fillRect: (px, py, w, h) => {
      const r = parseInt(ctx.fillStyle.slice(1, 3), 16);
      const g = parseInt(ctx.fillStyle.slice(3, 5), 16);
      const b = parseInt(ctx.fillStyle.slice(5, 7), 16);
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          const x = px + dx;
          const y = py + dy;
          if (x >= 0 && x < width && y >= 0 && y < height) {
            const idx = (y * width + x) * 4;
            pixels[idx] = r;
            pixels[idx + 1] = g;
            pixels[idx + 2] = b;
            pixels[idx + 3] = 255;
          }
        }
      }
    }
  };
  return { ctx, pixels, width, height };
}

// Brightness-based ASCII dump
function asciiDump(pixels, width, height) {
  const chars = ' .:-=+*#%@';
  let out = '';
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = pixels[idx + 3];
      if (a === 0) { out += ' '; continue; }
      const r = pixels[idx], g = pixels[idx + 1], b = pixels[idx + 2];
      const brightness = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const ci = Math.min(chars.length - 1, Math.floor(brightness * chars.length));
      out += chars[ci];
    }
    out += '\n';
  }
  return out;
}

// Validation
function validateSprite(id, pixels, width, height) {
  let painted = 0;
  let minX = width, maxX = -1;
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (pixels[idx + 3] > 0) {
        painted++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }
  
  const span = maxX >= minX ? maxX - minX + 1 : 0;
  const spanPct = (span / width) * 100;
  
  return {
    id,
    painted,
    minX,
    maxX,
    span,
    spanPct,
    pass: painted >= 120 && spanPct >= 60
  };
}

const WIDTH = 32;
const HEIGHT = 26;
const results = [];
const asciiOutput = [];

for (const [id, [pal, fn]] of Object.entries(ART)) {
  const { ctx, pixels } = createMockCanvas(WIDTH, HEIGHT);
  fn(ctx, ...pal);
  
  const validation = validateSprite(id, pixels, WIDTH, HEIGHT);
  results.push(validation);
  
  const dump = asciiDump(pixels, WIDTH, HEIGHT);
  asciiOutput.push(`=== ${id} (${pal.length} colors) ===`);
  asciiOutput.push(`Painted: ${validation.painted}, Span: ${validation.span}/${WIDTH} (${validation.spanPct.toFixed(1)}%)`);
  asciiOutput.push(dump);
  asciiOutput.push('');
  
  const status = validation.pass ? '✓' : '✗';
  console.log(`${status} ${id}: painted=${validation.painted}, span=${validation.spanPct.toFixed(1)}%`);
  
  if (!validation.pass) {
    console.log(`  FAIL: painted>=120? ${validation.painted >= 120}, span>=60%? ${validation.spanPct >= 60}`);
  }
}

const allPass = results.every(r => r.pass);
console.log('\n' + (allPass ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED'));

// Write ASCII dump to file
const outPath = '/home/hermes/bajna-test/results/boss-ascii.txt';
writeFileSync(outPath, asciiOutput.join('\n'));
console.log('ASCII dump written to', outPath);

process.exit(allPass ? 0 : 1);