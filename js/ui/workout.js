// Workout screen: the in-progress workout, or a past one opened from History (#workout/<id>).
import { state, save, activeWorkout } from '../store.js';
import { MUSCLES } from '../logic/constants.js';
import { previousSets, formatSetsShort, prefill, workoutSummary, fmtKg } from '../logic/stats.js';
import { searchExercises } from '../logic/exercises.js';
import { isoLocal, toMs, formatDuration } from '../logic/time.js';
import { uuid } from '../logic/ids.js';
import {
  esc, $, muscleLabel, musclesText, typeLabel, openSheet, closeSheet, toast, safely, fmtDate, fmtTime,
  toLocalInput, fromLocalInput, num, go,
} from './common.js';
import { openExerciseForm } from './exercise-form.js';
import { startRest, stopRest, unlockAudio } from '../timer.js';
import { startWorkout } from '../actions.js';

// UI-only state (not data): which exercise card is open, and the values typed for the next set.
const ui = { workoutId: null, activeEx: null, drafts: {}, picker: { query: '', muscle: '' } };

const isTimed = (ex) => ex?.measure === 'time';
const kgStep = (ex) => (ex?.type === 'dumbbell' || ex?.type === 'bodyweight' ? 1 : 2.5);

function entries(w) {
  const list = [...(w.exercises || [])];
  const seen = new Set(list.map((e) => e.exerciseId));
  for (const s of w.sets || []) if (!seen.has(s.exerciseId)) { seen.add(s.exerciseId); list.push({ exerciseId: s.exerciseId, note: '' }); }
  return list;
}

const setsOf = (w, exId) => (w.sets || []).filter((s) => s.exerciseId === exId).sort((a, b) => toMs(a.at) - toMs(b.at));

function exName(exId) {
  return state.exMap.get(exId)?.name || 'Unknown exercise';
}

function draftFor(w, exId, reset = false) {
  const key = `${w.id}:${exId}`;
  if (!reset && ui.drafts[key]) return ui.drafts[key];
  const ex = state.exMap.get(exId);
  const warmup = ui.drafts[key]?.warmup ?? false;
  const p = prefill({ current: setsOf(w, exId), previous: previousSets(state.workouts, exId, { excludeWorkoutId: w.id }), warmup, timed: isTimed(ex) });
  ui.drafts[key] = { kg: p.kg, reps: p.reps, sec: p.sec, warmup, rpe: null, showRpe: ui.drafts[key]?.showRpe ?? false };
  return ui.drafts[key];
}

export function renderWorkout(root, id) {
  const w = id ? state.workouts.find((x) => x.id === id && !x.deleted) : activeWorkout();
  if (!w) {
    root.innerHTML = id
      ? `<h1>Workout</h1><div class="card"><p>This workout was not found (maybe deleted).</p></div>`
      : `<h1>Workout</h1><div class="card stack"><p>No workout in progress.</p><button class="primary big" data-act="start">Start workout</button></div>`;
    root.onclick = (e) => { if (e.target.closest('[data-act="start"]')) startWorkout(); };
    return;
  }
  if (ui.workoutId !== w.id) { ui.workoutId = w.id; ui.activeEx = null; }
  const past = !!w.end;
  const list = entries(w);
  if (!ui.activeEx || !list.some((e) => e.exerciseId === ui.activeEx)) ui.activeEx = list[list.length - 1]?.exerciseId || null;
  const sum = workoutSummary(w, state.exMap);

  root.innerHTML = `
    <div class="row" style="margin:8px 4px 12px">
      <div class="grow">
        <h1 style="margin:0">${past ? esc(fmtDate(w.start)) : 'Workout'}</h1>
        <div class="muted small">${past ? `${fmtTime(w.start)}–${fmtTime(w.end)} · ` : `Started ${fmtTime(w.start)} · <span id="elapsed">${formatDuration(Date.now() - toMs(w.start))}</span> · `}${sum.workingSets} sets</div>
      </div>
      <button class="icon-btn" data-act="details" aria-label="Workout details">⋯</button>
      ${past ? `<button class="primary" data-act="done">Done</button>` : `<button class="primary" data-act="finish">Finish</button>`}
    </div>
    ${w.notes ? `<div class="card small" data-act="details">📝 ${esc(w.notes)}</div>` : ''}
    ${list.map((e, i) => card(w, e, i, list.length, past)).join('')}
    <button class="big" data-act="add">＋ Add exercise</button>
    ${list.length ? '' : `<p class="muted pad small">Add your first exercise. Search the library or create your own in a few seconds.</p>`}
  `;

  root.onclick = (ev) => onClick(ev, w);
  root.oninput = (ev) => {
    const f = ev.target.dataset.field;
    if (!f) return;
    const exId = ev.target.closest('[data-ex]').dataset.ex;
    const d = draftFor(w, exId);
    if (f === 'warmup') {
      // Switching warm-up on/off re-fills kg/reps from the matching kind of set.
      d.warmup = ev.target.checked;
      draftFor(w, exId, true);
      rerenderSelf(root, w);
      return;
    }
    d[f] = num(ev.target.value, d[f]);
  };
  clearInterval(ui.clock);
  if (!past) ui.clock = setInterval(() => {
    const el = document.getElementById('elapsed');
    if (!el) { clearInterval(ui.clock); return; }
    el.textContent = formatDuration(Date.now() - toMs(w.start));
  }, 30000);
}

