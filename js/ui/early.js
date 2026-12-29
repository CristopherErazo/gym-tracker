// "Already done": work of a later session that was done as an extra. The user confirms before it is taken off. Logic: js/logic/early.js.
import { state, activePlan, trainingLog } from '../store.js';
import { doneEarly, emptiedBy, withoutEarly } from '../logic/early.js';
import { currentCycle } from '../logic/plans.js';
import { editPlan } from '../actions.js';
import { esc, toast } from './common.js';
import { sessionLabel } from './cycle.js';

const KEEP = 'gt.earlyKeep'; // UI state: the user wants to do exactly this work again
const keyOf = (plan, changes) => `${plan.id}:${currentCycle(plan).n}:${changes.map((c) => `${c.sessionId}/${c.exerciseId}/${c.done}`).join()}`;

export function earlyHint(plan) {
  if (!plan || plan.id !== activePlan()?.id) return '';
  const changes = doneEarly(plan, trainingLog(), state.exMap);
  if (!changes.length || localStorage.getItem(KEEP) === keyOf(plan, changes)) return '';
  const empty = emptiedBy(plan, changes, trainingLog(), state.exMap);
  const ids = [...new Set(changes.map((c) => c.sessionId))];
  const name = (c) => `${esc(state.exMap.get(c.exerciseId)?.name || 'Unknown exercise')}${c.sets ? ` (${c.from} → ${c.sets} sets)` : ''}`;
  return `<div class="hint-box early"><p><b>Already done in this cycle.</b> Take it off the later session?</p>
    <ul class="tips">${ids.map((id) => `<li><b>${esc(sessionLabel(plan, id))}</b>: ${changes.filter((c) => c.sessionId === id).map(name).join(', ')}${empty.includes(id) ? '. Nothing is left then, so it will be skipped.' : ''}</li>`).join('')}</ul>
    <div class="grid2"><button class="primary" data-act="early-off">Take off</button><button data-act="early-keep">Keep it</button></div></div>`;
}

// Returns true when handled.
export function onEarlyClick(e, redraw = () => {}) {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act !== 'early-off' && act !== 'early-keep') return false;
  const plan = activePlan();
  const box = e.target.closest('.early');
  const changes = doneEarly(plan, trainingLog(), state.exMap);
  if (act === 'early-keep') { localStorage.setItem(KEEP, keyOf(plan, changes)); box.remove(); redraw(); return true; }
  box.remove();
  editPlan(plan.id, (p) => { Object.assign(p, withoutEarly(p, doneEarly(p, trainingLog(), state.exMap), trainingLog(), state.exMap)); })
    .then(() => toast('✓ Taken off, this cycle only. Undo: tap the session', 4000));
  return true;
}
