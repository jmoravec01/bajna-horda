import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runBots } from '../tools/mp-bot.mjs';

const PORT = 19000 + Math.floor(Math.random() * 900), BASE = `http://127.0.0.1:${PORT}`;
let proc, dir;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'horde-mp-'));
  const env = { ...process.env, PORT, DATA_DIR: dir, HOST: '127.0.0.1', REG_PER_HOUR: '1000', APP_ROOT: process.cwd() };
  proc = spawn('server-rs/target/release/horde-server', [], { env, stdio: 'pipe' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/health')).ok) return; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('server did not start');
});
after(() => { proc.kill(); rmSync(dir, { recursive: true, force: true }); });

test('2 bots share a co-op run for 8 s: both see both, snapshots at ~10 Hz, nobody dropped', async () => {
  const r = await runBots({ base: BASE, bots: 2, seconds: 8, dun: 'm1' });
  for (const b of r.rows) {
    assert.equal(b.sees, 2, `${b.bot} sees both players`);
    assert.ok(b.snaps >= 60, `${b.bot} got ${b.snaps} snapshots`);
    assert.equal(b.closed, false);
    assert.equal(b.errs, '');
    assert.ok(b.bytesP95 < 8000, `snapshot ${b.bytesP95} bytes`);
  }
});
