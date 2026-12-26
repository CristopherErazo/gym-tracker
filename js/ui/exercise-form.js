// Quick-add / edit exercise sheet. Library entries: only the note and archived flag can change.
import { state, save } from '../store.js';
import { MUSCLES, EXERCISE_TYPES } from '../logic/constants.js';
import { uuid } from '../logic/ids.js';
import { isPerHand } from '../logic/units.js';
import { esc, muscleLabel, typeLabel, openSheet, closeSheet, toast, safely, $, $$ } from './common.js';

export function openExerciseForm({ exercise = null, presetMuscle = '', onSaved = null } = {}) {
  const isLib = exercise?.source === 'library';
  const e = exercise || { name: '', type: 'machine', primaryMuscles: presetMuscle ? [presetMuscle] : [], secondaryMuscles: [], notes: '' };
  const chip = (group, value, on, label) =>
    `<button type="button" class="chip${on ? ' on' : ''}" data-group="${group}" data-value="${value}">${esc(label)}</button>`;

  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${exercise ? (isLib ? esc(e.name) : 'Edit exercise') : 'New exercise'}</h3>
      <button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <form class="stack" novalidate>
      ${isLib ? `<p class="muted small">Library exercise: name and muscles are fixed. You can choose kg or lb, per hand, save the machine setup (e.g. seat setting) or archive it.</p>` : `
      <div><label>Name</label><input name="name" required value="${esc(e.name)}" placeholder="e.g. Hack squat" autocomplete="off"></div>
      <div><label>Type</label><div class="chips">${EXERCISE_TYPES.map((t) => chip('type', t, e.type === t, typeLabel(t))).join('')}</div></div>
      <div><label>Main muscles</label><div class="chips">${MUSCLES.map((m) => chip('primary', m, e.primaryMuscles.includes(m), muscleLabel(m))).join('')}</div></div>
      <details ${e.secondaryMuscles?.length ? 'open' : ''}><summary class="muted">Secondary muscles (optional)</summary>
        <div class="chips" style="margin-top:8px">${MUSCLES.map((m) => chip('secondary', m, (e.secondaryMuscles || []).includes(m), muscleLabel(m))).join('')}</div></details>
      <details ${e.measure === 'time' || e.measure === 'cardio' || e.assisted ? 'open' : ''}><summary class="muted">More options</summary>
        <label class="check"><input type="checkbox" name="timed" ${e.measure === 'time' ? 'checked' : ''}> Timed (log seconds, e.g. plank)</label>
        <label class="check"><input type="checkbox" name="cardio" ${e.measure === 'cardio' ? 'checked' : ''}> Cardio (log time, distance, speed, incline, calories, heart rate)</label>
        <label class="check"><input type="checkbox" name="assisted" ${e.assisted ? 'checked' : ''}> Assisted machine (you enter the assistance; less = stronger)</label>
      </details>`}
      <label class="check"><input type="checkbox" name="perSide" ${isPerHand(e) ? 'checked' : ''}> Weight is per hand / per side (dumbbells, two-stack cable fly…)</label>
      <div><label>Weight unit (what the machine or dumbbells are labeled in)</label><div class="chips">${['kg', 'lb'].map((u) => chip('unit', u, (e.unit === 'lb' ? 'lb' : 'kg') === u, u)).join('')}</div></div>
      <div><label>📌 Machine setup, remembered for next time (e.g. seat 4, pin on 3rd hole)</label><input name="notes" value="${esc(e.notes || '')}" autocomplete="off"></div>
      ${exercise ? `<label class="check"><input type="checkbox" name="archived" ${e.archived ? 'checked' : ''}> Archived (hidden from the add list; history is kept)</label>` : ''}
      <button class="go big" type="submit">${exercise ? 'Save' : 'Add exercise'}</button>
    </form>`);

  sheet.onclick = (ev) => {
    const c = ev.target.closest('.chip');
    if (c) {
      if (c.dataset.group === 'type' || c.dataset.group === 'unit') $$(`.chip[data-group="${c.dataset.group}"]`, sheet).forEach((x) => x.classList.toggle('on', x === c));
      else c.classList.toggle('on');
    }
    if (ev.target.closest('[data-x="close"]')) closeSheet();
  };

  $('form', sheet).onsubmit = (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const picked = (g) => $$(`.chip.on[data-group="${g}"]`, sheet).map((x) => x.dataset.value);
    safely(async () => {
      let rec;
      if (isLib) {
        const prev = state.exercises.find((x) => x.id === e.id) || { id: e.id, source: 'library' };
        rec = { ...prev, notes: f.notes.value.trim(), archived: f.archived.checked, unit: picked('unit')[0] || 'kg' };
        if (f.perSide.checked !== isPerHand(e) || 'perSide' in prev) rec.perSide = f.perSide.checked;
      } else {
        const name = f.name.value.trim();
        const primary = picked('primary');
        if (!name) { toast('Give it a name'); return; }
        if (!primary.length) { toast('Pick at least one main muscle'); return; }
        const prev = exercise ? state.exercises.find((x) => x.id === e.id) : null;
        rec = {
          ...(prev || { id: uuid(), source: 'user', createdAt: undefined }),
          name,
          type: picked('type')[0] || 'other',
          primaryMuscles: primary,
          secondaryMuscles: picked('secondary').filter((m) => !primary.includes(m)),
          notes: f.notes.value.trim(),
          archived: exercise ? f.archived.checked : false,
          unit: picked('unit')[0] || 'kg',
        };
        delete rec.createdAt;
        if (f.cardio.checked) rec.measure = 'cardio'; else if (f.timed.checked) rec.measure = 'time'; else if (rec.measure) rec.measure = 'reps';
        if (f.assisted.checked) rec.assisted = true; else if (rec.assisted) rec.assisted = false;
        rec.perSide = f.perSide.checked;
      }
      await save('exercises', rec);
      await closeSheet();
      toast(exercise ? 'Saved' : 'Exercise added');
      onSaved?.(state.exMap.get(rec.id));
    });
  };
  if (!exercise) setTimeout(() => sheet.querySelector('input[name="name"]')?.focus(), 50);
}
