// Adaptive render delay for co-op snapshots: hold each snapshot back by a few jitter widths so a late packet does not freeze the picture.
export class Jitter {
  constructor() { this.ia = 50; this.jit = 0; this.delay = 0; this.tl = 0; this.last = 0; this.q = []; }
  // a snapshot arrived at `now` (ms): queue it for release at now + delay
  add(snap, now) {
    if (this.last) {
      const d = now - this.last;
      if (d < 1000) { this.jit += (Math.abs(d - this.ia) - this.jit) * 0.1; this.ia += (d - this.ia) * 0.1; }   // a pause longer than 1 s (hidden tab) is not jitter
      const want = Math.min(250, 2.5 * this.jit);
      this.delay = want > this.delay ? want : this.delay + (want - this.delay) * 0.02;   // grows at once, shrinks slowly
    }
    this.last = now;
    // release/stamp times follow a steady timeline (one interval per snapshot, pulled gently to the real arrival),
    // so network jitter does not become uneven interpolation steps
    const due = now + this.delay;
    this.tl = this.tl && Math.abs(due - this.tl) < 300 ? Math.max(now, this.tl + this.ia + (due - this.tl - this.ia) * 0.05) : due;
    this.q.push({ snap, at: this.tl });
  }
  // snapshots due at `now`, in order
  due(now) {
    const out = [];
    while (this.q.length && this.q[0].at <= now) out.push(this.q.shift());
    return out;
  }
}
