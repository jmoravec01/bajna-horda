// juice.js boss intro (A4): banner timing, the kroj band, the slight darkening, skipped under reduce
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const {
  bossIntro, drawBossIntro, clearBossIntro, bossIntroActive, bossIntroDim,
  BOSS_INTRO_MS, BOSS_INTRO_DIM, clearJuice, pruneJuice,
} = await import('../public/js/juice.js');
const { ARENA } = await import('../shared/data.js');

// a flat element stand-in: enough of the DOM for banner() (fx.js) and the kroj band to record their state
const el = () => ({
  tag: '', style: {}, className: '', textContent: '', children: [],
  classList: { add() {}, remove() {}, toggle() {} },
  append(c) { this.children.push(c); },
  prepend(c) { this.children.unshift(c); },
  remove() {}, setAttribute() {},
});
// swap in a document whose querySelector returns host, run fn(host), restore
function withHost(fn) {
  const realDoc = globalThis.document, host = el();
  globalThis.document = { createElement: (t) => { const e = el(); e.tag = t; return e; }, querySelector: () => host, body: {}, hidden: false, addEventListener() {} };
  try { return fn(host); } finally { globalThis.document = realDoc; }
}

test('BOSS_INTRO_MS is the 1.2 s cinematic', () => {
  assert.equal(BOSS_INTRO_MS, 1200);
});

test('the banner is gone before the arena ring finishes growing', () => {
  assert.ok(BOSS_INTRO_MS / 1000 < ARENA.grow, `the banner (${BOSS_INTRO_MS} ms) ends before the ring grows (${ARENA.grow * 1000} ms)`);
  assert.ok(BOSS_INTRO_MS / 1000 >= 0.5, 'long enough to read');
});

test('bossIntroDim: 0 at the edges, the peak in the middle, gone at the end', () => {
  clearBossIntro();
  assert.equal(bossIntroDim(500), 0, 'nothing running: no dim');
  bossIntro('Bořivoj', 'BOSS 1/3', false, 1000);
  assert.equal(bossIntroDim(999), 0, 'not started yet');
  assert.equal(bossIntroDim(1000), 0, 'the very start: still bright');
  assert.ok(bossIntroDim(1300) > 0, 'ramps in');
  assert.equal(bossIntroDim(1600), BOSS_INTRO_DIM, 'the middle: the darkest');
  assert.ok(bossIntroDim(1900) < BOSS_INTRO_DIM, 'ramps out');
  assert.equal(bossIntroDim(2200), 0, 'the cinematic is over');
  assert.ok(BOSS_INTRO_DIM <= 0.35, 'only a slight darkening');
  clearBossIntro();
});

test('the dim never exceeds BOSS_INTRO_DIM across the window', () => {
  clearBossIntro();
  bossIntro('Bořivoj', 'BOSS 1/3', false, 1000);
  let peak = 0;
  for (let a = 0; a <= BOSS_INTRO_MS; a += 50) peak = Math.max(peak, bossIntroDim(1000 + a));
  assert.equal(peak, BOSS_INTRO_DIM, `peak ${peak} is the constant cap`);
  clearBossIntro();
});

test('the boss-intro banner runs 1.2 s and carries the boss name with the kroj band', () => {
  clearBossIntro();
  withHost((host) => {
    const before = host.children.length;
    const b = bossIntro('Bořivoj', 'BOSS 1/3', false, 1000);
    assert.ok(host.children.includes(b), 'the banner lands on the play field host');
    assert.equal(host.children.length, before + 1, 'one banner element, no extra overlay');
    assert.equal(b.className, 'bossintro', 'reuses the fx.js banner class: parked at 24% from the top, above the centred player');
    assert.equal(b.style.animationDuration, BOSS_INTRO_MS + 'ms', 'the banner animation runs 1.2 s');
    assert.ok(!b.style.inset && !b.style.position, 'no inline placement over the play field');
    const band = b.children[0];
    assert.equal(band.tag, 'div', 'the kroj band is a DOM element made in juice.js');
    assert.equal(band.style.backgroundImage, 'var(--kroj)', 'the band wears the kroj cross-stitch from style.css');
    assert.equal(band.style.backgroundSize, '16px 8px');
    assert.equal(band.style.backgroundRepeat, 'repeat-x');
    assert.equal(b.children[1].tag, 'small');
    assert.equal(b.children[1].textContent, 'BOSS 1/3');
    assert.equal(b.children[2].tag, 'b');
    assert.equal(b.children[2].textContent, 'Bořivoj');
    assert.ok(bossIntroActive(), 'the cinematic is running');
  });
  clearBossIntro();
});

test('a banner without a stage line shows the name alone', () => {
  clearBossIntro();
  withHost((host) => {
    const b = bossIntro('Svetozor', '', false, 1000);
    assert.equal(b.children.length, 2, 'the band and the name, no empty small line');
    assert.equal(b.children[1].tag, 'b');
    assert.equal(b.children[1].textContent, 'Svetozor');
  });
  clearBossIntro();
});

