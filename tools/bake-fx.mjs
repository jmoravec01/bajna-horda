// Usage: PIXELFX=~/work/pixelfx node tools/bake-fx.mjs [outdir]   (default outdir: public/fx)
// Bake a chosen list of pixelfx effects into half-scale indexed PNG sprite sheets for the Bajna horda client.
// Reads pixelfx (never writes to it), writes only to OUT.
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deflateSync, crc32 } from "node:zlib";


const PIXELFX = process.env.PIXELFX || join(homedir(), "work", "pixelfx");
const OUT = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), "..", "public", "fx");
const { loadEffect, renderFrames } = await import(pathToFileURL(join(PIXELFX, "tools/lib/fxlib.mjs")).href);

const GOLD = ["#3a2206", "#7a4a0c", "#b8760e", "#e8a317", "#ffd23f", "#fff0a0", "#ffffff"];
const GREEN = ["#0c1806", "#1e3a0a", "#36620e", "#5c9614", "#8cd024", "#c4f060", "#effcc0", "#ffffff"];
const FIRE = ["#4a1712", "#8a1f17", "#c9281f", "#f2561d", "#ff8a2a", "#ffc23d", "#ffe26b", "#fff3a6", "#ffffff"];
const FIRE_ACC = ["#2a0c08", "#6a1a10", "#b8381a", "#ff6a1a", "#ffc23d"];

// key = name used by the client; src = pixelfx effect id; loop/life/palette are the client's view of it
const SPEC = [
  { key: "hit", src: "impacts/hit-spark" },
  { key: "crit", src: "impacts/crit-hit" },
  { key: "club", src: "impacts/blunt-hit" },
  { key: "frost-ring", src: "ice/snowflake-burst" },
  { key: "noon-ring", src: "holy/sunburst", loop: true },
  { key: "chain", src: "lightning/zap-hit" },
  { key: "bomb", src: "explosions/plasma-explosion", options: { palette: FIRE, accent: FIRE_ACC } },
  { key: "dodge", src: "impacts/parry" },
  { key: "level-up", src: "ui/level-up", options: { text: "" } },
  { key: "gem", src: "pickups/collect-burst", options: { palette: GREEN } },
  { key: "coin", src: "pickups/collect-burst", options: { palette: GOLD } },
  { key: "heart", src: "pickups/heart-pickup", loop: true },
  { key: "magnet", src: "pickups/power-star", loop: true },
  { key: "chest", src: "pickups/chest-open" },
  { key: "poof", src: "spawn/poof" },
  { key: "revive", src: "holy/feather-burst" },
  { key: "boss-in", src: "spawn/summon-rise" },
  { key: "boss-out", src: "explosions/firework-burst", options: { palette: GOLD } },
  { key: "shrine", src: "holy/holy-pillar" },
  { key: "poison", src: "nature/toxic-puddle", loop: true },
  { key: "puddle", src: "water/ripples", loop: true },
  { key: "frost-boss", src: "ice/ice-crystal", loop: true },
  // cast flashes, one per weapon family (the client plays them for the 'f' event and the melee ring; cut short by life)
  { key: "cast-proj", src: "arcane/arcane-missiles" },
  { key: "cast-orbit", src: "arcane/arcane-orb", loop: true },
  { key: "cast-homing", src: "fire/spirit-flame", loop: true },
  { key: "cast-turret", src: "moves/pistol-shots" },
  { key: "cast-boomerang", src: "melee/spin-slash" },
  { key: "cast-melee", src: "melee/sword-slash" },
  { key: "cast-sweep", src: "melee/scythe-reap" },
  // legendary chest: a golden burst
  { key: "legend", src: "explosions/plasma-explosion", options: { palette: GOLD, accent: FIRE_ACC } },
  // new-dungeon hazards, on the objects the snapshot already carries
  { key: "wind", src: "nature/leaf-storm", loop: true },          // s12 gust (wd): swirl round the player
  { key: "gate", src: "lightning/plasma-ball", loop: true },      // s13 hell gates (gt)
  { key: "surge", src: "water/whirlpool", loop: true },           // m5 tide edge (tr)
  { key: "mark", src: "holy/halo", loop: true },                  // hunt mark (mk) on the marked player
  { key: "bog", src: "water/bubbles", loop: true },               // s10 peat pools (hz kind 2)
  // boss and elite auras: a looping glow under the enemy, one per boss theme (shared/data.js deco), a plain one for the rest
  // violet flames: the default palette is nearly black and vanishes on the dark ground
  { key: "aura-shadow", src: "shadow/shadow-flames", loop: true, options: { palette: ["#0c0414", "#2a0c44", "#4e1a7a", "#7a2ab4", "#a048e0", "#c884ff", "#e8d4ff", "#ffffff"] } },
  { key: "aura-fire", src: "status/burning", loop: true },
  { key: "aura-rage", src: "status/rage", loop: true },
  { key: "aura-frost", src: "status/frozen", loop: true },
  { key: "aura-neutral", src: "holy/blessing", loop: true },
  { key: "aura-elite", src: "holy/halo", loop: true },               // a thin ring, the cheap one for elites
  // the boss's death: a big blast and shards, one-shot (the gold burst stays: boss-out)
  { key: "boss-blast", src: "explosions/big-explosion" },
  { key: "boss-shatter", src: "spawn/shatter-death" },
  // the player's own feedback: a shield bubble on a dodge, a heal on a heart pickup, the soul rising on death
  { key: "shield", src: "holy/divine-shield", loop: true },
  { key: "heal", src: "holy/heal" },
  { key: "soul", src: "spawn/soul-rise" },
  // the result screen: confetti on a win (the achievement-style burst is level-up, baked without text)
  { key: "confetti", src: "ui/confetti" },
];

const FPS = 15;

