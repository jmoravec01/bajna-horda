// A minimal 2d-canvas stand-in so the sprite code in public/js runs under plain node (no browser).
// Every fillRect lands in a real RGBA buffer, so getImageData / putImageData (the 1px outline pass
// in sprites.js make()) behave like they do in the browser. Rotated rects are approximated, but the
// sprite factory only ever uses integer translations, which are exact.
// The client imports '../shared/data.js'; in the browser that path only exists after build-pages.sh
// copies shared/ next to js/. This resolve hook points those specifiers at the repo's shared/ so the
// real files are loaded, not a copy.
import { registerHooks } from 'node:module';
const root = new URL('../', import.meta.url);   // the repo root: tools/ and public/js/ both live under it
registerHooks({
  resolve(spec, ctx, next) {
    const m = /^(?:\.\.\/)+shared\/(.+)$/.exec(spec);
    if (m) return { url: new URL('shared/' + m[1], root).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const hex = (c) => {
  let m = /^#([0-9a-f]{3,8})$/i.exec(c);
  if (m) { const h = m[1]; const n = h.length; const s = (i) => parseInt(n === 3 ? h[i] + h[i] : h.slice(i * 2, i * 2 + 2) || 'ff', 16); return [s(0), s(1), s(2), n === 4 ? s(3) : 255]; }
  m = /^rgba?\(([^)]+)\)$/.exec(c || '');
  if (m) { const p = m[1].split(',').map((v) => parseFloat(v)); return [p[0] || 0, p[1] || 0, p[2] || 0, p.length > 3 ? Math.round(p[3] * 255) : 255]; }
  return [240, 0, 240, 255];
};
const I = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
const mul = (m, n) => ({ a: m.a * n.a + m.c * n.b, b: m.b * n.a + m.d * n.b, c: m.a * n.c + m.c * n.d, d: m.b * n.c + m.d * n.d, e: m.a * n.e + m.c * n.f + m.e, f: m.b * n.e + m.d * n.f + m.f });
const px = (m, x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];

class Canvas {
  constructor(tag) { this.tag = tag; this._w = 300; this._h = 150; this.ctx = null; }
  get width() { return this._w; }
  set width(v) { this._w = v | 0; this.ctx = new Ctx(this); }
  get height() { return this._h; }
  set height(v) { this._h = v | 0; this.ctx = new Ctx(this); }
  getContext(kind) { if (kind !== '2d') throw new Error('canvas stub: only 2d, got ' + kind); if (!this.ctx) this.ctx = new Ctx(this); return this.ctx; }
  // a PNG stand-in: the raw RGBA buffer as bytes, so callers get a real Blob (the browser encodes a PNG)
  toBlob(cb) { cb(new Blob([this.ctx.buf])); }
  // read the pixels as an ascii picture: '.' = transparent, one letter per colour (first seen first)
  ascii(blank = '.') {
    const rows = [], leg = new Map();
    for (let j = 0; j < this._h; j++) { let row = '';
      for (let i = 0; i < this._w; i++) { const o = (j * this._w + i) * 4; if (!this.ctx.buf[o + 3]) { row += blank; continue; }
        const c = '#' + [0, 1, 2].map((k) => this.ctx.buf[o + k].toString(16).padStart(2, '0')).join(''); if (!leg.has(c)) leg.set(c, 'abcdefghijklmnopqrstuvwxyz'[leg.size]); row += leg.get(c); }
      rows.push(row); }
    return rows.join('\n') + '\n' + [...leg].map(([c, l]) => l + '=' + c).join(' ');
  }
}
class Ctx {
  constructor(cv) { this.cv = cv; this.buf = new Uint8ClampedArray(cv._w * cv._h * 4); this.m = I(); this.stack = []; this.fillStyle = '#000'; this.globalAlpha = 1; this.globalCompositeOperation = 'source-over'; this.imageSmoothingEnabled = false; this.font = ''; }
  save() { this.stack.push({ m: this.m, fillStyle: this.fillStyle, globalAlpha: this.globalAlpha, font: this.font }); }   // the browser keeps the whole drawing state here, so the stub must too
  restore() { const s = this.stack.pop(); if (s) { this.m = s.m; this.fillStyle = s.fillStyle; this.globalAlpha = s.globalAlpha; this.font = s.font; } }
  translate(x, y) { this.m = mul(this.m, { a: 1, b: 0, c: 0, d: 1, e: x, f: y }); }
  rotate(r) { this.m = mul(this.m, { a: Math.cos(r), b: Math.sin(r), c: -Math.sin(r), d: Math.cos(r), e: 0, f: 0 }); }
  scale(x, y) { this.m = mul(this.m, { a: x, b: 0, c: 0, d: y, e: 0, f: 0 }); }
  put(x, y, r, g, b, a) {
    const w = this.cv._w, h = this.cv._h;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const o = ((y | 0) * w + (x | 0)) * 4, al = a / 255;
    this.buf[o] = r * al + this.buf[o] * (1 - al); this.buf[o + 1] = g * al + this.buf[o + 1] * (1 - al); this.buf[o + 2] = b * al + this.buf[o + 2] * (1 - al);
    this.buf[o + 3] = Math.min(255, this.buf[o + 3] + a);
  }
  fillRect(x, y, w, h) {
    if (typeof this.fillStyle !== 'string') return;   // shortcut: pattern fills (the ground) paint nothing here, so pixel counts stay about the sprites and effects
    const [r, g, b, a0] = hex(this.fillStyle), a = Math.round(a0 * this.globalAlpha);
    const x1 = Math.round(px(this.m, x, y)[0]), y1 = Math.round(px(this.m, x, y)[1]);
    const x2 = Math.round(px(this.m, x + w - 1, y + h - 1)[0]), y2 = Math.round(px(this.m, x + w - 1, y + h - 1)[1]);
    for (let j = Math.min(y1, y2); j <= Math.max(y1, y2); j++) for (let i = Math.min(x1, x2); i <= Math.max(x1, x2); i++) this.put(i, j, r, g, b, a);
  }
  // paths: only ellipse + fill (the HD actor shadow), filled by testing each pixel centre against the transformed ellipse
  beginPath() { this._ells = []; }
  ellipse(cx, cy, rx, ry) { (this._ells ||= []).push([cx, cy, rx, ry]); }
  fill() {
    if (typeof this.fillStyle !== 'string') return;
    const [r, g, b, a0] = hex(this.fillStyle), a = Math.round(a0 * this.globalAlpha);
    for (const [cx, cy, rx, ry] of this._ells || []) {
      const c = px(this.m, cx, cy), ex = px(this.m, cx + rx, cy), ey = px(this.m, cx, cy + ry);
      const hx = Math.hypot(ex[0] - c[0], ex[1] - c[1]), hy = Math.hypot(ey[0] - c[0], ey[1] - c[1]);
      for (let j = Math.floor(c[1] - hy); j <= Math.ceil(c[1] + hy); j++) for (let i = Math.floor(c[0] - hx); i <= Math.ceil(c[0] + hx); i++) {
        const u = (i + 0.5 - c[0]) / hx, v = (j + 0.5 - c[1]) / hy;
        if (u * u + v * v <= 1) this.put(i, j, r, g, b, a);
      }
    }
    this._ells = [];
  }
  // the browser clears to transparent black; the old fillRect(0 alpha) shortcut left the alpha channel
  // untouched, so a rebuilt offscreen layer accumulated stale pixels across redraws
  clearRect(x, y, w, h) {
    const x1 = Math.round(px(this.m, x, y)[0]), y1 = Math.round(px(this.m, x, y)[1]);
    const x2 = Math.round(px(this.m, x + w - 1, y + h - 1)[0]), y2 = Math.round(px(this.m, x + w - 1, y + h - 1)[1]);
    for (let j = Math.min(y1, y2); j <= Math.max(y1, y2); j++) for (let i = Math.min(x1, x2); i <= Math.max(x1, x2); i++) {
      if (i < 0 || j < 0 || i >= this.cv._w || j >= this.cv._h) continue;
      const o = (j * this.cv._w + i) * 4;
      this.buf[o] = this.buf[o + 1] = this.buf[o + 2] = this.buf[o + 3] = 0;
    }
  }
  getImageData(x, y, w, h) { const d = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = ((y + j) * this.cv._w + x + i) * 4, o = (j * w + i) * 4; if (x + i >= 0 && y + j >= 0 && x + i < this.cv._w && y + j < this.cv._h) for (let k = 0; k < 4; k++) d[o + k] = this.buf[s + k]; } return { data: d, width: w, height: h }; }
  putImageData(im, x, y) { for (let j = 0; j < im.height; j++) for (let i = 0; i < im.width; i++) { const o = (j * im.width + i) * 4, t = ((y + j) * this.cv._w + (x + i)) * 4; for (let k = 0; k < 4; k++) this.buf[t + k] = im.data[o + k]; } }
  drawImage(img, dx, dy, dw, dh) {
    if (!img || !img.ctx) return;
    const sw = img.width, sh = img.height, dw2 = dw || sw, dh2 = dh || sh;
    for (let j = 0; j < dh2; j++) for (let i = 0; i < dw2; i++) {
      const sx = Math.min(sw - 1, Math.floor(i * sw / dw2)), sy = Math.min(sh - 1, Math.floor(j * sh / dh2)), o = (sy * sw + sx) * 4;
      const a = Math.round(img.ctx.buf[o + 3] * this.globalAlpha); if (!a) continue;
      this.put(Math.round(px(this.m, dx + i, dy + j)[0]), Math.round(px(this.m, dx + i, dy + j)[1]), img.ctx.buf[o], img.ctx.buf[o + 1], img.ctx.buf[o + 2], a);
    }
  }
  createPattern(img) { return { size: img.width, img }; }
  // text: a fixed advance per glyph, painted as a small filled box per character (enough for tests to see
  // where text lands; the browser draws the real Jersey glyphs)
  measureText(s) { return { width: String(s).length * 6, height: 12 }; }
  fillText(s, x, y) { const t = String(s); for (let i = 0; i < t.length; i++) this.fillRect(Math.round(px(this.m, x + i * 6, y - 9)[0]), Math.round(px(this.m, x + i * 6, y - 9)[1]), 4, 9); }
}
// install the globals the sprite modules expect; returns a factory for offscreen canvases
// (installCanvasStub.all = every canvas the modules created, for pixel assertions)
export function installCanvasStub() {
  installCanvasStub.all ??= [];
  globalThis.document ??= { createElement: (tag) => { const c = new Canvas(tag); installCanvasStub.all.push(c); return c; }, addEventListener() {}, documentElement: {} };
  globalThis.window ??= globalThis;
  const factory = (w = 300, h = 150) => { const c = new Canvas('canvas'); c.width = w; c.height = h; return c; };
  factory.all = installCanvasStub.all;          // the same list, also on the returned factory
  return factory;
}
// pixels with alpha > 0
export const painted = (cv) => { let n = 0; for (let i = 3; i < cv.ctx.buf.length; i += 4) if (cv.ctx.buf[i]) n++; return n; };