function rerenderSelf(root, w) {
  renderWorkout(root, w.end ? w.id : null);
}

function card(w, entry, index, count, past) {
  const exId = entry.exerciseId;
  const ex = state.exMap.get(exId);
  const timed = isTimed(ex);
  const sets = setsOf(w, exId);
  const prev = previousSets(state.workouts, exId, { excludeWorkoutId: w.id, before: past ? toMs(w.start) : null });
  const active = ui.activeEx === exId;
  let n = 0;
  const setRows = sets.map((s) => {
    const label = s.warmup ? 'W' : String(++n);
    const val = timed ? `${s.sec ?? 0} s${s.kg ? ` · ${fmtKg(s.kg)} kg` : ''}` : `${fmtKg(s.kg)} kg × ${s.reps ?? 0}`;
    return `<li data-set="${s.id}"><span class="n">${label}</span><span class="grow">${val}${s.warmup ? ' <span class="tag warm">warm-up</span>' : ''}${s.rpe ? ` <span class="tag">RPE ${s.rpe}</span>` : ''}${s.note ? ' 📝' : ''}</span><span class="muted small">${fmtTime(s.at)}</span></li>`;
  }).join('');

  return `<div class="card ex${active ? ' active' : ''}" data-ex="${esc(exId)}">
    <div class="ex-head"><div class="grow" data-act="focus">
      <h3>${esc(exName(exId))}</h3>
      <div class="small muted">${esc(typeLabel(ex?.type))} · ${esc(musclesText(ex?.primaryMuscles))}${ex?.assisted ? ' · assistance as −kg' : ''}</div>
    </div>${active ? '' : `<span class="muted small">${sets.filter((s) => !s.warmup).length} sets</span>`}</div>
    ${ex?.notes ? `<div class="note">📌 ${esc(ex.notes)}</div>` : ''}
    ${entry.note ? `<div class="note">📝 ${esc(entry.note)}</div>` : ''}
    ${prev.length ? `<div class="last">Last time (${esc(fmtDate(prev[0].at, { day: 'numeric', month: 'short' }))}): ${esc(formatSetsShort(prev, { timed }))}</div>` : `<div class="last">First time</div>`}
    ${sets.length ? `<ul class="sets">${setRows}</ul>` : ''}
    ${active ? logger(w, exId, ex, n, index, count) : ''}
  </div>`;
}

function logger(w, exId, ex, workingCount, index, count) {
  const d = draftFor(w, exId);
  const timed = isTimed(ex);
  const rpeChips = d.showRpe
    ? `<div class="chips" style="margin-top:8px">${[6, 7, 8, 9, 10].map((r) => `<button class="chip${d.rpe === r ? ' on' : ''}" data-rpe="${r}">RPE ${r}</button>`).join('')}</div>`
    : '';
  return `
    <div class="stepper"><span class="lbl">kg</span>
      <button data-step="kg:-1" aria-label="Less weight">−</button>
      <input data-field="kg" inputmode="decimal" value="${fmtKg(d.kg)}" aria-label="Weight in kg">
      <button data-step="kg:1" aria-label="More weight">+</button></div>
    ${timed
      ? `<div class="stepper"><span class="lbl">sec</span><button data-step="sec:-1">−</button><input data-field="sec" inputmode="numeric" value="${d.sec}" aria-label="Seconds"><button data-step="sec:1">+</button></div>`
      : `<div class="stepper"><span class="lbl">reps</span><button data-step="reps:-1">−</button><input data-field="reps" inputmode="numeric" value="${d.reps}" aria-label="Reps"><button data-step="reps:1">+</button></div>`}
    <div class="row wrap" style="margin-top:6px">
      <label class="check"><input type="checkbox" data-field="warmup" ${d.warmup ? 'checked' : ''}> Warm-up</label>
      <button class="ghost right small" data-act="rpe">${d.showRpe ? 'Hide RPE' : 'RPE…'}</button>
    </div>
    ${rpeChips}
    <button class="primary big" data-act="log" style="margin-top:8px">✓ Log ${d.warmup ? 'warm-up' : `set ${workingCount + 1}`}</button>
    <div class="ex-tools">
      <button data-act="up" ${index === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
      <button data-act="down" ${index === count - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
      <button data-act="note">Note</button>
      <button data-act="exnote">Edit exercise</button>
      <button data-act="remove" class="danger">Remove</button>
    </div>`;
}

