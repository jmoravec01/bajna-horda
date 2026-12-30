import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// net.js imports ../shared (served at the site root), which Node cannot resolve: take the class from the source
const src = readFileSync(new URL('../public/js/net.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('export class Net {')).replace('export ', '').match(/^class Net \{[\s\S]*?\n\}/)[0];
class Sock { close() {} }
const Net = new Function('WebSocket', 'BASE', 'store', 'location', `${body}; return Net;`)(Sock, 'http://x/', { d: { token: 't' } }, { href: 'http://x/' });
const open = () => { const seen = []; const n = new Net({ close: () => seen.push('close'), msg: () => seen.push('msg') }); n.connect({ solo: 's1' }); return { n, ws: n.ws, seen }; };

test('a dropped connection is reported', () => {
  const { ws, seen } = open();
  ws.onclose();
  assert.deepEqual(seen, ['close']);
});

test('a connection we closed stays silent, so it cannot drop the next run', () => {
  const { n, ws, seen } = open();
  n.close();
  ws.onclose?.();                       // the browser fires it later, when the next run already has its own connection
  ws.onmessage?.({ data: '{"t":"end"}' });
  assert.deepEqual(seen, []);
});
