// Workout screen.
//   #workout                    overview of the in-progress workout
//   #workout/<id>               overview of a past workout (from History)
//   #workout/<now|id>/<exId>    one exercise, in three phases: setup → sets → rest
import { state, save, activeWorkout } from '../store.js';
import { MUSCLES } from '../logic/constants.js';
import { previousSets, formatSetsShort, prefill, workoutSummary } from '../logic/stats.js';
import { searchExercises } from '../logic/exercises.js';
import { unitOf, toDisplay, fromDisplay, fmtNum, fmtWeight, stepFor } from '../logic/units.js';
import { isoLocal, toMs, formatDuration, formatClock } from '../logic/time.js';
import { uuid } from '../logic/ids.js';
import {
  esc, $, muscleLabel, musclesText, typeLabel, openSheet, closeSheet, toast, safely, fmtDate, fmtTime,
  toLocalInput, fromLocalInput, num, go,
} from './common.js';
import { openExerciseForm } from './exercise-form.js';
import { openHelp, TIPS } from './help.js';
import { startRest, stopRest, addRest, unlockAudio, onRestTick, getRest } from '../timer.js';
import { startWorkout } from '../actions.js';

// UI-only state (not data). Drafts hold the values for the next set, weight in kg (converted for display).
// Once set up, the draft stays as chosen for every following set until the user changes it.
const ui = { drafts: {}, setupDone: new Set(), picker: { query: '', muscle: '' }, clock: null };

const isTimed = (ex) => ex?.measure === 'time';
const wKey = (w) => (w.end ? w.id : 'now');
const overviewHash = (w) => (w.end ? `#workout/${encodeURIComponent(w.id)}` : '#workout');
const focusHash = (w, exId) => `#workout/${wKey(w)}/${encodeURIComponent(exId)}`;

function entries(w) {
  const list = [...(w.exercises || [])];
  const seen = new Set(list.map((e) => e.exerciseId));
  for (const s of w.sets || []) if (!seen.has(s.exerciseId)) { seen.add(s.exerciseId); list.push({ exerciseId: s.exerciseId, note: '' }); }
  return list;
}

const setsOf = (w, exId) => (w.sets || []).filter((s) => s.exerciseId === exId).sort((a, b) => toMs(a.at) - toMs(b.at));
const exName = (exId) => state.exMap.get(exId)?.name || 'Unknown exercise';

function draftFor(w, exId) {
  const key = `${w.id}:${exId}`;
  if (ui.drafts[key]) return ui.drafts[key];
  const ex = state.exMap.get(exId);
  const cur = setsOf(w, exId);
  // Start from the last working set done today, else the last working set of last time.
  const prevWork = previousSets(state.workouts, exId, { excludeWorkoutId: w.id }).filter((s) => !s.warmup);
  const from = [...cur].reverse().find((s) => !s.warmup) || prevWork[prevWork.length - 1];
  const p = from ? { kg: from.kg, reps: from.reps ?? 10, sec: from.sec ?? 30 } : prefill({ timed: isTimed(ex) });
  ui.drafts[key] = { kg: p.kg, reps: p.reps, sec: p.sec, warmup: false, rpe: null, work: null };
  return ui.drafts[key];
}

const setupKey = (w, exId) => `${w.id}:${exId}`;
const needsSetup = (w, exId) => !ui.setupDone.has(setupKey(w, exId)) && setsOf(w, exId).length === 0;

function setText(s, ex) {
  const unit = unitOf(ex);
  if (isTimed(ex)) return `${s.sec ?? 0} sec${s.kg ? ` · ${fmtWeight(s.kg, unit)}` : ''}`;
  return `${fmtWeight(s.kg, unit)} × ${s.reps ?? 0}`;
}

