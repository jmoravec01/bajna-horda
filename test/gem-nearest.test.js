// Co-op: a gem that is already pulled flies to the nearest hero, not to the first one alive (mirrored by a Rust test in server-rs/src/sim.rs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';

const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });

test('a pulled gem flies to the nearest hero, not the first alive one', () => {
  const sim = new Sim({ seed: 9, dungeonId: 'm1', players: [scene(), scene()] });
  const [a, b] = sim.players;
  a.x = 0; a.y = 0; b.x = 400; b.y = 0;
  sim.picks = [{ id: 99999, tier: 0, x: 380, y: 0, v: 1, mag: true }];
  sim.updatePicks([a, b]);
  assert.ok(sim.picks.length === 0 || sim.picks[0].x > 380, 'gem moved towards hero 2');
});
