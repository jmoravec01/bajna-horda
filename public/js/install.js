// Install as an app (PWA): keeps the browser's beforeinstallprompt event until the player uses it, and says whether the
// "Install app" row should show. No DOM at load time (node can test the state machine); the window hooks attach only in a browser.

let deferred = null;     // the held beforeinstallprompt event
let listeners = [];      // callbacks run when the offer changes (the settings screen re-renders)

export function isStandalone(win = typeof window !== 'undefined' ? window : null) {
  return !!(win && win.matchMedia && win.matchMedia('(display-mode: standalone)').matches);
}

export function canInstall(standalone = isStandalone()) {
  return !!deferred && !standalone;
}

export function onInstallChange(fn) { listeners.push(fn); }

function changed() { for (const fn of listeners) fn(); }

// Browser event: hold it, do not show the native banner; the settings row triggers it.
export function offerInstall(e) {
  if (!e || typeof e.prompt !== 'function') return false;
  e.preventDefault?.();
  deferred = e;
  changed();
  return true;
}

export function installed() { deferred = null; changed(); }

// Click on the row: show the native dialog once. Returns 'accepted' | 'dismissed' | 'none'.
export async function promptInstall() {
  const e = deferred;
  if (!e) return 'none';
  deferred = null;               // a held event can be prompted only once
  changed();
  try {
    const choice = await e.prompt();
    const outcome = choice?.outcome === 'accepted' ? 'accepted' : 'dismissed';
    return outcome;
  } catch {
    return 'none';
  }
}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('beforeinstallprompt', (e) => offerInstall(e));
  window.addEventListener('appinstalled', () => installed());
}
