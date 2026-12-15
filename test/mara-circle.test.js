import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// the client draws mara's drain circle at the radius the sim uses (60 px = sqrt(3600))
test('mara: the drain circle is drawn on the ground at the sim radius (60 px)', () => {
  const render = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  const sim = readFileSync(new URL('../shared/sim.js', import.meta.url), 'utf8');
  assert.match(render, /arch === 'mara'\) \{ disc\(ctx, px, py, 60,/);
  assert.match(sim, /\(p\.x - e\.x\) \* \(p\.x - e\.x\) \+ \(p\.y - e\.y\) \* \(p\.y - e\.y\) < 3600\) p\.xp = Math\.max\(0, p\.xp - DT\)/);
  assert.equal(60 * 60, 3600);
});
