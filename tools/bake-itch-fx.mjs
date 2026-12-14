// Usage: node tools/bake-itch-fx.mjs [outdir]   (default outdir: public/fx; reads ITCH or ~/work/autopilot/assets/itch/animated-fires)
// Bake the CC0 "Animated Fires" pack (Stealthix, itch.io) into half-scale indexed PNG sheets for the client: a fireball
// streak for fire-class projectiles and a small flame for burning enemies. Only the frames used are baked; the raw pack
// is read, never copied into the repo. The ice and poison balls are the same streak with a palette swap (the fire ramp's
// steps re-coloured to cyan/white and green), so the enemy and player frost and poison shots match the fireball's shape.
// Run after tools/bake-fx.mjs (that one rewrites manifest.json from scratch).
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { deflateSync, crc32 } from "node:zlib";

const SRC = process.env.ITCH || join(homedir(), "work", "autopilot", "assets", "itch", "animated-fires");
const OUT = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), "..", "public", "fx");
const FPS = 15;
const SRC_NOTE = "itch/animated-fires";

// palette swaps of the fire ramp (same nine steps, dark to light; a pixel keeps its step): frost is cyan to white, poison is green
const ICE = [[0x12, 0x2a, 0x4a], [0x1b, 0x4f, 0x7a], [0x1f, 0x7f, 0xa8], [0x2a, 0xb0, 0xd8], [0x5a, 0xd8, 0xf0], [0x8f, 0xe8, 0xff], [0xb8, 0xf4, 0xff], [0xdf, 0xfb, 0xff], [0xff, 0xff, 0xff]];
const POISON = [[0x0e, 0x2a, 0x0a], [0x17, 0x4a, 0x14], [0x22, 0x72, 0x1c], [0x33, 0x9a, 0x26], [0x4f, 0xc0, 0x32], [0x7a, 0xe0, 0x4a], [0xa6, 0xf0, 0x6a], [0xd2, 0xff, 0x9a], [0xff, 0xff, 0xff]];

// one sheet = a grid of source frames (fw x fh each, cols x rows, row-major), halved to ow x oh
const SPEC = [
  { key: "fireball", file: "Fireball_68x9.png", fw: 68, fh: 9, cols: 10, rows: 1, ow: 34, oh: 5, anchor: [17, 2], loop: true },
  { key: "burn-flame", file: "Small_Fireball_10x26.png", fw: 10, fh: 26, cols: 10, rows: 6, ow: 5, oh: 13, anchor: [2, 12], loop: true },
  { key: "ice-ball", file: "Fireball_68x9.png", fw: 68, fh: 9, cols: 10, rows: 1, ow: 34, oh: 5, anchor: [17, 2], loop: true, ramp: ICE },
  { key: "poison-ball", file: "Fireball_68x9.png", fw: 68, fh: 9, cols: 10, rows: 1, ow: 34, oh: 5, anchor: [17, 2], loop: true, ramp: POISON },
];

// ---------- PNG decode via ffmpeg (raw RGBA out) ----------
function decodeRGBA(path) {
  const b = readFileSync(path);
  if (b.toString("latin1", 1, 4) !== "PNG") throw new Error(path + " is not a PNG");
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error("ffmpeg failed on " + path + ": " + r.stderr);
  if (r.stdout.length !== w * h * 4) throw new Error("bad decode size for " + path);
  return { w, h, px: new Uint8Array(r.stdout) };
}

// ---------- downscale to ow x oh (premultiplied box filter), faint pixels dropped ----------
function shrink(frame, fw, fh, ow, oh) {
  const out = new Uint8ClampedArray(ow * oh * 4);
  for (let Y = 0; Y < oh; Y++) for (let X = 0; X < ow; X++) {
    const x0 = Math.floor((X * fw) / ow), x1 = Math.max(x0 + 1, Math.floor(((X + 1) * fw) / ow));
    const y0 = Math.floor((Y * fh) / oh), y1 = Math.max(y0 + 1, Math.floor(((Y + 1) * fh) / oh));
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * fw + x) * 4, al = frame[i + 3];
      r += frame[i] * al; g += frame[i + 1] * al; b += frame[i + 2] * al; a += al; n++;
    }
    const o = (Y * ow + X) * 4, A = a / n;
    if (A < 96) continue;                            // hard edge: a pixel is either fire or empty
    out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = 255;
  }
  return out;
}

