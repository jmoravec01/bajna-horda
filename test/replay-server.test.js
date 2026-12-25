// A solo run recorded by the server (server-rs/src/replay.rs, scene_log: seed 7, s1, a level-4 bohatyr, scripted moves
// and level-up choices, 1200 ticks). The Rust sim and the JS sim must agree on it: the replay here must end on the hash
// the server wrote, and the log must pass the .horde export check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Replayer, stateHash } from '../shared/replay.js';
import { checkHorde, openHorde, toHorde } from '../shared/replay-file.js';

const SERVER_LOG = {"v":1,"seed":7,"dun":"s1","char":{"id":1,"name":"Test","cls":"bohatyr","level":4,"xp":0,"equip":{"armor":1,"ring":1,"boots":1},"arms":{"sword1":0},"held":"sword1","talents":{},"companion":""},"mods":null,"skin":"","comp":"","ticks":1200,"hash":"3fa74d97","ev":[[0,"d",1.0,0.0],[60,"d",0.0,1.0],[120,"d",-0.6,0.8],[180,"d",0.0,0.0],[240,"d",1.0,0.0],[300,"d",-1.0,-1.0],[360,"d",1.0,0.0],[360,"r"],[360,"c",1],[420,"d",0.0,1.0],[480,"d",-0.6,0.8],[540,"d",0.0,0.0],[600,"d",1.0,0.0],[660,"d",-1.0,-1.0],[720,"d",1.0,0.0],[720,"c",2],[755,"c",0],[780,"d",0.0,1.0],[840,"d",-0.6,0.8],[900,"d",0.0,0.0],[960,"d",1.0,0.0],[1020,"d",-1.0,-1.0],[1080,"d",1.0,0.0],[1110,"r"],[1110,"c",2],[1140,"d",0.0,1.0]]};

test('a server-recorded solo log replays to the hash the server wrote', () => {
  const rp = new Replayer(SERVER_LOG);
  while (rp.next());
  assert.equal(rp.finish(), true);
  assert.equal(stateHash(rp.sim), SERVER_LOG.hash);
  assert.equal(rp.sim.tick, SERVER_LOG.ticks);
});

test('the server log passes the .horde export check and opens (replays to the same hash)', () => {
  const file = JSON.stringify(toHorde(SERVER_LOG));
  checkHorde(JSON.parse(file));
  assert.equal(openHorde(file).hash, SERVER_LOG.hash);
});
