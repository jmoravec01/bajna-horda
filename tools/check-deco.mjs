// Mock canvas for testing deco painters without a browser
// Records pixel writes into a Uint8 array and validates constraints

import { readFileSync } from 'fs';
import { writeFileSync } from 'fs';
import { DUNGEONS } from '../shared/data.js';

// Read the sprites.js file and extract the deco painters
const spritesCode = readFileSync(new URL('../public/js/sprites.js', import.meta.url), 'utf8');

// Extract the deco object from the ground function: the voxel branch (a `let deco;` above the
// if) and the classic branch (a `const deco =`) both end with }[d.deco];, the voxel one first.
const decoMatch = spritesCode.match(/(?:const\s+)?deco = (\{[\s\S]*?\})\[d\.deco\];/);
if (!decoMatch) {
  console.error('Could not find deco object in sprites.js');
  process.exit(1);
}

// The voxel painters draw small stacked cubes, so extract the cube() helper they call (and the
// shade() helper that cube uses to lighten / darken a hex colour)
const shadeMatch = spritesCode.match(/const shade = (\(hex, k\) => [^;]+\);)/);
const cubeMatch = spritesCode.match(/const cube = (\(px, py, w, h, col\) => \{[\s\S]*?\n\s*\})\s*;/);
const cubeSrc = [shadeMatch && shadeMatch[0], cubeMatch && cubeMatch[0].replace(/x\./g, 'ctx.')].filter(Boolean).join('\n');

// Parse each deco painter function from the deco object string
const decoStr = decoMatch[1]
  .trim()
  .slice(1, -1) // remove outer { }
  .split(/,\s*(?=\n\s*\w+:)/);

const decoPainters = {};

for (const entry of decoStr) {
  const m = entry.match(/(\w+):\s*\(px,\s*py\)\s*=>\s*{([\s\S]*?)}\s*(?:,?\s*$)?/);
  if (m) {
    const key = m[1];
    const body = m[2].trim();
    // Create a function that takes a context as first parameter
    // Replace 'x.' with 'ctx.' in the body
    const newBody = body.replace(/x\./g, 'ctx.');
    decoPainters[key] = new Function('ctx', 'px', 'py', `${cubeSrc}\n${newBody}`);
  }
}

console.log('Deco painters found:', Object.keys(decoPainters).join(', '));

// Collect all deco IDs used by dungeons
const allDungeons = [...DUNGEONS.single, ...DUNGEONS.multi];
const usedDecoIds = new Set(allDungeons.map(d => d.deco));
console.log('Deco IDs used by dungeons:', [...usedDecoIds].join(', '));

// Check that every used deco has a painter
let allPass = true;
for (const decoId of usedDecoIds) {
  if (!decoPainters[decoId]) {
    console.error(`FAIL: Deco "${decoId}" used by a dungeon but no painter found!`);
    allPass = false;
  }
}

// Mock canvas context for testing
function createMockCanvasContext(width, height) {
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

// Test each deco painter paints >= 10 decorations onto a stub tile
const S = 128; // tile size from ground function
const results = [];

for (const decoId of usedDecoIds) {
  const painter = decoPainters[decoId];
  if (!painter) continue;

  const { ctx, pixels } = createMockCanvasContext(S, S);
  
  // Simulate the ground function's noise base (just fill base color)
  // We only care about the deco painter output
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  
  // Paint 26 decorations like the ground function does
  for (let i = 0; i < 26; i++) {
    const px = 4 + Math.floor(rnd() * (S - 10));
    const py = 4 + Math.floor(rnd() * (S - 10));
    painter(ctx, px, py);
  }

  // Count painted pixels (non-transparent)
  let painted = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      if (pixels[idx + 3] > 0) {
        painted++;
      }
    }
  }

  // Each decoration paints roughly 10-20 pixels, so 10 decorations = ~100-200 pixels
  const minPixelsFor10Decos = 80; // conservative threshold
  const pass = painted >= minPixelsFor10Decos;

  results.push({
    decoId,
    painted,
    pass,
    threshold: minPixelsFor10Decos
  });

  const status = pass ? '✓' : '✗';
  console.log(`${status} ${decoId}: painted=${painted} pixels (need >= ${minPixelsFor10Decos})`);
  
  if (!pass) {
    allPass = false;
  }
}

// Summary
console.log('\n' + (allPass ? 'ALL DECO TESTS PASSED' : 'SOME DECO TESTS FAILED'));

// Write results to file for card summary
const outPath = '/home/hermes/bajna-test/results/deco-check.txt';
const summary = [
  'Deco Validation Results',
  '=======================',
  '',
  `Deco painters found: ${Object.keys(decoPainters).join(', ')}`,
  `Deco IDs used by dungeons: ${[...usedDecoIds].join(', ')}`,
  '',
  ...results.map(r => `${r.pass ? 'PASS' : 'FAIL'} ${r.decoId}: ${r.painted} painted pixels (threshold: ${r.threshold})`),
  '',
  `Overall: ${allPass ? 'PASS' : 'FAIL'}`
].join('\n');
writeFileSync(outPath, summary);
console.log('Results written to', outPath);

process.exit(allPass ? 0 : 1);