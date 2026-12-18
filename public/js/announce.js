// Screen-reader announcements (client only): one visually hidden live region in the body, filled with a short
// sentence for level-up cards, boss spawns and run results. The text builders are pure (tested in node).
import { t } from './i18n.js';

const fmtTime = (sec) => { const s = Math.max(0, Math.floor(Number(sec) || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export { fmtTime };

export const levelUpLine = (names) => t('sr_levelup').replace('{n}', names.length).replace('{list}', names.join(', '));
export const bossLine = (k, n, name) => t('sr_boss').replace('{k}', k).replace('{n}', n).replace('{name}', name || t('boss'));
export const resultLine = (res) => t(res.cleared ? 'sr_win' : 'sr_lose').replace('{time}', fmtTime(res.time)).replace('{kills}', Number(res.kills) || 0);

// one region, created when the module loads (module scripts run after the body exists), so it survives view() re-renders
let region = null;
if (typeof document !== 'undefined' && document.body) {
  region = document.createElement('div');
  region.id = 'sr-live';
  region.className = 'sr-only';
  region.setAttribute('role', 'status');
  region.setAttribute('aria-live', 'polite');
  document.body.append(region);
}

// urgent = assertive (interrupts), else polite. The text is cleared first and set after 50 ms, so a repeated sentence is read again.
export function announce(text, urgent = false) {
  if (!region || !text) return;
  region.setAttribute('role', urgent ? 'alert' : 'status');
  region.setAttribute('aria-live', urgent ? 'assertive' : 'polite');
  region.textContent = '';
  setTimeout(() => { region.textContent = text; }, 50);
}