export function renderWorkout(root, id, exId = null) {
  const w = !id || id === 'now' ? activeWorkout() : state.workouts.find((x) => x.id === id && !x.deleted);
  clearInterval(ui.clock);
  if (!w) {
    root.innerHTML = `<div class="page-head"><h1>Workout</h1><button class="help-btn" data-act="help" aria-label="How it works">?</button></div>` + (id && id !== 'now'
      ? `<div class="card"><p>This workout was not found (maybe deleted).</p></div>`
      : `<div class="card empty stack"><div class="ico">🏋️</div><p><b>No workout in progress.</b></p><p class="muted">Start one when you're at the gym. You'll add exercises as you go.</p>
         <button class="primary big" data-act="start">▶ Start workout</button></div>`);
    root.onclick = (e) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'start') startWorkout();
      if (a === 'help') openHelp('start');
    };
    return;
  }
  if (exId && state.exMap.has(exId)) renderFocus(root, w, exId);
  else renderOverview(root, w);
}

/* ---------- Overview: list of exercises in this workout ---------- */

function renderOverview(root, w) {
  const past = !!w.end;
  const list = entries(w);
  const sum = workoutSummary(w, state.exMap);
  root.innerHTML = `
    <div class="page-head">
      <div class="grow">
        <h1 style="margin:0">${past ? esc(fmtDate(w.start)) : 'Workout'}</h1>
        <div class="muted small">${past ? `${fmtTime(w.start)}–${fmtTime(w.end)} · ` : `<span id="elapsed">${formatDuration(Date.now() - toMs(w.start))}</span> · `}${sum.exercises} exercise${sum.exercises === 1 ? '' : 's'} · ${sum.workingSets} set${sum.workingSets === 1 ? '' : 's'}</div>
      </div>
      <button class="help-btn" data-act="help" aria-label="How it works">?</button>
      <button class="icon-btn" data-act="details" aria-label="Workout notes and details">⋯</button>
    </div>
    ${w.notes ? `<div class="card small" data-act="details">📝 ${esc(w.notes)}</div>` : ''}
    ${list.length ? '' : `<div class="card empty"><div class="ico">👇</div><p><b>Add your first exercise</b></p><p class="muted small">Search by name or pick a muscle. Missing one? Create it in a few seconds.</p></div>`}
    ${list.map((e) => {
      const ex = state.exMap.get(e.exerciseId);
      const sets = setsOf(w, e.exerciseId);
      const working = sets.filter((s) => !s.warmup).length;
      return `<div class="card ex${working ? ' done' : ''}" data-ex="${esc(e.exerciseId)}">
        <div class="ex-row">
          <div class="grow" data-act="open">
            <h3>${esc(exName(e.exerciseId))}</h3>
            <div class="ex-sum">${working ? esc(formatSetsShort(sets, { timed: isTimed(ex), unit: unitOf(ex) })) + (isTimed(ex) ? '' : ` <span class="muted">(${unitOf(ex)} × reps)</span>`) : 'Not started'}</div>
          </div>
          ${working ? `<span class="tag ok">✓ ${working}</span>` : ''}
          <button class="icon-btn ghost" data-act="menu" aria-label="Options">⋯</button>
        </div>
        <button class="${working ? '' : 'primary '}block" data-act="open" style="margin-top:.6rem">${working ? 'Continue ›' : 'Start ›'}</button>
      </div>`;
    }).join('')}
    <button class="big add-ex" data-act="add">＋ Add exercise</button>
    ${past
      ? `<button class="primary big" data-act="done" style="margin-top:.7rem">Done editing</button>`
      : `<button class="go big" data-act="finish" style="margin-top:.7rem" ${list.length ? '' : 'hidden'}>🏁 Finish workout</button>`}`;

  root.onclick = (ev) => {
    const exId = ev.target.closest('[data-ex]')?.dataset.ex;
    const act = ev.target.closest('[data-act]')?.dataset.act;
    switch (act) {
      case 'open': location.hash = focusHash(w, exId); break;
      case 'menu': openExerciseMenu(w, exId); break;
      case 'add': openPicker(w); break;
      case 'details': openDetails(w); break;
      case 'finish': finishWorkout(w); break;
      case 'done': go('#history'); break;
      case 'help': openHelp(w.sets?.length ? 'log' : 'start'); break;
      default:
    }
  };
  if (!past) ui.clock = setInterval(() => {
    const el = document.getElementById('elapsed');
    if (!el) { clearInterval(ui.clock); return; }
    el.textContent = formatDuration(Date.now() - toMs(w.start));
  }, 30000);
}