async function persist(w) {
  return safely(() => save('workouts', w));
}

function onClick(ev, w) {
  const t = ev.target;
  const exEl = t.closest('[data-ex]');
  const exId = exEl?.dataset.ex;
  const act = t.closest('[data-act]')?.dataset.act;
  const root = $('#view');

  const step = t.closest('[data-step]')?.dataset.step;
  if (step && exId) {
    const [field, dir] = step.split(':');
    const d = draftFor(w, exId);
    const ex = state.exMap.get(exId);
    const inc = field === 'kg' ? kgStep(ex) : field === 'sec' ? 5 : 1;
    let v = Math.round((num(d[field]) + Number(dir) * inc) * 100) / 100;
    if (field !== 'kg' || !ex?.assisted) v = Math.max(0, v);
    d[field] = v;
    exEl.querySelector(`[data-field="${field}"]`).value = field === 'kg' ? fmtKg(v) : v;
    return;
  }
  const rpe = t.closest('[data-rpe]')?.dataset.rpe;
  if (rpe && exId) {
    const d = draftFor(w, exId);
    d.rpe = d.rpe === Number(rpe) ? null : Number(rpe);
    rerenderSelf(root, w);
    return;
  }
  const li = t.closest('[data-set]');
  if (li) { openSetEditor(w, li.dataset.set); return; }

  switch (act) {
    case 'focus': ui.activeEx = exId; rerenderSelf(root, w); break;
    case 'add': openPicker(w); break;
    case 'log': logSet(w, exId); break;
    case 'rpe': { const d = draftFor(w, exId); d.showRpe = !d.showRpe; rerenderSelf(root, w); break; }
    case 'up': case 'down': moveExercise(w, exId, act === 'up' ? -1 : 1); break;
    case 'note': editEntryNote(w, exId); break;
    case 'exnote': { const ex = state.exMap.get(exId); if (ex) openExerciseForm({ exercise: ex }); break; }
    case 'remove': removeExercise(w, exId); break;
    case 'details': openDetails(w); break;
    case 'finish': finishWorkout(w); break;
    case 'done': go('#history'); break;
    default:
  }
}

async function logSet(w, exId) {
  unlockAudio();
  const ex = state.exMap.get(exId);
  const d = draftFor(w, exId);
  // Read typed values too, in case an input event was missed.
  const card = document.querySelector(`[data-ex="${CSS.escape(exId)}"]`);
  for (const f of ['kg', 'reps', 'sec']) {
    const el = card?.querySelector(`[data-field="${f}"]`);
    if (el) d[f] = num(el.value, d[f]);
  }
  let at = isoLocal();
  if (w.end) {
    // Adding to a past workout: place the set just after the last one, inside the workout.
    const lastMs = Math.max(toMs(w.start), ...(w.sets || []).map((s) => toMs(s.at)));
    at = isoLocal(new Date(lastMs + 60000));
    if (toMs(at) > toMs(w.end)) w.end = at;
  }
  const set = { id: uuid(), exerciseId: exId, kg: d.kg, warmup: !!d.warmup, at };
  if (isTimed(ex)) set.sec = d.sec; else set.reps = d.reps;
  if (d.rpe) set.rpe = d.rpe;
  w.sets = [...(w.sets || []), set];
  if (!w.exercises.some((e) => e.exerciseId === exId)) w.exercises.push({ exerciseId: exId, note: '' });
  draftFor(w, exId, true); // pre-fill the next set before the screen re-renders
  const ok = await persist(w);
  if (!ok) { w.sets = w.sets.filter((s) => s.id !== set.id); draftFor(w, exId, true); return; }
  if (!w.end && !set.warmup) startRest(state.settings.restTimerSec);
  if (navigator.vibrate) navigator.vibrate(30);
}

