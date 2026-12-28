// Choosing a superset partner; used for a planned session and during a workout.
import { state } from '../store.js';
import { canPair, partnerOf } from '../logic/supersets.js';
import { esc, openSheet, closeSheet, mainMusclesText } from './common.js';

const exOf = (id) => state.exMap.get(id);

// "🔗 Superset with Leg curl", or '' for a normal exercise.
export function supersetTag(items, exerciseId) {
  const p = partnerOf(items, exerciseId);
  return p ? `<div class="superset-tag small">🔗 Superset with ${esc(exOf(p.exerciseId)?.name || 'Unknown exercise')}</div>` : '';
}

// The menu entry for one exercise: start or end a superset.
export const supersetButton = (items, exerciseId) => (partnerOf(items, exerciseId)
  ? '<button class="block" data-m="unpair">🔗 End the superset</button>'
  : items.length > 1 && exOf(exerciseId) && exOf(exerciseId).measure !== 'cardio' ? '<button class="block" data-m="pair">🔗 Superset with…</button>' : '');

export function openPairPicker(items, exerciseId, onPick) {
  const ex = exOf(exerciseId);
  const list = items.filter((i) => canPair(ex, exOf(i.exerciseId)) && !partnerOf(items, i.exerciseId));
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Superset with ${esc(ex.name)}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <p class="small muted">One set of each in turns, then the rest. Only exercises for other muscles are listed, so one rests while the other works.</p>
    ${list.map((i) => `<div class="list-item" data-pick="${esc(i.exerciseId)}"><div class="grow"><div>${esc(exOf(i.exerciseId).name)}</div><div class="small muted">${esc(mainMusclesText(exOf(i.exerciseId)))}</div></div></div>`).join('')
      || '<p class="pad">No other exercise here fits. Add one for different muscles first.</p>'}`);
  sheet.onclick = async (e) => {
    const id = e.target.closest('[data-pick]')?.dataset.pick;
    if (!id && !e.target.closest('[data-x="close"]')) return;
    await closeSheet();
    if (id) onPick(id);
  };
}
