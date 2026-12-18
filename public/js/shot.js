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
