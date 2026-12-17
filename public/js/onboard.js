// First-run guide on the home hub (4 dismissible tips, shown once, re-openable from settings) and the daily-visit streak badge.
// Client only: the state lives in the same localStorage record as the prefs (store.d.onb, store.d.streak). No server call.
// The pure functions at the top are unit-tested in node; the DOM part (mountOnboarding) runs in the browser only.
import { t } from './i18n.js';

// each tip names the element it points at (null = no target, the tip is about the run itself)
export const ONB_STEPS = [
  { sel: '#cscroll', k: 'ob_1' },
  { sel: '.tabbar [data-go=single]', k: 'ob_2' },
  { sel: null, k: 'ob_3' },
  { sel: '[data-go=talents]', k: 'ob_4' },
];

// ---- onboarding state (pure) ----
export const onbStart = (o) => ({ done: !!o?.done, step: Math.min(ONB_STEPS.length - 1, Math.max(0, o?.step | 0)) });
export const onbNext = (o) => {
  const step = onbStart(o).step + 1;
  return step >= ONB_STEPS.length ? { done: true, step: 0 } : { done: false, step };
};
export const onbSkip = () => ({ done: true, step: 0 });
export const onbReset = () => ({ done: false, step: 0 });

// ---- daily-visit streak (pure): the day is the local calendar day, 'YYYY-MM-DD' ----
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function prevDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));                       // Date normalises day 0 and month/year wrap
}
// same day → unchanged; the day after the last visit → +1; a gap → restart at 1; a day before the last visit (clock moved back) → unchanged
export function touchStreak(s, key) {
  const last = typeof s?.last === 'string' ? s.last : null;
  const n = Number.isInteger(s?.n) && s.n > 0 ? s.n : 0;
  if (last === key) return { last, n: n || 1, changed: !n };
  if (last && last > key) return { last, n: n || 1, changed: false };
  const next = last === prevDay(key) ? n + 1 : 1;
  return { last: key, n: next, changed: true };
}

// ---- DOM (browser) ----
export function unmountOnboarding() {
  document.querySelectorAll('.obhl').forEach((e) => e.classList.remove('obhl'));
  document.querySelector('.obtip')?.remove();
}

// shows the current tip if the guide is not finished; called after the home hub is rendered
export function mountOnboarding(store) {
  unmountOnboarding();
  const s = onbStart(store.d.onb);
  if (s.done) return;
  const st = ONB_STEPS[s.step], last = s.step === ONB_STEPS.length - 1;
  document.querySelector(st.sel || '#none')?.classList.add('obhl');
  const el = document.createElement('div');
  el.className = 'obtip';                                   // no entrance animation: the tip is static, so reduced motion needs nothing extra
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="card"><small>${s.step + 1} / ${ONB_STEPS.length}</small><p>${t(st.k)}</p>` +
    `<div class="obrow"><button class="btn small ghost" data-ob="skip">${t('ob_skip')}</button><button class="btn small" data-ob="next">${t(last ? 'ob_done' : 'ob_next')}</button></div></div>`;
  el.onclick = (e) => {
    const b = e.target.closest?.('[data-ob]')?.dataset.ob;
    if (!b) return;
    store.d.onb = b === 'skip' ? onbSkip() : onbNext(s);
    store.save();
    unmountOnboarding();
    if (!store.d.onb.done) mountOnboarding(store);
  };
  document.body.append(el);
}