test('the banner and the darkening are skipped under reduced motion', () => {
  clearBossIntro();
  withHost((host) => {
    const before = host.children.length;
    assert.equal(bossIntro('Bořivoj', 'BOSS 1/3', true, 1000), null, 'no banner under reduce');
    assert.equal(host.children.length, before, 'nothing lands on the play field');
    const cv = mk(64, 48), ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.globalAlpha = 1; ctx.fillRect(0, 0, 64, 48);
    drawBossIntro(ctx, 64, 48, 1600, { reduce: true });
    assert.equal(cv.ctx.buf[0], 255, 'the screen stays bright');
  });
  assert.equal(bossIntroActive(), false, 'no cinematic under reduce');
});

test('drawBossIntro darkens the whole screen slightly, evenly, and only during the cinematic', () => {
  clearBossIntro();
  const cv = mk(64, 48), ctx = cv.getContext('2d');
  const white = () => { ctx.fillStyle = '#fff'; ctx.globalAlpha = 1; ctx.fillRect(0, 0, 64, 48); };
  white();
  drawBossIntro(ctx, 64, 48, 500);                       // nothing running: nothing drawn
  assert.equal(cv.ctx.buf[0], 255);
  bossIntro('Bořivoj', 'BOSS 1/3', false, 1000);
  white();
  drawBossIntro(ctx, 64, 48, 1000);                      // the very start: still bright
  assert.equal(cv.ctx.buf[0], 255, 'no dim on the first frame');
  white();
  drawBossIntro(ctx, 64, 48, 1600);                      // the middle: the darkest
  const mid = cv.ctx.buf[0];
  assert.ok(mid > 140 && mid < 210, `white dimmed to ${mid}: a slight darkening`);
  assert.equal(cv.ctx.buf[(47 * 64 + 63) * 4], mid, 'the corner dims like the middle');
  white();
  drawBossIntro(ctx, 64, 48, 2300);                      // after 1.2 s: the cinematic is over
  assert.equal(cv.ctx.buf[0], 255);
  clearBossIntro();
});

test('drawBossIntro is off while the tab is hidden', () => {
  clearBossIntro();
  bossIntro('Bořivoj', 'BOSS 1/3', false, 1000);
  const cv = mk(64, 48), ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.globalAlpha = 1; ctx.fillRect(0, 0, 64, 48);
  globalThis.document.hidden = true;
  try {
    drawBossIntro(ctx, 64, 48, 1600, { reduce: false });
  } finally { globalThis.document.hidden = false; }
  assert.equal(cv.ctx.buf[0], 255, 'no dimming on a hidden tab');
  clearBossIntro();
});

test('a new boss spawn restarts the 1.2 s window', () => {
  clearBossIntro();
  bossIntro('Bořivoj', 'BOSS 1/3', false, 1000);
  bossIntro('Svetozor', 'BOSS 2/3', false, 1500);        // the next stage boss: the cinematic restarts
  assert.equal(bossIntroDim(1400), 0, 'the first one is cut short');
  assert.equal(bossIntroDim(2100), BOSS_INTRO_DIM, 'a full 1.2 s from the newest spawn');
  clearBossIntro();
});

test('pruneJuice and clearJuice drop the finished cinematic', () => {
  clearBossIntro();
  bossIntro('Bořivoj', '', false, 1000);
  pruneJuice(1500);
  assert.ok(bossIntroActive(), 'still running at 500 ms');
  pruneJuice(2300);
  assert.equal(bossIntroActive(), false, 'pruned after 1.2 s');
  bossIntro('Bořivoj', '', false, 1000);
  clearJuice();
  assert.equal(bossIntroActive(), false, 'clearJuice drops it too');
});

test('a stage boss spawn plays the cinematic through Run.events (the game.js hook)', async () => {
  const { Run } = await import('../public/js/game.js');
  const { DUNGEON } = await import('../shared/data.js');
  clearBossIntro();
  clearJuice();
  const realDoc = globalThis.document, host = el();
  globalThis.document = { createElement: (t) => { const e = el(); e.tag = t; return e; }, querySelector: () => host, body: {}, hidden: false, addEventListener() {} };
  try {
    const run = Object.create(Run.prototype);
    Object.assign(run, { dunData: DUNGEON['s1'], meId: 1, bossKills: 0, scene: { fx: [] }, callAt: {}, toast() {} });
    run.events({ v: [['B', 1]], e: [[9, 6, 40, 40, 100, 0]], p: [[1, 100, 100]], me: {} });
    const banners = host.children.filter((c) => String(c.className).includes('bossintro'));
    const mine = banners.find((c) => c.children.some((k) => k.style && k.style.backgroundImage === 'var(--kroj)'));
    assert.ok(mine, 'the boss-intro banner with the kroj band shows on the boss entry');
    assert.ok(mine.children.some((c) => c.tag === 'b' && c.textContent === DUNGEON['s1'].boss.names[0]), 'the boss name is on the banner');
    assert.equal(mine.style.animationDuration, '1200ms', 'the banner runs 1.2 s');
  } finally {
    globalThis.document = realDoc;
    clearBossIntro();
    clearJuice();
  }
});