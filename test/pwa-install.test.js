// Install as an app (PWA): the manifest and its icons, the link in index.html, the install-offer state machine,
// and the Settings row (shown only while an offer is held, wired to the prompt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { isStandalone, canInstall, offerInstall, installed, promptInstall, onInstallChange } from '../public/js/install.js';

const pub = (p) => new URL(`../public/${p}`, import.meta.url);
const read = (p) => readFileSync(pub(p), 'utf8');
const manifest = JSON.parse(read('manifest.webmanifest'));
const index = read('index.html');
const main = read('js/main.js');
const i18n = read('js/i18n.js');

// the PNG header carries width and height in the IHDR chunk (bytes 16..24)
function pngSize(p) {
  const b = readFileSync(pub(p));
  assert.equal(b.toString('ascii', 1, 4), 'PNG', `${p} is a PNG`);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

test('manifest: standalone app, same-origin start, colours match the game', () => {
  assert.equal(manifest.name, 'Bájná horda');
  assert.equal(manifest.short_name, 'Horda');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.background_color, '#1a1426');
  assert.equal(manifest.theme_color, '#1a1426');
  assert.equal(index.includes(`content="#1a1426"`), true, 'theme-color in index.html matches');
});

test('manifest: 192 and 512 PNG icons exist at their declared sizes', () => {
  const png = manifest.icons.filter((i) => i.type === 'image/png');
  const sizes = png.map((i) => i.sizes).sort();
  assert.deepEqual(sizes, ['192x192', '512x512']);
  for (const i of png) {
    const { w, h } = pngSize(i.src);
    assert.equal(`${w}x${h}`, i.sizes, `${i.src} is ${i.sizes}`);
  }
  const svg = manifest.icons.find((i) => i.type === 'image/svg+xml');
  assert.ok(svg && existsSync(pub(svg.src)), 'svg icon exists');
});

test('index.html links the manifest and the touch icon', () => {
  assert.match(index, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(index, /<link rel="apple-touch-icon" href="icon-192\.png">/);
});

test('install state: nothing to offer until the browser hands over the event', () => {
  installed();
  assert.equal(canInstall(false), false);
  assert.equal(offerInstall({}), false, 'an event without prompt() is refused');
  assert.equal(offerInstall(null), false);
  assert.equal(canInstall(false), false);
});

test('install state: a held event is offered, hidden when standalone, cleared on appinstalled', () => {
  let prevented = false;
  const ev = { prompt: async () => ({ outcome: 'accepted' }), preventDefault: () => { prevented = true; } };
  let calls = 0;
  onInstallChange(() => { calls++; });
  assert.equal(offerInstall(ev), true);
  assert.equal(prevented, true, 'the native banner is suppressed');
  assert.equal(canInstall(false), true);
  assert.equal(canInstall(true), false, 'already installed (standalone) never offers');
  installed();
  assert.equal(canInstall(false), false, 'appinstalled clears the offer');
  assert.ok(calls >= 2, 'listeners fire on offer and on clear');
});

test('install prompt: accepted, dismissed, and a held event is used once', async () => {
  offerInstall({ prompt: async () => ({ outcome: 'accepted' }) });
  assert.equal(await promptInstall(), 'accepted');
  assert.equal(canInstall(false), false, 'the event is spent after the prompt');
  assert.equal(await promptInstall(), 'none');

  offerInstall({ prompt: async () => ({ outcome: 'dismissed' }) });
  assert.equal(await promptInstall(), 'dismissed');

  offerInstall({ prompt: async () => { throw new Error('gesture required'); } });
  assert.equal(await promptInstall(), 'none', 'a failed prompt does not throw into the UI');
});

test('isStandalone is false without a window (node)', () => {
  assert.equal(isStandalone(null), false);
  assert.equal(isStandalone({ matchMedia: () => ({ matches: true }) }), true);
  assert.equal(isStandalone({ matchMedia: () => ({ matches: false }) }), false);
});

test('Settings: the install row shows only while canInstall(), wired to the prompt', () => {
  assert.match(main, /canInstall\(\) \? card\(t\('install_app'\)/);
  assert.match(main, /data-act="install"/);
  assert.match(main, /e\.target\.closest\('\[data-act=install\]'\)[^\n]*promptInstall\(\)/);
  assert.match(main, /onInstallChange\(\(\) => \{ if \(S\.screen === 'settings'\) SCREENS\.settings\(\); \}\)/);
});

test('install strings: one each in cs, en, sk, de, pl and ru', () => {
  for (const key of ['install_app', 'install_app_d']) {
    assert.equal((i18n.match(new RegExp(`${key}: '`, 'g')) || []).length, 6, `${key} x6`);
  }
});
