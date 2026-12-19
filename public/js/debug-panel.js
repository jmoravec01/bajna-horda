// Debug panel (?debug=1, local solo runs only): spawn a monster, raise the level, give a weapon, freeze and single-step.
// The logic lives in shared/debug.js; this file is the small overlay. Any use marks the run (run.dbgUsed): such a run is not saved.
import { WEAPONS, DUNGEON, BESTIARY } from '../shared/data.js';
import { spawnEnemy, setLevel, giveWeapon, inspectSim, teleportToBoss } from '../shared/debug.js';
import { t, nm } from './i18n.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// mounts the panel into the run's play screen; run = the Run (sim, push(), frozen, stepReq, dbgUsed)
export function mountDebugPanel(run) {
  const play = run.q('.play') || run.root.querySelector('.play');
  if (!play) return;
  const dun = DUNGEON[run.dun];
  const roster = dun.roster.map(([kid], i) => `<option value="${i}">${i + 1}. ${esc(nm(BESTIARY[kid] || { cs: kid, en: kid }))}</option>`).join('');
  const weapons = WEAPONS.filter((w) => !w.held).map((w) => `<option value="${esc(w.id)}">${esc(nm(w))}</option>`).join('');
  const box = document.createElement('div');
  box.className = 'dbg';
  box.innerHTML = `<button class="dbg-tog" type="button" aria-expanded="false">DBG</button>
    <div class="dbg-body" hidden>
      <p class="dbg-note">${t('dbg_note')}</p>
      <div class="dbg-row"><button type="button" data-a="freeze">${t('dbg_freeze')}</button><button type="button" data-a="step">${t('dbg_step')}</button></div>
      <div class="dbg-row"><select data-f="enemy" aria-label="${t('dbg_enemy')}">${roster}</select><button type="button" data-a="spawn">${t('dbg_spawn')}</button></div>
      <div class="dbg-row"><button type="button" data-a="lvl1">${t('dbg_lvl1')}</button><button type="button" data-a="lvl5">${t('dbg_lvl5')}</button></div>
      <div class="dbg-row"><select data-f="weapon" aria-label="${t('dbg_weapon')}">${weapons}</select><button type="button" data-a="weapon">${t('dbg_give')}</button></div>
      <div class="dbg-row"><button type="button" data-a="inspect">${t('dbg_inspect')}</button><button type="button" data-a="tpboss">${t('dbg_tpboss')}</button></div>
      <pre class="dbg-insp" hidden></pre>
      <p class="dbg-state" aria-live="polite"></p>
    </div>`;
  play.append(box);
  const tog = box.querySelector('.dbg-tog'), body = box.querySelector('.dbg-body');
  const state = box.querySelector('.dbg-state'), freezeBtn = box.querySelector('[data-a=freeze]'), stepBtn = box.querySelector('[data-a=step]');
  const me = () => run.sim.players[0];
  const refresh = () => {
    freezeBtn.textContent = run.frozen ? t('dbg_run') : t('dbg_freeze');
    stepBtn.disabled = !run.frozen;
    if (run.dbgUsed) state.textContent = t('dbg_used');
  };
  // every action except opening the panel marks the run as a debug run
  const used = () => { run.dbgUsed = true; };
  const afterSim = (ok) => { if (ok) { run.push(run.sim.snapshot(1)); } refresh(); };
  tog.addEventListener('click', () => {
    body.hidden = !body.hidden;
    tog.setAttribute('aria-expanded', String(!body.hidden));
  });
  box.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'inspect') {   // read-only: does not mark the run as a debug run
      const s = inspectSim(run.sim, 1, 6), c = s.counts, insp = box.querySelector('.dbg-insp');
      const head = `${t('dbg_ins_en')} ${c.enemies} · ${t('dbg_ins_bl')} ${c.bullets} · ${t('dbg_ins_hz')} ${c.hazards} · ${t('dbg_ins_pk')} ${c.pickups} · ${t('dbg_ins_ob')} ${c.objects}`;
      const rows = s.near.map((e) => `#${e.id} ${e.boss ? '★ ' : ''}${BESTIARY[e.kid] ? nm(BESTIARY[e.kid]) : e.kid} · ${e.hp} % · ${e.dist} px`);
      insp.textContent = [head, ...rows].join('\n');
      insp.hidden = false;
      return;
    }
    if (a === 'freeze') { used(); run.frozen = !run.frozen; run.stepReq = false; refresh(); return; }
    if (a === 'step') { if (!run.frozen) return; used(); run.stepReq = true; return; }
    if (a === 'spawn') { used(); return afterSim(spawnEnemy(run.sim, +box.querySelector('[data-f=enemy]').value)); }
    if (a === 'lvl1') { used(); return afterSim(setLevel(run.sim, 1, me().level + 1)); }
    if (a === 'lvl5') { used(); return afterSim(setLevel(run.sim, 1, me().level + 5)); }
    if (a === 'tpboss') { used(); return afterSim(teleportToBoss(run.sim, 1)); }
    if (a === 'weapon') { used(); return afterSim(giveWeapon(run.sim, 1, box.querySelector('[data-f=weapon]').value)); }
  });
  refresh();
}
