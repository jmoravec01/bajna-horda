import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// the per-dungeon board endpoints (GET /api/board/<dun>); the Rust unit tests cover recording and ranks
const PORT = 19000 + Math.floor(Math.random() * 500), BASE = `http://127.0.0.1:${PORT}`;
let proc, dir;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'horde-board-'));
  const env = { ...process.env, PORT, DATA_DIR: dir, HOST: '127.0.0.1', RUN_TIME_RATIO: '0', REG_PER_HOUR: '1000', APP_ROOT: process.cwd() };
  proc = spawn('server-rs/target/release/horde-server', [], { env, stdio: 'pipe' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) return; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('server did not start');
});
after(() => { proc.kill(); rmSync(dir, { recursive: true, force: true }); });

const get = async (path, token) => {
  const r = await fetch(`${BASE}/api/${path}`, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
  return { status: r.status, j: await r.json().catch(() => ({})) };
};

test('an empty board: top is an empty list, me is null for a guest', async () => {
  const r = await get('board/s1');
  assert.equal(r.status, 200);
  assert.deepEqual(r.j, { dun: 's1', top: [], me: null });
});

test('a logged-in player with no clear yet still gets me: null', async () => {
  const reg = await fetch(`${BASE}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Board Tester', pass: 'secret1' }) });
  const { token } = await reg.json();
  const r = await get('board/m1', token);
  assert.equal(r.status, 200);
  assert.equal(r.j.dun, 'm1');
  assert.deepEqual(r.j.top, []);
  assert.equal(r.j.me, null);
});

test('unknown dungeon ids are refused, the id is cut to 8 characters before the lookup', async () => {
  assert.equal((await get('board/nope')).status, 404);
  assert.equal((await get('board/nope')).j.error, 'nodun');
  assert.equal((await get('board/s1' + 'x'.repeat(20))).status, 404);
  assert.equal((await get('board/')).status, 404);
});

test('a bad or stale token is treated as a guest, not an error', async () => {
  const r = await get('board/s1', 'not-a-real-token');
  assert.equal(r.status, 200);
  assert.equal(r.j.me, null);
});
