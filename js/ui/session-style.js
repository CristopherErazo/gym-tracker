// "How much time do you have today?": a planned session, shorter or longer, this time only.
import { state, livePlans, trainingLog } from '../store.js';
import { cycleStatus, currentCycle, withNewCycle } from '../logic/plans.js';
import { planStyle, TODAY_OPTIONS, SHORT, LONG } from '../logic/styles.js';
import { estimateText } from '../logic/timing.js';
import { regionLabel } from '../logic/muscles.js';
import { doneExerciseIds } from '../logic/stats.js';
import { setsText } from '../logic/optimizer.js';
import { isoLocal } from '../logic/time.js';
import { uuid } from '../logic/ids.js';
import { startSession } from '../actions.js';
import { esc, openSheet, closeSheet, $ } from './common.js';
import { sessionLabel, timing } from './cycle.js';

const NO_PAIRS = 'gt.noSupersets'; // UI state: supersets were switched off here
const NAMED = { [SHORT]: 'Short', [LONG]: 'Long' };

export function openSessionStyle(planId, sessionId) {
  const stored = livePlans().find((p) => p.id === planId);
  // When the cycle is complete, this session is the first of the next one.
  const plan = !currentCycle(stored) || cycleStatus(stored, trainingLog()).complete ? withNewCycle(stored, isoLocal()) : stored;
  const ctx = { exMap: state.exMap, stats: timing(), settings: state.settings, doneIds: doneExerciseIds(trainingLog()) };
  const nameOf = (id) => esc(state.exMap.get(id)?.name || 'Unknown exercise');
  let minutes = 0; // 0 = as planned
  let res = null;
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${esc(sessionLabel(plan, sessionId))}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack"><p><b>How much time do you have today?</b></p>
      <div class="chips" id="times"></div>
      <label class="check"><input type="checkbox" id="pairs" ${localStorage.getItem(NO_PAIRS) ? '' : 'checked'}> Use supersets to save time</label>
      <div id="style-out" aria-live="polite"></div>
      <button class="primary big" data-x="start"></button></div>`);

  const later = (c) => `<li>${nameOf(c.exerciseId)}: ${c.type === 'add' ? `${c.sets} sets` : `+${c.sets - c.from} set${c.sets - c.from === 1 ? '' : 's'}`} <span class="muted">in ${esc(sessionLabel(plan, c.sessionId))}</span></li>`;
  const block = (title, lines) => (lines.length ? `<h4 class="sug-session">${title}</h4><ul class="style-list">${lines.join('')}</ul>` : '');
  const draw = () => {
    const planned = planStyle(plan, sessionId, 0, trainingLog(), ctx);
    const shorter = minutes && minutes < planned.planned;
    res = minutes ? planStyle(plan, sessionId, minutes, trainingLog(), ctx, { supersets: $('#pairs', sheet).checked, newId: uuid }) : planned;
    const chip = (m, label) => `<button class="chip${m === minutes ? ' on' : ''}" data-min="${m}" aria-pressed="${m === minutes}">${label}</button>`;
    $('#times', sheet).innerHTML = chip(0, `As planned · ${estimateText(planned.planned * 60000)}`)
      + TODAY_OPTIONS.map((m) => chip(m, `${NAMED[m] ? `${NAMED[m]} · ` : ''}${m} min`)).join('');
    $('#pairs', sheet).closest('label').hidden = !shorter;
    const gone = res.changes.filter((c) => c.type === 'remove' || c.sets < c.from);
    const added = res.changes.filter((c) => c.type === 'add' || c.sets > c.from);
    const nothing = !res.changes.length && !res.pairs.length;
    $('#style-out', sheet).innerHTML = !minutes ? '<p class="small muted">Shorter: supersets first, then fewer sets; what you leave out moves to later sessions if the cycle needs it. Longer: adds what the cycle is still short of. Your plan stays as it is.</p>'
      : nothing ? `<p class="small muted">${shorter ? 'The session already takes about this long.' : Math.abs(res.planned - minutes) <= 5 ? 'That is about as planned.' : 'Nothing to add: the cycle already reaches its targets.'}</p>`
        : `${block('🔗 Supersets', res.pairs.map(([a, b]) => `<li>${nameOf(a.exerciseId)} + ${nameOf(b.exerciseId)}</li>`))}
          ${block('Not today', gone.map((c) => `<li>${nameOf(c.exerciseId)}${c.type === 'remove' ? '' : `: ${c.from} → ${c.sets} sets`}</li>`))}
          ${block('Added today', added.map((c) => `<li>${nameOf(c.exerciseId)}: ${c.type === 'add' ? `${c.sets} sets` : `${c.from} → ${c.sets} sets`}</li>`))}
          ${block('Moves to later sessions', res.later.map(later))}
          ${res.lost.length ? `<p class="small muted">Missing in this cycle: ${res.lost.map((l) => `${esc(regionLabel(l.region))} −${setsText(l.sets)}`).join(', ')} sets.</p>` : ''}
          ${shorter && res.minutes > minutes + 5 ? '<p class="small muted">Shorter than this would leave too little.</p>' : ''}`;
    $('[data-x="start"]', sheet).textContent = `▶ Start · ${estimateText(res.minutes * 60000)}`;
  };
  draw();
  sheet.onchange = (e) => {
    if (e.target.id !== 'pairs') return;
    if (e.target.checked) localStorage.removeItem(NO_PAIRS); else localStorage.setItem(NO_PAIRS, '1');
    draw();
  };
  sheet.onclick = async (e) => {
    const m = e.target.closest('[data-min]')?.dataset.min;
    if (m) { minutes = Number(m); draw(); return; }
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (!x) return;
    await closeSheet();
    if (x === 'start') startSession(planId, sessionId, res.bySession);
  };
}