// ---------- palette: a fixed fire ramp (the same one as bake-fx.mjs), every opaque pixel snaps to its nearest step ----------
const FIRE = [[0x4a, 0x17, 0x12], [0x8a, 0x1f, 0x17], [0xc9, 0x28, 0x1f], [0xf2, 0x56, 0x1d], [0xff, 0x8a, 0x2a], [0xff, 0xc2, 0x3d], [0xff, 0xe2, 0x6b], [0xff, 0xf3, 0xa6], [0xff, 0xff, 0xff]];
// ramp: the palette the steps are drawn in (FIRE by default; ICE and POISON swap the colours, not the steps)
function quantize(frames, ramp = FIRE) {
  const used = new Set(), indexed = frames.map((f) => {
    const out = new Uint8Array(f.length / 4);
    for (let i = 0, p = 0; i < f.length; i += 4, p++) {
      if (f[i + 3] === 0) { out[p] = 0; continue; }
      let bi = 0, bd = Infinity;
      FIRE.forEach(([r, g, b], j) => { const d = (f[i] - r) ** 2 + (f[i + 1] - g) ** 2 + (f[i + 2] - b) ** 2; if (d < bd) { bd = d; bi = j; } });
      out[p] = bi + 1; used.add(bi);
    }
    return out;
  });
  // index 0 is transparent; the ramp steps used by the sheet follow it, in ramp order
  const steps = [...used].sort((a, b) => a - b);
  const remap = new Map(steps.map((s, i) => [s, i + 1]));
  for (const out of indexed) for (let p = 0; p < out.length; p++) if (out[p]) out[p] = remap.get(out[p] - 1);
  return { pal: [[0, 0, 0, 0], ...steps.map((s) => [...ramp[s], 255])], indexed };
}

// ---------- indexed PNG, 8 bit with tRNS for alpha ----------
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}
function encodeIndexedPNG(w, h, idx, pal) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3;
  const plte = Buffer.alloc(pal.length * 3), trns = Buffer.alloc(pal.length);
  pal.forEach(([r, g, b, a], i) => { plte[i * 3] = r; plte[i * 3 + 1] = g; plte[i * 3 + 2] = b; trns[i] = a; });
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = idx[y * w + x];
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("PLTE", plte), chunk("tRNS", trns),
    chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
const manifestPath = join(OUT, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const src = {};
for (const s of SPEC) {
  const img = (src[s.file] ||= decodeRGBA(join(SRC, s.file)));
  const frames = [];
  for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
    const crop = new Uint8Array(s.fw * s.fh * 4);
    for (let y = 0; y < s.fh; y++) {
      const from = ((r * s.fh + y) * img.w + c * s.fw) * 4;
      crop.set(img.px.subarray(from, from + s.fw * 4), y * s.fw * 4);
    }
    frames.push(shrink(crop, s.fw, s.fh, s.ow, s.oh));
  }
  const q = quantize(frames, s.ramp || FIRE);
  const n = frames.length, cols = s.cols, rows = Math.ceil(n / cols);
  const SW = cols * s.ow, SH = rows * s.oh, sheet = new Uint8Array(SW * SH);
  q.indexed.forEach((f, i) => {
    const x0 = (i % cols) * s.ow, y0 = Math.floor(i / cols) * s.oh;
    for (let y = 0; y < s.oh; y++) for (let x = 0; x < s.ow; x++) sheet[(y0 + y) * SW + x0 + x] = f[y * s.ow + x];
  });
  const png = encodeIndexedPNG(SW, SH, sheet, q.pal);
  const file = `${s.key}.png`;
  writeFileSync(join(OUT, file), png);
  manifest.effects[s.key] = {
    src: SRC_NOTE, file, frame: [s.ow, s.oh], frames: n, cols, fps: FPS,
    anchor: s.anchor, loop: s.loop, duration: n / FPS, colors: q.pal.length, bytes: png.length,
  };
  console.log(`${s.key.padEnd(11)} ${s.file.padEnd(28)} frame ${s.ow}x${s.oh} x${n}  sheet ${SW}x${SH}  colours ${q.pal.length}  ${png.length} B`);
}
manifest.note = "Sprite sheets baked from pixelfx (MIT, Patch / Hugo Duprez) at half its native scale, one frame per 1/15 s. Entries with src itch/... are CC0 from itch.io (see CREDITS.txt).";
writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + "\n");
