// ?perf=1 overlay header line: fps and frame time (median gap), slow-frame count, camera jerk,
// enemy count (solo sim only) and the server round trip (co-op only). Pure: node can test it (test/perf-line.test.js).

export function perfHeader({ medMs = 0, slow = 0, total = 0, jerk = '-', ents = null, rtt = null } = {}) {
  const fps = medMs > 0 ? Math.round(1000 / medMs) : 0;
  const parts = [`${fps} fps`, `frame ${medMs.toFixed(1)} ms`, `slow ${slow}/${total}`, `camjerk ${jerk}`];
  parts.push(`ents ${ents == null ? '-' : ents}`);
  parts.push(`rtt ${rtt == null || !Number.isFinite(rtt) ? '-' : Math.round(rtt) + ' ms'}`);
  return parts.join('  ');
}