function moveExercise(w, exId, dir) {
  const list = entries(w);
  const i = list.findIndex((e) => e.exerciseId === exId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  w.exercises = list;
  persist(w);
}

function removeExercise(w, exId) {
  const n = setsOf(w, exId).length;
  if (n && !confirm(`Remove ${exName(exId)} and its ${n} set${n > 1 ? 's' : ''} from this workout?`)) return;
  w.exercises = entries(w).filter((e) => e.exerciseId !== exId);
  w.sets = (w.sets || []).filter((s) => s.exerciseId !== exId);
  ui.activeEx = null;
  persist(w);
}

function editEntryNote(w, exId) {
  const list = entries(w);
  const entry = list.find((e) => e.exerciseId === exId);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Note · ${esc(exName(exId))}</h3></div>
    <p class="muted small">For this workout only. For a permanent note (like a seat setting) use "Edit exercise".</p>
    <textarea id="n">${esc(entry?.note || '')}</textarea>
    <button class="primary big" id="ok" style="margin-top:10px">Save</button>`);
  $('#n', sheet).focus();
  $('#ok', sheet).onclick = async () => {
    entry.note = $('#n', sheet).value.trim();
    w.exercises = list;
    await closeSheet();
    persist(w);
  };
}

function openSetEditor(w, setId) {
  const s = w.sets.find((x) => x.id === setId);
  if (!s) return;
  const ex = state.exMap.get(s.exerciseId);
  const timed = isTimed(ex);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Edit set · ${esc(exName(s.exerciseId))}</h3><button class="ghost icon-btn" data-x="close">✕</button></div>
    <div class="stack">
      <div class="grid2">
        <div><label>kg${ex?.type === 'dumbbell' ? ' (per hand)' : ''}</label><input id="kg" inputmode="decimal" value="${fmtKg(s.kg)}"></div>
        ${timed ? `<div><label>Seconds</label><input id="sec" inputmode="numeric" value="${s.sec ?? 0}"></div>`
                : `<div><label>Reps</label><input id="reps" inputmode="numeric" value="${s.reps ?? 0}"></div>`}
      </div>
      <label class="check"><input type="checkbox" id="warm" ${s.warmup ? 'checked' : ''}> Warm-up</label>
      <div><label>RPE (optional)</label><select id="rpe"><option value="">—</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => `<option ${s.rpe === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      <div><label>Note</label><input id="note" value="${esc(s.note || '')}"></div>
      <button class="primary big" id="save">Save</button>
      <button class="block danger" id="del">Delete set</button>
    </div>`);
  sheet.onclick = (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); };
  $('#save', sheet).onclick = async () => {
    s.kg = num($('#kg', sheet).value, s.kg);
    if (timed) s.sec = Math.max(0, Math.round(num($('#sec', sheet).value, s.sec))); else s.reps = Math.max(0, Math.round(num($('#reps', sheet).value, s.reps)));
    s.warmup = $('#warm', sheet).checked;
    const rpe = $('#rpe', sheet).value;
    if (rpe) s.rpe = Number(rpe); else delete s.rpe;
    const note = $('#note', sheet).value.trim();
    if (note) s.note = note; else delete s.note;
    await closeSheet();
    persist(w);
  };
  $('#del', sheet).onclick = async () => {
    if (!confirm('Delete this set?')) return;
    w.sets = w.sets.filter((x) => x.id !== setId);
    await closeSheet();
    persist(w);
  };
}

function openPicker(w) {
  const sheet = openSheet(`
    <div class="sheet-head"><input id="q" type="search" placeholder="Search exercises" value="${esc(ui.picker.query)}" autocomplete="off"><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="chips scroll" id="mf">
      <button class="chip${ui.picker.muscle ? '' : ' on'}" data-m="">All</button>
      ${MUSCLES.map((m) => `<button class="chip${ui.picker.muscle === m ? ' on' : ''}" data-m="${m}">${esc(muscleLabel(m))}</button>`).join('')}
    </div>
    <button class="block" data-x="new" style="margin:10px 0">＋ New exercise</button>
    <div id="results"></div>`);
  const draw = () => {
    const res = searchExercises(state.exMap, { query: ui.picker.query, muscle: ui.picker.muscle, equipment: state.settings.availableEquipment });
    const inWorkout = new Set(entries(w).map((e) => e.exerciseId));
    $('#results', sheet).innerHTML = res.length ? res.map((e) => `
      <div class="list-item" data-pick="${esc(e.id)}">
        <div class="grow"><div>${esc(e.name)}${inWorkout.has(e.id) ? ' <span class="tag">added</span>' : ''}</div>
        <div class="small muted">${esc(typeLabel(e.type))} · ${esc(musclesText(e.primaryMuscles))}${e.source === 'user' ? ' · yours' : ''}</div></div>
      </div>`).join('') : `<p class="muted pad">No match. Check the equipment filter in Settings, or create a new exercise.</p>`;
  };
  draw();
  $('#q', sheet).oninput = (e) => { ui.picker.query = e.target.value; draw(); };
  sheet.onclick = async (e) => {
    const m = e.target.closest('[data-m]');
    if (m) {
      ui.picker.muscle = m.dataset.m;
      sheet.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === m));
      draw();
      return;
    }
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'close') { closeSheet(); return; }
    if (x === 'new') {
      openExerciseForm({ presetMuscle: ui.picker.muscle, onSaved: (ex) => ex && addToWorkout(w, ex.id) });
      return;
    }
    const pick = e.target.closest('[data-pick]')?.dataset.pick;
    if (pick) {
      await closeSheet();
      ui.picker.query = '';
      addToWorkout(w, pick);
    }
  };
}

function addToWorkout(w, exId) {
  ui.activeEx = exId;
  if (entries(w).some((e) => e.exerciseId === exId)) { $('#view') && renderWorkout($('#view'), w.end ? w.id : null); return; }
  w.exercises = [...entries(w), { exerciseId: exId, note: '' }];
  persist(w).then(() => {
    const el = document.querySelector(`[data-ex="${CSS.escape(exId)}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

function openDetails(w) {
  const past = !!w.end;
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Workout details</h3><button class="ghost icon-btn" data-x="close">✕</button></div>
    <div class="stack">
      <div><label>Notes</label><textarea id="notes" placeholder="How did it go? Energy, sleep, gym busy…">${esc(w.notes || '')}</textarea></div>
      <div class="grid2">
        <div><label>Start</label><input type="datetime-local" id="start" value="${toLocalInput(w.start)}"></div>
        ${past ? `<div><label>End</label><input type="datetime-local" id="end" value="${toLocalInput(w.end)}"></div>` : ''}
      </div>
      <p class="muted small">Changing the times doesn't move the sets' own timestamps.</p>
      <button class="primary big" id="save">Save</button>
      <button class="block danger" id="del">Delete workout</button>
    </div>`);
  sheet.onclick = (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); };
  $('#save', sheet).onclick = async () => {
    w.notes = $('#notes', sheet).value.trim();
    const st = fromLocalInput($('#start', sheet).value);
    if (st) w.start = isoLocal(st);
    if (past) { const en = fromLocalInput($('#end', sheet).value); if (en) w.end = isoLocal(en); }
    if (w.end && toMs(w.end) < toMs(w.start)) { toast('End is before start'); return; }
    await closeSheet();
    persist(w);
  };
  $('#del', sheet).onclick = async () => {
    if (!confirm(`Delete this workout with ${(w.sets || []).length} sets? This can't be undone (unless you import a backup).`)) return;
    w.deleted = true;
    if (!w.end) { w.end = isoLocal(); stopRest(); }
    await persist(w);
    toast('Workout deleted');
    go(past ? '#history' : '#today');
  };
}

async function finishWorkout(w) {
  const sum = workoutSummary(w, state.exMap);
  if (!(w.sets || []).length) {
    if (!confirm('No sets logged. Discard this workout?')) return;
    w.deleted = true;
    w.end = isoLocal();
    stopRest();
    await persist(w);
    go('#today');
    return;
  }
  if (!confirm('Finish this workout?')) return;
  w.end = isoLocal();
  stopRest();
  if (!(await persist(w))) { w.end = null; return; }
  const s2 = workoutSummary(w, state.exMap);
  await go('#today');
  openSheet(`
    <div class="sheet-head"><h3 class="grow">Workout done 💪</h3></div>
    <table class="kv">
      <tr><td>Duration</td><td>${formatDuration(s2.durationMs)}</td></tr>
      <tr><td>Exercises</td><td>${s2.exercises}</td></tr>
      <tr><td>Working sets</td><td>${s2.workingSets}${sum.warmupSets ? ` (+${sum.warmupSets} warm-up)` : ''}</td></tr>
      <tr><td>Volume</td><td>${s2.volumeKg.toLocaleString('en-GB')} kg</td></tr>
      <tr><td>Muscles</td><td>${esc(musclesText(s2.muscles)) || '—'}</td></tr>
    </table>
    <button class="primary big" id="ok" style="margin-top:14px">OK</button>`);
  $('#ok').onclick = () => closeSheet();
}
