// Screenshot of the game canvas (world and sprites; the HUD is DOM and is not part of the picture).
// No DOM at load time: the file name is pure and testable under node; saveCanvas runs in the browser only.

const two = (n) => String(n).padStart(2, '0');

// horda-<dungeon>-YYYYMMDD-HHMMSS.png in local time; the dungeon id is cut to [a-z0-9_-]
export function shotName(dun, date = new Date()) {
  const safe = String(dun ?? '').replace(/[^a-z0-9_-]/gi, '') || 'run';
  const d = `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}`;
  const t = `${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
  return `horda-${safe}-${d}-${t}.png`;
}

// PNG of the canvas, downloaded under `name`; resolves with the name, rejects if the canvas cannot be encoded
export function saveCanvas(canvas, name) {
  return new Promise((ok, bad) => {
    if (!canvas?.toBlob) return bad(new Error('no canvas'));
    canvas.toBlob((blob) => {
      if (!blob) return bad(new Error('empty canvas'));
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      ok(name);
    }, 'image/png');
  });
}

// one line of run facts for the picture's bottom band: level, hp, kills, coins, time (labels from i18n)
export function hudLine(h, labels) {
  const hp = `♥ ${Math.max(0, Math.round(h.hp || 0))}/${Math.max(0, Math.round(h.maxHp || 0))}`;
  return [`${labels.lv} ${h.lv ?? 0}`, hp, `${labels.kills} ${h.kills ?? 0}`, `${h.coins ?? 0} ◆`, h.time].join('  ·  ');
}

// a copy of the canvas with a dark band under the world and `line` written in it (the HUD is DOM, so it is drawn here).
// The font shrinks until the line fits the width. Browser only.
export function composeShot(src, line) {
  const band = Math.max(24, Math.round(src.height * 0.08)), out = document.createElement('canvas');
  out.width = src.width; out.height = src.height + band;
  const x = out.getContext('2d');
  x.drawImage(src, 0, 0);
  x.fillStyle = 'rgba(0,0,0,0.78)'; x.fillRect(0, src.height, out.width, band);
  const pad = Math.round(band * 0.4), max = out.width - pad * 2;
  let px = Math.round(band * 0.5);
  x.font = `bold ${px}px sans-serif`;
  while (px > 8 && x.measureText(line).width > max) { px--; x.font = `bold ${px}px sans-serif`; }
  x.fillStyle = '#fff'; x.textBaseline = 'middle';
  x.fillText(line, pad, src.height + band / 2);
  return out;
}
