// Headless co-op bots: N accounts join one room, the host starts a run, every bot walks in a circle and
// records snapshot size/rate, RTT and drops. Usage: node tools/mp-bot.mjs [base=http://127.0.0.1:8078] [bots=4] [seconds=20] [dun=m1]
import { fileURLToPath } from 'node:url';

const api = async (base, path, body, token) => {
  const r = await fetch(`${base}/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, j: await r.json().catch(() => ({})) };
};
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const CLASSES = ['krakonos', 'perun', 'morana', 'bohatyr'];

class Bot {
  constructor(base, name, cls, token, charId) {
    Object.assign(this, { base, name, cls, token, charId, rtt: [], bytes: [], gaps: [], players: 0, last: 0, snaps: 0, closed: false, started: null, errs: [] });
  }
  connect(code) {
    return new Promise((res, rej) => {
      const url = `${this.base.replace('http', 'ws')}/ws?token=${this.token}&char=${this.charId}`;
      this.ws = new WebSocket(url); this.q = []; this.w = null;
      this.ws.onopen = () => { this.send(code ? { t: 'join', code } : { t: 'open' }); res(this); this.pt = setInterval(() => this.send({ t: 'ping', n: performance.now() }), 1000); };
      this.ws.onerror = () => rej(new Error('ws error'));
      this.ws.onclose = () => { this.closed = true; clearInterval(this.pt); clearInterval(this.mv); };
      this.ws.onmessage = (e) => {
        const raw = typeof e.data === 'string' ? e.data : '', m = JSON.parse(raw);
        if (m.t === 'pong') this.rtt.push(performance.now() - m.n);
        else if (m.t === 's') { const now = performance.now(); if (this.last) this.gaps.push(now - this.last); this.last = now; this.snaps++; this.bytes.push(raw.length); this.players = m.s.p.length; }
        else if (m.t === 'err') this.errs.push(m.code);
        else if (m.t === 'start') this.started = m;
        if (this.w && this.w.f(m)) { const w = this.w; this.w = null; w.r(m); } else if (m.t !== 's' && m.t !== 'pong') this.q.push(m);
      };
    });
  }
  send(o) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  next(f, ms = 5000) {
    const i = this.q.findIndex(f); if (i >= 0) return Promise.resolve(this.q.splice(i, 1)[0]);
    return new Promise((r, j) => { const t = setTimeout(() => j(new Error('timeout')), ms); this.w = { f, r: (m) => { clearTimeout(t); r(m); } }; });
  }
  walk(i) { let a = i; this.mv = setInterval(() => { a += 0.15; this.send({ t: 'in', dx: Math.cos(a), dy: Math.sin(a) }); if (this.snaps % 20 === 0) this.send({ t: 'pick', i: 0 }); }, 50); }
}

export async function runBots({ base = 'http://127.0.0.1:8078', bots = 4, seconds = 20, dun = 'm1' } = {}) {
  const tag = Math.random().toString(36).slice(2, 7), list = [];
  for (let i = 0; i < bots; i++) {
    const name = `bot${tag}${i}`, cls = CLASSES[i % CLASSES.length];
    const reg = (await api(base, 'register', { name, pass: 'secret1' })).j;
    if (!reg.token) throw new Error('register failed: ' + JSON.stringify(reg));
    await api(base, 'chars', { name: 'B' + i, cls }, reg.token);
    const me = await (await fetch(`${base}/api/me`, { headers: { Authorization: 'Bearer ' + reg.token } })).json();
    list.push(new Bot(base, name, cls, reg.token, me.profile.chars[0].id));
  }
  await list[0].connect(); const room = await list[0].next((m) => m.t === 'room');
  for (const b of list.slice(1)) await b.connect(room.code);
  await list[0].next((m) => m.t === 'room' && m.members.length === bots);
  if (dun !== room.dun) list[0].send({ t: 'dun', dun });
  list[0].send({ t: 'start' });
  await Promise.all(list.map((b) => b.next((m) => m.t === 'start')));
  list.forEach((b, i) => b.walk(i * 1.5));
  await new Promise((r) => setTimeout(r, seconds * 1000));
  const rows = list.map((b) => ({ bot: b.name, cls: b.cls, sees: b.players, snaps: b.snaps, closed: b.closed, errs: b.errs.join(','),
    rttP50: Math.round(pct(b.rtt, 0.5)), rttP95: Math.round(pct(b.rtt, 0.95)), bytesP50: pct(b.bytes, 0.5), bytesP95: pct(b.bytes, 0.95),
    gapP50: Math.round(pct(b.gaps, 0.5)), gapP95: Math.round(pct(b.gaps, 0.95)), gapMax: Math.round(Math.max(0, ...b.gaps)) }));
  list.forEach((b) => b.ws.close());
  return { room: room.code, dun, bots, seconds, rows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [base, bots, seconds, dun] = process.argv.slice(2);
  const r = await runBots({ base: base || undefined, bots: +bots || 4, seconds: +seconds || 20, dun: dun || 'm1' });
  console.log(`room ${r.room}, ${r.dun}, ${r.bots} bots, ${r.seconds}s`);
  console.table(r.rows);
}
