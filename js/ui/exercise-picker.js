// "Add exercise" list: search, filter by muscle, or create a new one. Used while training and when building a session.
import { state, trainingLog } from '../store.js';
import { MUSCLES } from '../logic/constants.js';
import { searchExercises, CARDIO } from '../logic/exercises.js';
import { isCardio } from '../logic/cardio.js';
import { doneExerciseIds } from '../logic/stats.js';
import { sortBySimilarity } from '../logic/plans.js';
import { esc, $, muscleLabel, mainMusclesText, typeLabel, openSheet, closeSheet } from './common.js';
import { openExerciseForm } from './exercise-form.js';

const ui = { query: '', muscle: '' }; // kept while the app is open

// `added`: exercise ids already in the list. `like`: an exercise to replace; similar ones are listed first.
// `about`: the line above the list. `muscle`: start with this filter. `canAdd` false: only existing exercises.
export function openExercisePicker({ added = new Set(), like = null, about = '', muscle = null, canAdd = true, onPick }) {
  const f = like || muscle ? { query: '', muscle: muscle || '' } : ui;
  const sheet = openSheet(`
    <div class="sheet-head"><input id="q" type="search" placeholder="Search exercises" value="${esc(f.query)}" autocomplete="off"><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    ${about ? `<p class="small muted">${esc(about)}</p>` : like ? `<p class="small muted">Instead of <b>${esc(like.name)}</b>. Exercises for the same muscles come first.</p>` : ''}
    <div class="chips scroll" id="mf">
      <button class="chip${f.muscle ? '' : ' on'}" data-m="">All</button>
      <button class="chip${f.muscle === CARDIO ? ' on' : ''}" data-m="${CARDIO}">🏃 Cardio</button>
      ${MUSCLES.map((m) => `<button class="chip${f.muscle === m ? ' on' : ''}" data-m="${m}">${esc(muscleLabel(m))}</button>`).join('')}
    </div>
    ${canAdd ? '<button class="block" data-x="new" style="margin:10px 0">＋ New exercise</button>' : ''}
    <div id="results"></div>`);
  const draw = () => {
    const done = doneExerciseIds(trainingLog());
    let res = searchExercises(state.exMap, { query: f.query, muscle: f.muscle, equipment: state.settings.availableEquipment });
    if (like) res = sortBySimilarity(res.filter((e) => e.id !== like.id), like, done);
    $('#results', sheet).innerHTML = res.length ? res.map((e) => `
      <div class="list-item${done.has(e.id) ? '' : ' never'}" data-pick="${esc(e.id)}">
        <div class="grow"><div>${esc(e.name)}${done.has(e.id) ? '' : ' <span class="tag new">New</span>'}${added.has(e.id) ? ' <span class="tag">added</span>' : ''}</div>
        <div class="small muted">${esc(typeLabel(e.type))} · ${isCardio(e) ? 'Cardio' : esc(mainMusclesText(e))}${e.source === 'user' ? ' · yours' : ''}</div></div>
      </div>`).join('') : `<p class="muted pad">No match. Check the equipment filter in Settings, or create a new exercise.</p>`;
  };
  draw();
  $('#q', sheet).oninput = (e) => { f.query = e.target.value; draw(); };
  sheet.onclick = async (e) => {
    const m = e.target.closest('[data-m]');
    if (m) {
      f.muscle = m.dataset.m;
      sheet.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === m));
      draw();
      return;
    }
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'close') { closeSheet(); return; }
    if (x === 'new') {
      openExerciseForm({ presetMuscle: f.muscle, onSaved: (ex) => ex && onPick(ex.id) });
      return;
    }
    const pick = e.target.closest('[data-pick]')?.dataset.pick;
    if (pick) {
      await closeSheet();
      f.query = '';
      onPick(pick);
    }
  };
}