// ---------- PNG (indexed, 8 bit, tRNS for alpha) ----------
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}
function encodeIndexedPNG(w, h, idx, pal) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const plte = Buffer.alloc(pal.length * 3), trns = Buffer.alloc(pal.length);
  pal.forEach(([r, g, b, a], i) => { plte[i * 3] = r; plte[i * 3 + 1] = g; plte[i * 3 + 2] = b; trns[i] = a; });
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = idx[y * w + x]; }
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("PLTE", plte), chunk("tRNS", trns), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// ---------- downscale 2x (premultiplied box filter), alpha floor ----------
function half(frame, w, h) {
  const W = Math.ceil(w / 2), H = Math.ceil(h / 2), out = new Uint8ClampedArray(W * H * 4);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const x = X * 2 + dx, y = Y * 2 + dy; if (x >= w || y >= h) continue;
      const i = (y * w + x) * 4, al = frame[i + 3];
      r += frame[i] * al; g += frame[i + 1] * al; b += frame[i + 2] * al; a += al;
    }
    const o = (Y * W + X) * 4, A = a / 4;
    if (A < 24 || a === 0) continue;                 // faint dust is dropped, the rest keeps its colour
    out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = Math.round(A);
  }
  return { W, H, px: out };
}

// ---------- palette: exact colours when they fit, else merge the rare ones into the nearest kept colour ----------
function quantize(frames) {
  const key = (p, i) => (p[i + 3] === 0 ? 0 : (p[i] << 24 | p[i + 1] << 16 | p[i + 2] << 8 | p[i + 3]) >>> 0);
  const count = new Map();
  for (const f of frames) for (let i = 0; i < f.px.length; i += 4) { const k = key(f.px, i); count.set(k, (count.get(k) || 0) + 1); }
  let cols = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const unpack = (k) => (k === 0 ? [0, 0, 0, 0] : [(k >>> 24) & 255, (k >>> 16) & 255, (k >>> 8) & 255, k & 255]);
  let keep = cols.slice(0, 256);
  if (cols.length > 256) {
    const kept = keep.map(unpack), near = new Map();
    const d = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 + ((a[3] - b[3]) * 2) ** 2;
    const nearest = (k) => { if (near.has(k)) return near.get(k); const c = unpack(k); let bi = 0, bd = Infinity; kept.forEach((p, i) => { const dd = d(c, p); if (dd < bd) { bd = dd; bi = i; } }); near.set(k, bi); return bi; };
    const pal = kept.map((c) => c);
    const indexOf = new Map(keep.map((k, i) => [k, i]));
    const outFrames = frames.map((f) => { const idx = new Uint8Array(f.W * f.H); for (let i = 0, p = 0; i < f.px.length; i += 4, p++) { const k = key(f.px, i); idx[p] = indexOf.has(k) ? indexOf.get(k) : nearest(k); } return { ...f, idx }; });
    return { pal, frames: outFrames };
  }
  const indexOf = new Map(keep.map((k, i) => [k, i]));
  const outFrames = frames.map((f) => { const idx = new Uint8Array(f.W * f.H); for (let i = 0, p = 0; i < f.px.length; i += 4, p++) idx[p] = indexOf.get(key(f.px, i)); return { ...f, idx }; });
  return { pal: keep.map(unpack), frames: outFrames };
}

mkdirSync(OUT, { recursive: true });
const manifest = { source: "pixelfx", license: "MIT", note: "Sprite sheets baked from pixelfx (MIT, Patch / Hugo Duprez) at half its native scale, one frame per 1/15 s.", fps: FPS, effects: {} };
for (const s of SPEC) {
  const fx = await loadEffect(s.src);
  const r = renderFrames(fx, { bg: "none", fps: FPS, options: s.options || {} });
  const [W, H] = fx.meta.size, [OX, OY] = fx.meta.origin;
  const halves = r.frames.map((f) => { const h2 = half(f.clear, r.w, r.h); return { W: h2.W, H: h2.H, px: h2.px }; });
  const fw = Math.max(...halves.map((h) => h.W)), fh = Math.max(...halves.map((h) => h.H));
  // pad every frame to the same frame box
  const padded = halves.map((h) => { const px = new Uint8ClampedArray(fw * fh * 4); for (let y = 0; y < h.H; y++) px.set(h.px.subarray(y * h.W * 4, (y + 1) * h.W * 4), y * fw * 4); return { W: fw, H: fh, px }; });
  const q = quantize(padded);
  const n = padded.length, cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt((n * fh) / fw))));
  const rows = Math.ceil(n / cols), SW = cols * fw, SH = rows * fh;
  const sheet = new Uint8Array(SW * SH);
  q.frames.forEach((f, i) => {
    const x0 = (i % cols) * fw, y0 = Math.floor(i / cols) * fh;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) sheet[(y0 + y) * SW + x0 + x] = f.idx[y * fw + x];
  });
  const file = `${s.key}.png`;
  const png = encodeIndexedPNG(SW, SH, sheet, q.pal);
  writeFileSync(join(OUT, file), png);
  manifest.effects[s.key] = {
    src: s.src, file, frame: [fw, fh], frames: n, cols, fps: FPS,
    anchor: [Math.round(OX / 2), Math.round(OY / 2)],
    loop: !!(s.loop ?? fx.meta.loop), duration: +fx.meta.duration, colors: q.pal.length, bytes: png.length,
  };
  console.log(`${s.key.padEnd(11)} ${s.src.padEnd(34)} frame ${fw}x${fh} x${n}  sheet ${SW}x${SH}  colours ${q.pal.length}  ${png.length} B`);
}
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
const total = Object.values(manifest.effects).reduce((a, e) => a + e.bytes, 0);
console.log(`total ${total} B over ${SPEC.length} sheets`);
