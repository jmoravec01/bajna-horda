import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// a CSP source 'https://host/horde' (no slash) matches only that exact URL, so every API call from the Pages copy was blocked
test('Pages build: connect-src lets the client call anything under the API path', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'pg-')), 'site');
  execFileSync('sh', ['tools/build-pages.sh', 'https://example.com/horde/', out], { stdio: 'pipe' });
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(readFileSync(join(out, 'index.html'), 'utf8'))[1];
  const src = /connect-src ([^;]+)/.exec(csp)[1].split(' ');
  assert.ok(src.includes('https://example.com/horde/'), src.join(' '));
  assert.ok(src.includes('wss://example.com'));
});
