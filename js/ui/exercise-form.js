// Quick-add / edit exercise sheet. Library entries: name and type are fixed; the rest is saved as an overlay.
// `suggestion` (from the muscle-tag review) pre-fills muscles and movement.
import { state, save } from '../store.js';
import { EXERCISE_TYPES } from '../logic/constants.js';
import { uuid } from '../logic/ids.js';
import { isPerHand, unitOf, toDisplay, fromDisplay, fmtNum, defaultStep } from '../logic/units.js';
import { CARDIO } from '../logic/exercises.js';
import { hasWeights, muscleWeightsOf, groupsFromWeights, regionsAt, sameWeights, weightsFromGroups } from '../logic/muscles.js';
import { PATTERNS, MECHANICS, suggestFromName } from '../logic/knowledge.js';
import { FIGURES } from '../logic/figures.js';
import { muscleChips, tapMuscle } from './muscle-picker.js';
import { mergeSection, onMergeClick } from './merge.js';
import { esc, typeLabel, mainMusclesText, num, openSheet, closeSheet, toast, safely, $, $$ } from './common.js';

const options = (labels, selected) => `<option value="">Not set</option>${Object.entries(labels).map(([k, v]) => `<option value="${k}" ${selected === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}`;

export function openExerciseForm({ exercise = null, presetMuscle = '', suggestion = null, onSaved = null } = {}) {
  const isLib = exercise?.source === 'library';
  const cardio = presetMuscle === CARDIO;
  const groups = presetMuscle && !cardio ? [presetMuscle] : [];
  const e = exercise || { name: '', type: 'machine', primaryMuscles: groups, secondaryMuscles: [], notes: '', ...(cardio ? { measure: 'cardio' } : {}) };
  const preset = weightsFromGroups(groups);
  let weights = { ...(suggestion?.muscleWeights || (exercise ? muscleWeightsOf(e) : preset)) };
  let musclesTouched = false; // once the user edits the muscles, typing a name no longer changes them
  const move = { pattern: e.pattern || suggestion?.pattern, mechanic: e.mechanic || suggestion?.mechanic, unilateral: e.unilateral ?? suggestion?.unilateral };
  const chip = (group, value, on, label) =>
    `<button type="button" class="chip${on ? ' on' : ''}" data-group="${group}" data-value="${value}">${esc(label)}</button>`;

  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${exercise ? (isLib ? esc(e.name) : 'Edit exercise') : 'New exercise'}</h3>
      <button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <form class="stack" novalidate>
      ${isLib ? `<p class="muted small">Library exercise: name and type are fixed. You can adjust everything else.</p>` : `
      <div><label>Name</label><input name="name" required value="${esc(e.name)}" placeholder="e.g. Hack squat" autocomplete="off"></div>
      <div><label>Type</label><div class="chips">${EXERCISE_TYPES.map((t) => chip('type', t, e.type === t, typeLabel(t))).join('')}</div></div>
      <div><label>Muscles</label><div id="muscles">${muscleChips(weights)}</div></div>
      <details ${e.measure === 'time' || e.measure === 'cardio' || e.assisted ? 'open' : ''}><summary class="muted">More options</summary>
        <label class="check"><input type="checkbox" name="timed" ${e.measure === 'time' ? 'checked' : ''}> Timed (log seconds, e.g. plank)</label>
        <label class="check"><input type="checkbox" name="cardio" ${e.measure === 'cardio' ? 'checked' : ''}> Cardio (log time, distance, speed, incline, calories, heart rate)</label>
        <label class="check"><input type="checkbox" name="assisted" ${e.assisted ? 'checked' : ''}> Assisted machine (you enter the assistance; less = stronger)</label>
        <label class="check"><input type="checkbox" name="unilateral" ${move.unilateral ? 'checked' : ''}> One arm or leg at a time</label>
        <div class="grid2">
          <div><label>Movement</label><select name="pattern">${options(PATTERNS, move.pattern)}</select></div>
          <div><label>Kind</label><select name="mechanic">${options(MECHANICS, move.mechanic)}</select></div>
        </div>
      </details>`}
      ${isLib && e.measure !== 'cardio' ? `<details open><summary class="muted">Muscles: ${esc(mainMusclesText(e))}</summary><div id="muscles" style="margin-top:8px">${muscleChips(weights)}</div>
        <button type="button" class="block" data-x="reset-muscles">Reset to the library's muscles</button></details>` : ''}
      <label class="check"><input type="checkbox" name="perSide" ${isPerHand(e) ? 'checked' : ''}> Weight is per hand / per side (dumbbells, plates on each side, two-stack cable fly…)</label>
      <div><label>Weight unit (what the machine or dumbbells are labeled in)</label><div class="chips">${['kg', 'lb'].map((u) => chip('unit', u, (e.unit === 'lb' ? 'lb' : 'kg') === u, u)).join('')}</div></div>
      ${e.measure === 'cardio' ? '' : `<div><label>Empty bar or machine weight, <span id="base-unit">${unitOf(e)}</span> (optional; not part of the weight you log)</label><input name="base" inputmode="decimal" placeholder="e.g. 20 for an Olympic bar" value="${e.baseKg > 0 ? fmtNum(toDisplay(e.baseKg, unitOf(e))) : ''}" autocomplete="off"></div>
      <div><label>Weight step, <span id="step-unit">${unitOf(e)}</span> (optional; for + / − and suggestions)</label><input name="step" inputmode="decimal" placeholder="usual step: ${fmtNum(defaultStep(e))}" value="${e.stepKg > 0 ? fmtNum(toDisplay(e.stepKg, unitOf(e))) : ''}" autocomplete="off"></div>`}
      ${e.measure === 'cardio' ? '' : `<div><label>Figure (▶ How to do it)</label><select name="figure">
        <option value="">Automatic (from the name)</option><option value="none" ${e.figure === 'none' ? 'selected' : ''}>None</option>
        ${Object.entries(FIGURES).map(([id, f]) => `<option value="${id}" ${e.figure === id ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}</select></div>`}
      <div><label>📌 Machine setup, remembered for next time (e.g. seat 4, pin on 3rd hole)</label><input name="notes" value="${esc(e.notes || '')}" autocomplete="off"></div>
      ${exercise && !e.mergedInto ? `<label class="check"><input type="checkbox" name="archived" ${e.archived ? 'checked' : ''}> Archived (hidden from the add list; history is kept)</label>` : ''}
      ${exercise && e.measure !== 'cardio' ? `<label class="check"><input type="checkbox" name="noSuggest" ${e.noSuggest ? 'checked' : ''}> Never suggest it for a cycle</label>` : ''}
      <button class="go big" type="submit">${exercise ? 'Save' : 'Add exercise'}</button>
      ${exercise ? mergeSection(e) : ''}
    </form>`);

  const libraryWeights = isLib ? state.library.find((x) => x.id === e.id)?.muscleWeights : null;
  const drawMuscles = () => { $('#muscles', sheet).innerHTML = muscleChips(weights); };
  let unit = unitOf(e);
  const f0 = $('form', sheet);

  // New exercise: fill muscles and movement from the name while it's typed.
  if (!exercise) $('input[name="name"]', sheet).oninput = () => {
    if (musclesTouched) return;
    const f = $('form', sheet);
    const s = suggestFromName(f.name.value, $('.chip.on[data-group="type"]', sheet)?.dataset.value);
    weights = { ...(s?.muscleWeights || preset) };
    f.pattern.value = s?.pattern || '';
    f.mechanic.value = s?.mechanic || '';
    f.unilateral.checked = !!s?.unilateral;
    drawMuscles();
  };

  sheet.onclick = (ev) => {
    if (exercise && onMergeClick(ev, e)) return;
    if (tapMuscle(ev, weights)) { musclesTouched = true; drawMuscles(); return; }
    if (ev.target.closest('[data-x="reset-muscles"]')) { weights = { ...libraryWeights }; musclesTouched = true; drawMuscles(); return; }
    const c = ev.target.closest('.chip');
    if (!exercise && c?.dataset.group === 'type') $('input[name="perSide"]', sheet).checked = c.dataset.value === 'dumbbell';
    if (c?.dataset.group === 'unit' && c.dataset.value !== unit) {
      // Same bar and same step, other unit: 20 kg becomes 44.09 lb.
      for (const name of ['base', 'step']) {
        const input = $(`input[name="${name}"]`, sheet);
        if (!input) continue;
        const v = num(input.value, 0);
        if (v > 0) input.value = fmtNum(toDisplay(fromDisplay(v, unit), c.dataset.value));
        $(`#${name}-unit`, sheet).textContent = c.dataset.value;
      }
      unit = c.dataset.value;
    }
    if (c) {
      if (c.dataset.group === 'type' || c.dataset.group === 'unit') $$(`.chip[data-group="${c.dataset.group}"]`, sheet).forEach((x) => x.classList.toggle('on', x === c));
      else c.classList.toggle('on');
    }
    if (f0.step && (c?.dataset.group === 'unit' || c?.dataset.group === 'type')) {
      f0.step.placeholder = `usual step: ${fmtNum(defaultStep({ type: $('.chip.on[data-group="type"]', sheet)?.dataset.value || e.type, unit }))}`;
    }
    if (ev.target.closest('[data-x="close"]')) closeSheet();
  };

  $('form', sheet).onsubmit = (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const picked = (g) => $$(`.chip.on[data-group="${g}"]`, sheet).map((x) => x.dataset.value);
    // Bar or machine weight and own step, stored in kg. Empty = unknown.
    const setKg = (r) => {
      for (const [input, field] of [[f.base, 'baseKg'], [f.step, 'stepKg']]) {
        if (!input) continue;
        const v = num(input.value, 0);
        if (v > 0) r[field] = fromDisplay(v, unit); else delete r[field];
      }
    };
    safely(async () => {
      let rec;
      if (isLib) {
        const prev = state.exercises.find((x) => x.id === e.id) || { id: e.id, source: 'library' };
        rec = { ...prev, notes: f.notes.value.trim(), archived: f.archived ? f.archived.checked : !!e.archived, unit: picked('unit')[0] || 'kg' };
        if (f.perSide.checked !== isPerHand(e) || 'perSide' in prev) rec.perSide = f.perSide.checked;
        setKg(rec);
        if (musclesTouched) {
          if (!regionsAt(weights, 1).length) { toast('Pick at least one main muscle'); return; }
          if (sameWeights(weights, libraryWeights)) delete rec.muscleWeights; else rec.muscleWeights = weights;
        }
      } else {
        const name = f.name.value.trim();
        if (!name) { toast('Give it a name'); return; }
        if (!f.cardio.checked && !regionsAt(weights, 1).length) { toast('Pick at least one main muscle'); return; }
        const prev = exercise ? state.exercises.find((x) => x.id === e.id) : null;
        rec = {
          ...(prev || { id: uuid(), source: 'user', createdAt: undefined }),
          name,
          type: picked('type')[0] || 'other',
          primaryMuscles: e.primaryMuscles,
          secondaryMuscles: e.secondaryMuscles || [],
          notes: f.notes.value.trim(),
          archived: exercise ? (f.archived ? f.archived.checked : !!e.archived) : false,
          unit: picked('unit')[0] || 'kg',
        };
        delete rec.createdAt;
        if (f.cardio.checked) rec.measure = 'cardio'; else if (f.timed.checked) rec.measure = 'time'; else if (rec.measure) rec.measure = 'reps';
        if (f.assisted.checked) rec.assisted = true; else if (rec.assisted) rec.assisted = false;
        rec.perSide = f.perSide.checked;
        setKg(rec);
        // Old exercises keep their group tags (and stay in the review list) until the muscles are actually checked.
        if (!exercise || suggestion || musclesTouched || hasWeights(e)) Object.assign(rec, { muscleWeights: weights }, groupsFromWeights(weights));
        if (f.pattern.value) rec.pattern = f.pattern.value; else delete rec.pattern;
        if (f.mechanic.value) rec.mechanic = f.mechanic.value; else delete rec.mechanic;
        if (f.unilateral.checked) rec.unilateral = true; else if (rec.unilateral) rec.unilateral = false;
      }
      if (f.figure?.value) rec.figure = f.figure.value;
      else if (f.figure && (!rec.figure || rec.figure === 'none' || FIGURES[rec.figure])) delete rec.figure; // a figure from a newer version stays
      if (f.noSuggest?.checked) rec.noSuggest = true; else if (rec.noSuggest) rec.noSuggest = false;
      await save('exercises', rec);
      await closeSheet();
      toast(exercise ? 'Saved' : 'Exercise added');
      onSaved?.(state.exMap.get(rec.id));
    });
  };
  if (!exercise) setTimeout(() => sheet.querySelector('input[name="name"]')?.focus(), 50);
}
