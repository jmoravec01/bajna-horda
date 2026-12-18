// Run history of this browser (client only, pure): the last solo runs, newest first. main.js saves and shows them.

export const RUN_CAP = 20;

// the list with `entry` added first, at most `cap` rows (the oldest rows fall off)
export function addRun(list, entry, cap = RUN_CAP) {
  return [entry, ...(Array.isArray(list) ? list : [])].slice(0, cap);
}

// a saved list read back from localStorage: rows that are not what addRun wrote are dropped
export function cleanRuns(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((r) => r && typeof r.dun === 'string' && Number.isFinite(r.time) && r.time >= 0
    && typeof r.cleared === 'boolean' && Number.isFinite(r.kills) && Number.isFinite(r.at)).slice(0, RUN_CAP);
}

// the run row as the screen shows it: time as m:ss, date as local dd.mm. hh:mm
export function runRow(r) {
  const d = new Date(r.at);
  const p = (n) => String(n).padStart(2, '0');
  return {
    time: `${Math.floor(r.time / 60)}:${p(Math.floor(r.time % 60))}`,
    date: `${p(d.getDate())}.${p(d.getMonth() + 1)}. ${p(d.getHours())}:${p(d.getMinutes())}`,
    kills: Math.round(r.kills),
    cleared: r.cleared,
  };
}
