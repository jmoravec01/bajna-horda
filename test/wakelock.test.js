// Screen wake lock during a live solo run: the pure rule in wakelock.js, the lock controller with a fake
// navigator.wakeLock, and the game wiring (frame keeps it, finish and destroy release it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wantAwake, WakeLock } from '../public/js/wakelock.js';

const game = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
const live = { mode: 'single', replay: null, spectate: false, paused: false, ended: false, hidden: false };
const flush = () => new Promise((r) => setTimeout(r, 0));

function fakeNav({ fail = false } = {}) {
  const api = { requests: 0, sentinels: [] };
  api.request = () => {
    api.requests++;
    if (fail) return Promise.reject(new Error('denied'));
    const s = { released: 0, listeners: [], addEventListener(ev, fn) { this.listeners.push(fn); }, release() { this.released++; this.listeners.forEach((fn) => fn()); return Promise.resolve(); } };
    api.sentinels.push(s);
    return Promise.resolve(s);
  };
  return { wakeLock: api };
}

test('wakelock: wanted only on a live, visible, unpaused solo run', () => {
  assert.equal(wantAwake(live), true);
  assert.equal(wantAwake({ ...live, mode: 'multi' }), false, 'co-op: not held here');
  assert.equal(wantAwake({ ...live, replay: {} }), false, 'replay');
  assert.equal(wantAwake({ ...live, spectate: true }), false, 'spectator');
  assert.equal(wantAwake({ ...live, paused: true }), false, 'pause menu');
  assert.equal(wantAwake({ ...live, ended: true }), false, 'end screen');
  assert.equal(wantAwake({ ...live, hidden: true }), false, 'hidden tab');
});

test('wakelock: no API (old browser or node) is a silent no-op', () => {
  const w = new WakeLock({});
  assert.doesNotThrow(() => { w.sync(true); w.sync(false); });
  assert.equal(w.sentinel, null);
});

test('wakelock: requests once while wanted, releases when not wanted, requests again later', async () => {
  const { wakeLock: api } = fakeNav();
  const w = new WakeLock({ wakeLock: api });
  w.sync(true); w.sync(true); w.sync(true);
  assert.equal(api.requests, 1, 'one request while pending or held');
  await flush();
  assert.ok(w.sentinel, 'held after the request resolves');
  w.sync(false);
  assert.equal(api.sentinels[0].released, 1, 'released when not wanted');
  assert.equal(w.sentinel, null);
  w.sync(true); await flush();
  assert.equal(api.requests, 2, 'requested again after a release');
});

test('wakelock: a request that resolves after the run stopped is released at once', async () => {
  const { wakeLock: api } = fakeNav();
  const w = new WakeLock({ wakeLock: api });
  w.sync(true);
  w.sync(false);
  await flush();
  assert.equal(w.sentinel, null, 'not kept');
  assert.equal(api.sentinels[0].released, 1, 'released on arrival');
});

test('wakelock: a denied request leaves no lock and retries on the next sync', async () => {
  const { wakeLock: api } = fakeNav({ fail: true });
  const w = new WakeLock({ wakeLock: api });
  w.sync(true); await flush();
  assert.equal(w.sentinel, null);
  assert.equal(w.pending, false);
  w.sync(true);
  assert.equal(api.requests, 2, 'a later frame may ask again');
});

test('wakelock: a lock the browser drops (release event) is requested again', async () => {
  const { wakeLock: api } = fakeNav();
  const w = new WakeLock({ wakeLock: api });
  w.sync(true); await flush();
  api.sentinels[0].listeners.forEach((fn) => fn());   // the browser released it (tab hidden)
  assert.equal(w.sentinel, null);
  w.sync(true);
  assert.equal(api.requests, 2);
});

test('wakelock: game wiring keeps the rule each frame and releases on finish and destroy', () => {
  assert.match(game, /import \{ WakeLock, wantAwake \} from '\.\/wakelock\.js'/);
  assert.match(game, /this\.wake \|\|= new WakeLock\(navigator\)\)\.sync\(wantAwake\(/);
  assert.match(game, /ambient\(null\); this\.wake\?\.sync\(false\);/, 'finishRun releases');
  assert.match(game, /destroy\(\) \{ this\.ended = true; cancelAnimationFrame\(this\.raf\); this\.wake\?\.sync\(false\);/, 'destroy releases');
});
