// Keep the screen on during a live solo run (Screen Wake Lock API), client only. No DOM at load time, so node can test it.
// The lock is held only while the run is live and visible: pause, the end screen, a hidden tab and co-op or replays release it.
// Browsers drop the lock when the tab is hidden, so the caller re-syncs on every frame and it is requested again on return.

export function wantAwake(ctx) {
  return ctx.mode === 'single' && !ctx.replay && !ctx.spectate && !ctx.paused && !ctx.ended && ctx.hidden !== true;
}

export class WakeLock {
  constructor(nav) { this.api = nav?.wakeLock || null; this.sentinel = null; this.pending = false; }

  // asks for the lock when wanted and not held; releases it when not wanted. Failures (no permission, low battery) are silent.
  sync(want) {
    if (!this.api) return;
    this.wanted = !!want;
    if (want && !this.sentinel && !this.pending) {
      this.pending = true;
      this.api.request('screen').then((s) => {
        this.pending = false;
        if (!this.wanted) { s.release?.().catch(() => {}); return; }   // pause or end came while the request was in flight
        this.sentinel = s;
        s.addEventListener?.('release', () => { if (this.sentinel === s) this.sentinel = null; });
      }, () => { this.pending = false; });
    } else if (!want && this.sentinel) {
      const s = this.sentinel;
      this.sentinel = null;
      s.release().catch(() => {});
    }
  }
}
