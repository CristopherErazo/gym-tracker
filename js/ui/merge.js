// Edit exercise → "Merge into…": two exercises that are the same one. Rules: js/logic/merges.js.
import { state, activeWorkout } from '../store.js';
import { mergeProblem, mergeWarnings, targetIdOf } from '../logic/merges.js';
import { mergeExercise, unmergeExercise, exportJson } from '../actions.js';
import { openExercisePicker } from './exercise-picker.js';
import { esc, openSheet, closeSheet, toast, safely } from './common.js';

export const mergeSection = (e) => (e.mergedInto
  ? `<div class="hint-box"><p>Merged into <b>${esc(state.exMap.get(targetIdOf(e.id, state.exMap))?.name || 'another exercise')}</b>: its past sets count there.</p><button type="button" class="block" data-x="unmerge">Undo the merge</button></div>`
  : e.archived ? '' : '<button type="button" class="block" data-x="merge">⇄ Same as another exercise? Merge…</button>');

// Changing an exercise that is open in the running workout would leave its sets under the old name.
function busy(id) {
  const w = activeWorkout();
  if (![...(w?.exercises || []), ...(w?.sets || [])].some((x) => x.exerciseId === id)) return false;
  toast('It is in the current workout. Finish that first.', 4000);
  return true;
}

// Clicks in the exercise form. Returns true when handled.
export function onMergeClick(ev, ex) {
  const x = ev.target.closest('[data-x]')?.dataset.x;
  if (x !== 'merge' && x !== 'unmerge') return false;
  if (busy(ex.id)) return true;
  if (x === 'unmerge') {
    safely(async () => {
      await unmergeExercise(ex.id);
      await closeSheet();
      toast(`${ex.name} is an exercise of its own again`);
    });
    return true;
  }
  openExercisePicker({
    like: ex, canAdd: false, about: `“${ex.name}” is the same as… Choose the one to keep.`,
    onPick: (id) => confirmMerge(ex, state.exMap.get(id)),
  });
  return true;
}

function confirmMerge(a, b) {
  const problem = mergeProblem(a, b);
  const setsOf = (id) => state.workouts.filter((w) => !w.deleted).flatMap((w) => w.sets || []).filter((s) => s.exerciseId === id).length;
  const sheet = openSheet(`<div class="sheet-head"><h3 class="grow">Merge exercises</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack"><p><b>${esc(a.name)}</b> (${setsOf(a.id)} sets) → <b>${esc(b?.name || '')}</b> (${setsOf(b?.id)} sets)</p>
    ${problem ? `<p>This doesn't work: ${esc(problem)}</p><button class="big" data-x="close">Close</button>` : `
      <ul class="tips"><li>History, progress and suggestions count both as <b>${esc(b.name)}</b>.</li><li>Your cycles use ${esc(b.name)} instead. If a session has both, their sets are added up.</li>
        <li>${esc(a.name)} disappears from the lists. Its machine setup note isn't copied${a.notes ? `: “${esc(a.notes)}”` : ''}.</li><li>Your logged sets are not changed. Undo: Settings → Exercises → Show archived.</li></ul>
      ${mergeWarnings(a, b).map((t) => `<p class="hint">⚠️ ${esc(t)}</p>`).join('')}
      <button class="block" data-x="export">💾 Export a backup first (recommended)</button>
      <button class="primary big" data-x="go">Merge</button>
      <button class="block" data-x="swap">Keep “${esc(a.name)}” instead</button>`}</div>`);
  sheet.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'export') { safely(exportJson); return; }
    if (x === 'swap') { if (!busy(b.id)) confirmMerge(b, a); return; }
    if (x === 'close') closeSheet();
    if (x === 'go') safely(async () => { await mergeExercise(a.id, b.id); await closeSheet(); toast(`✓ Merged into ${b.name}`); });
  };
}