function openExerciseMenu(w, exId) {
  const list = entries(w);
  const i = list.findIndex((e) => e.exerciseId === exId);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${esc(exName(exId))}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">
      <button class="block" data-m="up" ${i <= 0 ? 'disabled' : ''}>↑ Move up</button>
      <button class="block" data-m="down" ${i >= list.length - 1 ? 'disabled' : ''}>↓ Move down</button>
      <button class="block" data-m="note">📝 Note for this workout</button>
      <button class="block" data-m="edit">✎ Edit exercise (name, muscles, kg/lb, setup)</button>
      <button class="block danger" data-m="remove">Remove from workout</button>
    </div>`);
  sheet.onclick = async (e) => {
    if (e.target.closest('[data-x="close"]')) { closeSheet(); return; }
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (!m) return;
    await closeSheet();
    if (m === 'up' || m === 'down') moveExercise(w, exId, m === 'up' ? -1 : 1);
    if (m === 'note') editEntryNote(w, exId);
    if (m === 'edit') openExerciseForm({ exercise: state.exMap.get(exId) });
    if (m === 'remove') removeExercise(w, exId);
  };
}

/* ---------- Focus: one exercise, setup → sets → rest ---------- */

function weightBlock(ex, d) {
  const unit = unitOf(ex);
  return `<div class="field-lbl"><span>Weight${ex?.type === 'dumbbell' ? ' (per hand)' : ''}</span>
      <span class="row" style="gap:.3rem"><span class="unit-toggle" role="group" aria-label="Unit">
        <button data-unit="kg" class="${unit === 'kg' ? 'on' : ''}">kg</button><button data-unit="lb" class="${unit === 'lb' ? 'on' : ''}">lb</button>
      </span><button class="info-btn ghost" data-tip="unit" aria-label="About units">ⓘ</button></span></div>
    <div class="stepper">
      <button data-step="kg:-1" aria-label="Less weight">−</button>
      <input data-field="kg" inputmode="decimal" value="${fmtNum(toDisplay(d.kg, unit))}" aria-label="Weight in ${unit}">
      <button data-step="kg:1" aria-label="More weight">+</button></div>
    ${isTimed(ex)
      ? `<div class="field-lbl"><span>Seconds</span></div><div class="stepper"><button data-step="sec:-1" aria-label="Fewer seconds">−</button><input data-field="sec" inputmode="numeric" value="${d.sec}" aria-label="Seconds"><button data-step="sec:1" aria-label="More seconds">+</button></div>`
      : `<div class="field-lbl"><span>Reps</span></div><div class="stepper"><button data-step="reps:-1" aria-label="Fewer reps">−</button><input data-field="reps" inputmode="numeric" value="${d.reps}" aria-label="Reps"><button data-step="reps:1" aria-label="More reps">+</button></div>`}`;
}

function lastTimeBox(w, exId, ex) {
  const prev = previousSets(state.workouts, exId, { excludeWorkoutId: w.id, before: w.end ? toMs(w.start) : null });
  if (!prev.length) return `<div class="last">First time doing this one. Pick a weight you can lift with good form.</div>`;
  return `<div class="last">Last time (${esc(fmtDate(prev[0].at, { day: 'numeric', month: 'short' }))}): <b>${esc(formatSetsShort(prev, { timed: isTimed(ex), unit: unitOf(ex) }))}</b>${isTimed(ex) ? '' : ` <span class="muted">(${unitOf(ex)} × reps)</span>`}</div>`;
}

function renderFocus(root, w, exId) {
  const ex = state.exMap.get(exId);
  const d = draftFor(w, exId);
  const sets = setsOf(w, exId);
  const working = sets.filter((s) => !s.warmup).length;
  const entry = entries(w).find((e) => e.exerciseId === exId);
  const rest = !w.end ? getRest() : null;
  const phase = needsSetup(w, exId) ? 'setup' : rest && rest.left > 0 ? 'rest' : 'sets';
  const unit = unitOf(ex);
  const target = isTimed(ex) ? `${fmtNum(toDisplay(d.kg, unit))} <small>${unit}</small> · ${d.sec} <small>sec</small>` : `${fmtNum(toDisplay(d.kg, unit))} <small>${unit}</small> × ${d.reps}`;
  const nextLabel = d.warmup ? 'Warm-up set' : `Set ${working + 1}`;
  document.body.classList.toggle('rest-big', phase === 'rest');

  const top = `<div class="focus-top">
      <button class="back" data-act="back">‹ All exercises</button>
      <span class="grow"></span>
      <button class="help-btn" data-act="help" aria-label="How it works">?</button>
    </div>
    <div class="focus-title">${esc(exName(exId))}</div>
    <div class="ex-meta" style="margin:0 .2rem .5rem">${esc(typeLabel(ex?.type))} · ${esc(musclesText(ex?.primaryMuscles))}${ex?.assisted ? ' · assistance as − weight' : ''}</div>`;

  const doneSets = sets.length ? `<div class="done-sets">${(() => { let n = 0; return sets.map((s) => `<button class="${s.warmup ? 'w' : ''}" data-set="${s.id}">${s.warmup ? 'W' : ++n}: ${esc(setText(s, ex))}</button>`).join(''); })()}</div>` : '';

  const changeFold = (open = false) => `<details class="fold" ${open ? 'open' : ''}><summary>✎ Change weight / reps</summary><div class="body">${weightBlock(ex, d)}</div></details>`;
  const moreFold = `<details class="fold"><summary>⋯ More options</summary><div class="body stack">
      <div class="options">
        <button class="toggle-chip warm${d.warmup ? ' on' : ''}" data-act="warmup" aria-pressed="${d.warmup}">${d.warmup ? '✓ ' : ''}Next set is a warm-up</button>
        <button class="info-btn ghost" data-tip="warmup" aria-label="About warm-up">ⓘ</button>
      </div>
      <div><div class="row"><span class="grow small" style="font-weight:700">How hard was it? (optional)</span><button class="info-btn ghost" data-tip="rpe" aria-label="About how hard">ⓘ</button></div>
        <div class="rpe-box"><div class="chips">${[6, 7, 8, 9, 10].map((r) => `<button class="chip${d.rpe === r ? ' on' : ''}" data-rpe="${r}">${r}</button>`).join('')}</div>
        <div class="row small muted" style="justify-content:space-between;margin-top:.3rem"><span>6 easy</span><span>8 ≈ 2 left</span><span>10 max</span></div></div></div>
      <button class="block" data-act="setup">⚙ Machine setup / note</button>
      <button class="block" data-act="note">📝 Note for this workout</button>
    </div></details>`;

  let body;
  if (phase === 'setup') {
    body = `<span class="phase setup">Step 1 · Setup</span>
      <div class="card stack">
        ${lastTimeBox(w, exId, ex)}
        <div><label>Machine setup (saved for next time)</label>
          <input data-field="setupNote" value="${esc(ex?.notes || '')}" placeholder="e.g. seat 4, back pad 2" autocomplete="off"></div>
        <div>${weightBlock(ex, d)}</div>
        <p class="hint">These values are used for every set. You can still change them between sets.</p>
      </div>
      <button class="primary huge" data-act="start-sets">Start sets ›</button>`;
  } else if (phase === 'rest') {
    const pct = Math.max(0, Math.min(100, (rest.left / rest.total) * 100));
    body = `<span class="phase rest">Resting</span>
      <div class="card hero resting">
        <div class="label">Rest</div>
        <div class="value" id="bigtime">${formatClock(rest.left)}</div>
        <div class="restprog"><span id="bigprog" style="width:${pct}%"></span></div>
        <div class="row" style="justify-content:center">
          <button data-act="rest-sub">−15 s</button><button data-act="rest-add">+15 s</button><button data-act="rest-skip">Skip rest</button>
        </div>
      </div>
      <div class="card" style="text-align:center"><div class="muted small" style="font-weight:700;text-transform:uppercase">Next · ${esc(nextLabel)}</div>
        <div style="font-size:1.6rem;font-weight:800;margin-top:.2rem">${target}</div>${doneSets}</div>
      ${changeFold()}
      ${moreFold}`;
  } else {
    const fired = rest && rest.left <= 0;
    body = `<span class="phase sets">Step 2 · Sets</span>
      <div class="card hero${fired ? ' go-now' : ''}">
        <div class="label">${fired ? '⏰ Rest over · ' : ''}${esc(nextLabel)}</div>
        <div class="value">${target}</div>
        ${ex?.notes ? `<div class="sub">📌 ${esc(ex.notes)}</div>` : ''}
        ${entry?.note ? `<div class="sub">📝 ${esc(entry.note)}</div>` : ''}
        ${doneSets}
      </div>
      <button class="go huge" data-act="log">✓ Done · save ${d.warmup ? 'warm-up' : `set ${working + 1}`}</button>
      <p class="hint" style="text-align:center">${working ? 'Tap a set above to fix it.' : 'Do the set, then tap Done. The rest timer starts by itself.'}</p>
      ${changeFold()}
      ${moreFold}
      <div class="grid2" style="margin-top:.4rem">
        <button class="block" data-act="back">✓ Exercise done</button>
        <button class="block" data-act="add">＋ Next exercise</button>
      </div>`;
  }
  root.innerHTML = top + body;

  // Keep the big timer moving; switch phase when the rest ends or is skipped.
  let lastPhase = phase;
  onRestTick((r) => {
    const ph = needsSetup(w, exId) ? 'setup' : r && r.left > 0 && !w.end ? 'rest' : 'sets';
    if (ph !== lastPhase) { lastPhase = ph; renderFocus(root, w, exId); return; }
    if (ph === 'rest') {
      const t = document.getElementById('bigtime');
      const pb = document.getElementById('bigprog');
      if (t) t.textContent = formatClock(r.left);
      if (pb) pb.style.width = `${Math.max(0, Math.min(100, (r.left / r.total) * 100))}%`;
    }
  });

  root.onclick = (ev) => onFocusClick(ev, root, w, exId);
  root.oninput = (ev) => {
    const f = ev.target.dataset.field;
    if (!f || f === 'setupNote') return;
    const dd = draftFor(w, exId);
    if (f === 'kg') dd.kg = fromDisplay(num(ev.target.value, toDisplay(dd.kg, unitOf(ex))), unitOf(ex));
    else dd[f] = Math.max(0, num(ev.target.value, dd[f]));
  };
  root.onchange = (ev) => {
    const f = ev.target.dataset.field;
    if (f && f !== 'setupNote' && !needsSetup(w, exId)) rerenderFocus(root, w, exId);
  };
}

function rerenderFocus(root, w, exId) {
  // Keep the folds open while adjusting.
  const open = [...root.querySelectorAll('details.fold')].map((x) => x.open);
  renderFocus(root, w, exId);
  [...root.querySelectorAll('details.fold')].forEach((x, i) => { if (open[i]) x.open = true; });
}

async function persist(w) {
  return safely(() => save('workouts', w));
}

// Saves a field of the exercise (an overlay record for library exercises, see DECISIONS.md).
async function patchExercise(exId, patch) {
  const ex = state.exMap.get(exId);
  if (!ex) return;
  const rec = state.exercises.find((x) => x.id === exId) || { id: exId, source: 'library' };
  await safely(() => save('exercises', { ...rec, ...patch }));
}

function readInputs(root, w, exId) {
  const ex = state.exMap.get(exId);
  const d = draftFor(w, exId);
  const kgEl = root.querySelector('[data-field="kg"]');
  if (kgEl) d.kg = fromDisplay(num(kgEl.value, toDisplay(d.kg, unitOf(ex))), unitOf(ex));
  for (const f of ['reps', 'sec']) {
    const el = root.querySelector(`[data-field="${f}"]`);
    if (el) d[f] = Math.max(0, Math.round(num(el.value, d[f])));
  }
}

function backToOverview(w) {
  // Return to the overview without leaving the focus screen in the back-button history.
  location.replace(overviewHash(w));
}

async function onFocusClick(ev, root, w, exId) {
  const t = ev.target;
  const act = t.closest('[data-act]')?.dataset.act;
  const ex = state.exMap.get(exId);
  const d = draftFor(w, exId);

  const tip = t.closest('[data-tip]')?.dataset.tip;
  if (tip) { toast(TIPS[tip], 5000); return; }
  const unit = t.closest('[data-unit]')?.dataset.unit;
  if (unit) {
    readInputs(root, w, exId);
    if (unitOf(ex) !== unit) { await patchExercise(exId, { unit }); toast(`${ex.name}: now in ${unit}`); }
    return;
  }
  const step = t.closest('[data-step]')?.dataset.step;
  if (step) {
    const [field, dir] = step.split(':');
    const input = root.querySelector(`[data-field="${field}"]`);
    if (field === 'kg') {
      const u = unitOf(ex);
      let v = Math.round((toDisplay(d.kg, u) + Number(dir) * stepFor(ex)) * 100) / 100;
      if (!ex?.assisted) v = Math.max(0, v);
      d.kg = fromDisplay(v, u);
      input.value = fmtNum(v);
    } else {
      const v = Math.max(0, num(d[field]) + Number(dir) * (field === 'sec' ? 5 : 1));
      d[field] = v;
      input.value = v;
    }
    // Update the big "next set" value (not needed during setup, where the steppers are the display).
    if (!needsSetup(w, exId)) rerenderFocus(root, w, exId);
    return;
  }
  const rpe = t.closest('[data-rpe]')?.dataset.rpe;
  if (rpe) { d.rpe = d.rpe === Number(rpe) ? null : Number(rpe); rerenderFocus(root, w, exId); return; }
  const setId = t.closest('[data-set]')?.dataset.set;
  if (setId) { openSetEditor(w, setId); return; }

  switch (act) {
    case 'back': backToOverview(w); break;
    case 'help': openHelp('log'); break;
    case 'start-sets': {
      readInputs(root, w, exId);
      const note = root.querySelector('[data-field="setupNote"]')?.value.trim() ?? '';
      if (note !== (ex?.notes || '')) await patchExercise(exId, { notes: note });
      ui.setupDone.add(setupKey(w, exId));
      unlockAudio();
      renderFocus(root, w, exId);
      break;
    }
    case 'log': readInputs(root, w, exId); logSet(w, exId); break;
    case 'warmup':
      readInputs(root, w, exId);
      if (!d.warmup) { d.work = { kg: d.kg, reps: d.reps, sec: d.sec }; d.warmup = true; } else { Object.assign(d, d.work || {}); d.warmup = false; d.work = null; }
      rerenderFocus(root, w, exId);
      break;
    case 'rest-add': addRest(15); break;
    case 'rest-sub': addRest(-15); break;
    case 'rest-skip': stopRest(); break;
    case 'setup': openExerciseForm({ exercise: ex }); break;
    case 'note': editEntryNote(w, exId); break;
    case 'add': openPicker(w); break;
    default:
  }
}

async function logSet(w, exId) {
  unlockAudio();
  const ex = state.exMap.get(exId);
  const unit = unitOf(ex);
  const d = draftFor(w, exId);
  let at = isoLocal();
  if (w.end) {
    // Adding to a past workout: place the set just after the last one, inside the workout.
    const lastMs = Math.max(toMs(w.start), ...(w.sets || []).map((s) => toMs(s.at)));
    at = isoLocal(new Date(lastMs + 60000));
    if (toMs(at) > toMs(w.end)) w.end = at;
  }
  const set = { id: uuid(), exerciseId: exId, kg: d.kg, warmup: !!d.warmup, at };
  if (unit !== 'kg') set.unit = unit; // unit the weight was entered in (kg is still the stored value)
  if (isTimed(ex)) set.sec = d.sec; else set.reps = d.reps;
  if (d.rpe) set.rpe = d.rpe;
  w.sets = [...(w.sets || []), set];
  if (!w.exercises.some((e) => e.exerciseId === exId)) w.exercises.push({ exerciseId: exId, note: '' });
  const number = setsOf(w, exId).filter((s) => !s.warmup).length;
  // Next set keeps the chosen values; after a warm-up, go back to the working values.
  const prevDraft = { ...d };
  d.rpe = null;
  if (d.warmup) { Object.assign(d, d.work || {}); d.warmup = false; d.work = null; }
  const rest = !w.end && !set.warmup && state.settings.restTimerSec > 0;
  if (rest) startRest(state.settings.restTimerSec); // before saving, so the re-render shows the rest screen
  const ok = await persist(w);
  if (!ok) { w.sets = w.sets.filter((s) => s.id !== set.id); Object.assign(d, prevDraft); if (rest) stopRest(); return; }
  toast(set.warmup ? '✓ Warm-up saved' : `✓ Set ${number} saved`, 1500);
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
  const unit = unitOf(ex);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Edit set · ${esc(exName(s.exerciseId))}</h3><button class="ghost icon-btn" data-x="close">✕</button></div>
    <div class="stack">
      <div class="grid2">
        <div><label>Weight, ${unit}${ex?.type === 'dumbbell' ? ' (per hand)' : ''}</label><input id="kg" inputmode="decimal" value="${fmtNum(toDisplay(s.kg, unit))}"></div>
        ${timed ? `<div><label>Seconds</label><input id="sec" inputmode="numeric" value="${s.sec ?? 0}"></div>`
                : `<div><label>Reps</label><input id="reps" inputmode="numeric" value="${s.reps ?? 0}"></div>`}
      </div>
      <label class="check"><input type="checkbox" id="warm" ${s.warmup ? 'checked' : ''}> Warm-up</label>
      <div><label>How hard? (optional, 10 = max)</label><select id="rpe"><option value="">—</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => `<option ${s.rpe === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      <div><label>Note</label><input id="note" value="${esc(s.note || '')}"></div>
      <button class="go big" id="save">Save changes</button>
      <button class="block danger" id="del">Delete set</button>
    </div>`);
  sheet.onclick = (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); };
  $('#save', sheet).onclick = async () => {
    const typed = num($('#kg', sheet).value, NaN);
    if (Number.isFinite(typed) && typed !== toDisplay(s.kg, unit)) {
      s.kg = fromDisplay(typed, unit);
      if (unit !== 'kg') s.unit = unit; else delete s.unit;
    }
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
  if (!entries(w).some((e) => e.exerciseId === exId)) {
    w.exercises = [...entries(w), { exerciseId: exId, note: '' }];
    persist(w);
  }
  location.hash = focusHash(w, exId);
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
