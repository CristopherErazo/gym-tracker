// Workout screen.
//   #workout                    overview of the in-progress workout
//   #workout/<id>               overview of a past workout (from History)
//   #workout/<now|id>/<exId>    one exercise, in three phases: setup → sets → rest
import { state, save, activeWorkout, activePlan, livePlans, trainingLog } from '../store.js';
import { MUSCLES } from '../logic/constants.js';
import { previousSets, formatSetsShort, prefill, workoutSummary, targetSetsFor } from '../logic/stats.js';
import { unitOf, fmtNum, stepFor, shownWeight, storedWeight, fmtLoad, isAssisted, sideLabel, totalLoadText } from '../logic/units.js';
import { RIR_OPTIONS, rirLabel, effortText } from '../logic/effort.js';
import { isCardio, CARDIO_FIELDS, cardioText } from '../logic/cardio.js';
import { targetIdOf, resolveWorkouts } from '../logic/merges.js';
import { searchExercises, CARDIO } from '../logic/exercises.js';
import { workoutProgress, regionCoverage } from '../logic/coverage.js';
import { feltText } from '../logic/felt.js';
import { suggestNext, lastWorkSet, progressOf } from '../logic/progress.js';
import { BLOCK_KINDS, blockOf, blockMinutes, endRunningBlocks } from '../logic/blocks.js';
import { isoLocal, toMs, formatDuration, formatClock, localDateKey } from '../logic/time.js';
import { uuid } from '../logic/ids.js';
import {
  esc, $, muscleLabel, musclesText, mainMusclesText, typeLabel, openSheet, closeSheet, toast, safely, fmtDate, fmtTime,
  toLocalInput, fromLocalInput, num, go,
} from './common.js';
import { openExerciseForm } from './exercise-form.js';
import { openExercisePicker } from './exercise-picker.js';
import { startDrag, moved } from './drag.js';
import { startButtons, onStartClick, sessionLabel, planOf, timing } from './cycle.js';
import { REGION_IDS, regionLabel, muscleWeightsOf, groupsFromWeights } from '../logic/muscles.js';
import { exerciseMap, coverageMap, mapLegend, progressMap, progressLegend, vsPlanMap, vsPlanLegend, regionAt } from './bodymap.js';
import { compareWithPlan } from '../logic/vsplan.js';
import { rememberPlace } from './backbar.js';
import { feltButton, openFelt, feltOffer, onFeltOffer } from './felt.js';
import { earlyHint, onEarlyClick } from './early.js';
import { figureButton, openFigure, thumb, paintThumbs } from './figure.js';
import { readinessCard, onReadinessClick, openReadiness, painTags, openPain } from './wellbeing.js';
import { openNoteSheet } from './feedback.js';
import { lastPain, painText, levelText } from '../logic/wellbeing.js';
import { muscleTags } from './muscle-picker.js';
import { openHelp, TIPS } from './help.js';
import { startRest, stopRest, addRest, unlockAudio, onRestTick, getRest } from '../timer.js';
import { currentCycle, cycleStatus, repsText, swapItem, sessionOf, plannedItems } from '../logic/plans.js';
import { remainingMs, estimateText } from '../logic/timing.js';
import { partnerOf, canPair, tidy, pairUp, unpair, moveItem, afterSet } from '../logic/supersets.js';
import { supersetTag, supersetButton, openPairPicker } from './superset.js';

// UI-only state (not data). Drafts hold the values for the next set, weight in kg (converted for display).
// Once set up, the draft stays as chosen for every following set until the user changes it.
const ui = { drafts: {}, setupDone: new Set(), clock: null, rirOpen: null, vsPlan: false }; // rirOpen: id of the set whose "reps left" is being changed

const isTimed = (ex) => ex?.measure === 'time';
const fmtOpts = (ex) => ({ timed: isTimed(ex), unit: unitOf(ex), assisted: isAssisted(ex), cardio: isCardio(ex) });
const unitHint = (ex) => (isTimed(ex) || isCardio(ex) ? '' : ` <span class="muted">(${isAssisted(ex) ? `assist ${unitOf(ex)}` : unitOf(ex)} × reps)</span>`);

// Whole-workout clock: 12:05, or 1:02:05 after an hour.
function fmtElapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(s % 60).padStart(2, '0')}`;
}
const clockHtml = (w) => (w.end ? '' : `<span class="wclock" aria-label="Workout time">⏱ <span id="elapsed">${fmtElapsed(Date.now() - toMs(w.start))}</span></span>`);
function startClock(w) {
  if (w.end) return;
  ui.clock = setInterval(() => {
    const el = document.getElementById('elapsed');
    if (!el) { clearInterval(ui.clock); return; }
    el.textContent = fmtElapsed(Date.now() - toMs(w.start));
    for (const s of document.querySelectorAll('[data-since]')) s.textContent = fmtElapsed(Date.now() - toMs(s.dataset.since));
  }, 1000);
}
const wKey = (w) => (w.end ? w.id : 'now');
const overviewHash = (w) => (w.end ? `#workout/${encodeURIComponent(w.id)}` : '#workout');
const focusHash = (w, exId) => `#workout/${wKey(w)}/${encodeURIComponent(exId)}`;

function entries(w) {
  const list = [...(w.exercises || [])];
  const seen = new Set(list.map((e) => e.exerciseId));
  for (const s of w.sets || []) if (!seen.has(s.exerciseId)) { seen.add(s.exerciseId); list.push({ exerciseId: s.exerciseId, note: '' }); }
  return list;
}

// Cardio has its own block at the top of the list, so it also comes first in the order.
const isCardioEntry = (e) => isCardio(state.exMap.get(e.exerciseId));
const cardioFirst = (list) => [...list.filter(isCardioEntry), ...list.filter((e) => !isCardioEntry(e))];
const ordered = (w) => cardioFirst(entries(w));

const setsOf = (w, exId) => (w.sets || []).filter((s) => s.exerciseId === exId).sort((a, b) => toMs(a.at) - toMs(b.at));
const entryOf = (w, exId) => entries(w).find((e) => e.exerciseId === exId);
const countsAs = (exId) => targetIdOf(exId, state.exMap); // the exercise it was merged into, else itself
const exName = (exId) => state.exMap.get(exId)?.name || 'Unknown exercise';

// Working sets planned for today: from the session of the cycle, else the exercise's own number.
const plannedTarget = (w, exId) => entryOf(w, exId)?.plannedSets || targetSetsFor(state.exMap.get(exId), state.settings);

// Weight and reps to try today, calculated from past workouts. Not for past workouts, and only if the user wants it.
const suggestionFor = (w, ex) => (w.end || !ex || state.settings.suggestLoads === false ? null
  : suggestNext(ex, trainingLog(), { entry: entryOf(w, ex.id), settings: state.settings, excludeWorkoutId: w.id }));
const sameValues = (a, b) => Math.abs(a.kg - b.kg) < 0.01 && a.reps === b.reps;

function draftFor(w, exId) {
  const key = `${w.id}:${exId}`;
  const ex = state.exMap.get(exId);
  const cur = setsOf(w, exId);
  if (ui.drafts[key]) {
    // Until the sets start, a new unit or step also changes the suggestion; values the user picked stay.
    const d = ui.drafts[key];
    if (d.suggestion && !cur.length) {
      const old = d.suggestion;
      d.suggestion = suggestionFor(w, ex);
      if (d.suggestion && sameValues(d, old)) Object.assign(d, { kg: d.suggestion.kg, reps: d.suggestion.reps });
    }
    return d;
  }
  // Start from the last working set done today, else the last working set of last time.
  // Sets to failure are skipped if possible: their reps are a test result, not the plan.
  const from = lastWorkSet(cur) || lastWorkSet(previousSets(trainingLog(), countsAs(exId), { excludeWorkoutId: w.id }));
  const p = from ? { kg: from.kg ?? 0, reps: from.reps ?? 10, sec: from.sec ?? 30 } : prefill({ timed: isTimed(ex) });
  const entry = entryOf(w, exId);
  if (!from && entry?.repMin) p.reps = Math.max(entry.repMin, Math.min(entry.repMax, p.reps));
  // The first set starts from the suggestion; sets already done today win over it.
  const suggestion = cur.length ? null : suggestionFor(w, ex);
  if (suggestion) Object.assign(p, { kg: suggestion.kg, reps: suggestion.reps });
  // Cardio starts from last time's values (all optional).
  const cardio = {};
  if (isCardio(ex) && from) for (const f of CARDIO_FIELDS) if (Number.isFinite(from[f.key])) cardio[f.key] = from[f.key];
  ui.drafts[key] = {
    kg: p.kg, reps: p.reps, sec: p.sec, warmup: false, toFailure: false, work: null, cardio, suggestion,
    setupNote: ex?.notes || '', // typed machine setup; kept here so a re-render never loses it
    target: plannedTarget(w, exId), // planned working sets (today)
  };
  return ui.drafts[key];
}

const setupKey = (w, exId) => `${w.id}:${exId}`;
const needsSetup = (w, exId) => !isCardio(state.exMap.get(exId)) && !ui.setupDone.has(setupKey(w, exId)) && setsOf(w, exId).length === 0;
const workingCount = (w, exId) => setsOf(w, exId).filter((s) => !s.warmup).length;

function phaseOf(w, exId, rest) {
  if (needsSetup(w, exId)) return 'setup';
  if (rest && rest.left > 0 && !w.end) return 'rest';
  const d = draftFor(w, exId);
  if (!d.warmup && workingCount(w, exId) >= d.target) return 'complete';
  return 'sets';
}

function setText(s, ex) {
  if (isCardio(ex)) return cardioText(s);
  const effort = effortText(s) ? ` · ${effortText(s)}` : '';
  if (isTimed(ex)) return `${s.sec ?? 0} sec${s.kg ? ` · ${fmtLoad(s.kg, ex)}` : ''}${effort}`;
  return `${fmtLoad(s.kg, ex)} × ${s.reps ?? 0}${effort}`;
}

export function renderWorkout(root, id, exId = null) {
  const w = !id || id === 'now' ? activeWorkout() : state.workouts.find((x) => x.id === id && !x.deleted);
  clearInterval(ui.clock);
  root.onpointerdown = null;
  if (!w) {
    root.innerHTML = `<div class="page-head"><h1>Workout</h1><button class="help-btn" data-act="help" aria-label="How it works">?</button></div>` + (id && id !== 'now'
      ? `<div class="card"><p>This workout was not found (maybe deleted).</p></div>`
      : `<div class="card empty stack"><div class="ico">🏋️</div><p><b>No workout in progress.</b></p><p class="muted">Start one when you're at the gym. You'll add exercises as you go.</p>
         ${startButtons()}</div>`);
    root.onclick = (e) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'help') openHelp('start'); else onStartClick(e);
    };
    return;
  }
  if (!w.end) rememberPlace(w, exId && state.exMap.has(exId) ? exId : null);
  if (exId && state.exMap.has(exId)) renderFocus(root, w, exId);
  else renderOverview(root, w);
}

/* ---------- Overview: list of exercises in this workout ---------- */

function renderOverview(root, w) {
  const past = !!w.end;
  const all = entries(w);
  const list = all.filter((e) => !isCardioEntry(e));
  const sum = workoutSummary(w, state.exMap);
  const cardio = all.some(isCardioEntry);
  const current = currentExercise(w, list);
  root.innerHTML = `
    <div class="page-head">
      <div class="grow">
        <h1 style="margin:0">${past ? esc(fmtDate(w.start)) : w.planId ? esc(sessionLabel(planOf(w), w.sessionId)) : 'Workout'}</h1>
        <div class="muted small">${past ? `${fmtTime(w.start)}–${fmtTime(w.end)} · ${sum.exercises} exercise${sum.exercises === 1 ? '' : 's'} · ` : ''}${sum.workingSets} set${sum.workingSets === 1 ? '' : 's'}${timeLeft(w, all)}</div>
      </div>
      ${clockHtml(w)}
      <button class="help-btn" data-act="help" aria-label="How it works">?</button>
      <button class="icon-btn" data-act="details" aria-label="Workout notes and details">⋯</button>
    </div>
    ${past ? planLine(w) + readinessCard(w) : ''}
    ${painTags(w)}
    ${w.notes ? `<div class="card small" data-act="details">📝 ${esc(w.notes)}</div>` : ''}
    ${past && workoutMap(w) ? `<div class="card stack">${workoutMap(w)}</div>` : ''}
    ${toolRow(w, cardio)}
    ${cardio ? cardioCard(w) : ''}
    ${blockOf(w, 'warmup') ? blockCard(w, 'warmup') : ''}
    ${list.length ? '' : `<div class="card empty stack"><div class="ico">👇</div><p><b>Add your first exercise</b></p><p class="muted small">Search by name or pick a muscle. Missing one? Create it in a few seconds.</p></div>`}
    ${list.map((e) => exerciseCard(w, list, e, e.exerciseId === current)).join('')}
    <button class="big add-ex" data-act="add">＋ Add exercise</button>
    ${all.length || blockOf(w, 'stretch') ? blockCard(w, 'stretch') : ''}
    ${past
      ? `<button class="primary big" data-act="done" style="margin-top:.7rem">Done editing</button>`
      : `<button class="go big" data-act="finish" style="margin-top:.7rem" ${all.length || (w.blocks || []).length ? '' : 'hidden'}>🏁 Finish workout</button>`}`;

  paintThumbs(root);
  root.onpointerdown = (ev) => {
    const handle = ev.target.closest('[data-drag]');
    if (handle) startDrag(ev, handle, root, (from, to) => { w.exercises = tidy([...all.filter(isCardioEntry), ...moved(list, from, to)]); persist(w); });
  };
  root.onclick = (ev) => {
    if (onReadinessClick(ev, w, { persist, redraw: () => renderOverview(root, w) })) return;
    if (onMapView(ev, w)) return;
    const pic = ev.target.closest('[data-thumb]')?.dataset.thumb;
    if (pic) { openFigure(state.exMap.get(pic)); return; }
    const pain = ev.target.closest('[data-pain]')?.dataset.pain;
    if (pain) { openPain(w, persist, { id: pain }); return; }
    const exId = ev.target.closest('[data-ex]')?.dataset.ex;
    const act = ev.target.closest('[data-act]')?.dataset.act;
    const kind = ev.target.closest('[data-kind]')?.dataset.kind;
    switch (act) {
      case 'block-start': startBlock(w, kind); break;
      case 'block-finish': finishBlock(w, kind); break;
      case 'block-edit': editBlock(w, kind); break;
      case 'open': location.hash = focusHash(w, exId); break;
      case 'menu': openExerciseMenu(w, exId); break;
      case 'add': openPicker(w); break;
      case 'details': openDetails(w); break;
      case 'finish': finishWorkout(w); break;
      case 'done': go('#history'); break;
      case 'help': openHelp(w.sets?.length ? 'log' : 'start'); break;
      case 'cardio-add': openCardio(w); break;
      case 'progress-map': openProgressMap(w); break;
      case 'ready': openReadiness(w, persist); break;
      default:
    }
  };
  startClock(w);
}

// The exercise being done: the unfinished one with the latest set, else the first unfinished one.
function currentExercise(w, list) {
  if (w.end) return null;
  const open = list.map((e) => e.exerciseId).filter((id) => workingCount(w, id) < draftFor(w, id).target);
  const lastAt = (id) => Math.max(0, ...setsOf(w, id).map((s) => toMs(s.at)));
  return [...open].sort((a, b) => lastAt(b) - lastAt(a))[0] || null;
}

// One exercise of the list: what to do on the left, its picture large on the right.
function exerciseCard(w, list, e, isCurrent) {
  const id = e.exerciseId;
  const ex = state.exMap.get(id);
  const sets = setsOf(w, id);
  const working = sets.filter((s) => !s.warmup).length;
  const { target } = draftFor(w, id);
  const complete = working >= target;
  const start = complete ? '✓ Done' : working ? '▶ Continue' : '▶ Start';
  return `<div class="card ex big-ex${complete ? ' done' : ''}${isCurrent ? ' now' : ''}" data-ex="${esc(id)}" data-act="open">
    ${list.length > 1 ? '<button class="drag ghost" data-drag aria-label="Drag to reorder">⠿</button>' : ''}
    <div class="grow">
      <h3>${esc(exName(id))}</h3>${supersetTag(list, id)}
      <b class="ex-plan">${esc(planText(w, id) || `${target} set${target === 1 ? '' : 's'}`)}</b>
      ${working ? `<div class="ex-sum">${esc(formatSetsShort(sets, fmtOpts(ex)))}${unitHint(ex)}</div>` : ''}
      <div class="dots" aria-label="${working} of ${target} sets">${dotsHtml(working, target)}</div>${mergedLine(id)}${e.felt ? `<div class="ex-sum">💪 ${esc(feltText(e.felt))}</div>` : ''}
      <button class="start-pill" data-act="open">${start}</button>
    </div>
    ${thumb(ex)}
    <button class="icon-btn ghost more" data-act="menu" aria-label="Options">⋯</button>
  </div>`;
}

// The optional extras in one row. What has been added gets its own card below instead.
function toolRow(w, hasCardio) {
  const tools = [
    !w.end && state.exMap.size && (w.exercises || []).length && '<button data-act="progress-map">💪 Muscles</button>',
    !hasCardio && '<button data-act="cardio-add">🏃 Cardio</button>',
    !blockOf(w, 'warmup') && `<button data-kind="warmup" data-act="${w.end ? 'block-edit' : 'block-start'}">🔥 Warm-up</button>`,
    !w.end && state.settings.askReadiness !== false && `<button data-act="ready">${w.readiness ? '✓' : '😴'} Feel</button>`,
  ].filter(Boolean);
  return tools.length ? `<div class="tool-row">${tools.join('')}</div>` : '';
}

// Shown in past workouts for an exercise that was merged later.
const mergedLine = (exId) => (countsAs(exId) === exId ? '' : `<div class="ex-sum">counts as ${esc(exName(countsAs(exId)))}</div>`);

const dotsHtml = (done, target) => Array.from({ length: Math.max(done, target) }, (_, i) => `<i class="${i < done ? 'on' : ''}${i >= target ? ' extra' : ''}"></i>`).join('');


/* ---------- Muscles of today's workout ---------- */

const progressNow = (w) => workoutProgress(entries(w).map((e) => ({ exerciseId: e.exerciseId, target: draftFor(w, e.exerciseId).target })), w.sets || [], state.exMap);
const regionsIn = (p, ...states) => REGION_IDS.filter((r) => states.includes(p[r].state)).sort((a, b) => (p[b].planned - p[b].done) - (p[a].planned - p[a].done));
const setsLeft = (x) => fmtNum(x.planned - x.done);

// What today's list trains, done and still to do. Exercises added to the plan count too.
function openProgressMap(w) {
  const p = progressNow(w);
  let sel = null;
  const list = regionsIn(p, 'left', 'part', 'done');
  const row = (r) => `<span>${esc(regionLabel(r))}</span><span class="bar"><span style="width:${Math.min(100, (p[r].done / p[r].planned) * 100)}%;background:var(--bm-${p[r].state === 'done' ? 'full' : 'part'})"></span></span><b>${fmtNum(p[r].done)} / ${fmtNum(p[r].planned)}</b>`;
  const body = () => `${progressMap(p, { tappable: true, selected: sel })}${progressLegend()}
      <div class="bm-detail" aria-live="polite">${sel ? `<b>${esc(regionLabel(sel))}: ${p[sel].planned ? `${fmtNum(p[sel].done)} of ${fmtNum(p[sel].planned)} sets` : 'not in this workout'}</b>
        <div class="small muted">${p[sel].by.map((b) => `${esc(exName(b.exerciseId))} ${fmtNum(b.done)}/${fmtNum(b.planned)}`).join(' · ')}</div>` : '<b>Tap a muscle to see its exercises</b>'}</div>`;
  const sheet = openSheet(`<div class="sheet-head"><h3 class="grow">Muscles of this workout</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack"><div id="pmap">${body()}</div><div class="bm-list">${list.map(row).join('')}</div>
      <p class="hint">Sets done of today's list, with everything you added. Helping muscles count ½ or ¼ set. What the whole cycle is missing: Today → Muscles.</p></div>`);
  sheet.onclick = (e) => {
    if (e.target.closest('[data-x="close"]')) { closeSheet(); return; }
    if (!e.target.closest('.bodymap')) return;
    const r = regionAt(e);
    sel = r === sel ? null : r;
    $('#pmap', sheet).innerHTML = body();
  };
}

/* ---------- Cardio, before the warm-up ---------- */

function cardioCard(w) {
  const list = entries(w).filter(isCardioEntry);
  if (!list.length) return `<button class="block block-start cardio" data-act="cardio-add">🏃 ${w.end ? 'Add cardio' : 'Start with cardio'}</button>`;
  return `<div class="card blk cardio"><div class="row"><b class="grow">🏃 Cardio</b><button class="small" data-act="cardio-add">＋ Another</button></div>
    ${list.map((e) => {
    const ex = state.exMap.get(e.exerciseId);
    const sets = setsOf(w, e.exerciseId);
    return `<div class="ex-row" data-ex="${esc(e.exerciseId)}"><div class="grow" data-act="open"><b>${esc(exName(e.exerciseId))}</b>
        <div class="ex-sum">${sets.length ? esc(formatSetsShort(sets, fmtOpts(ex)) || sets.map(cardioText).join(' | ')) : 'Not logged yet'}</div></div>
        ${sets.length ? '<span class="tag ok">✓</span>' : '<button class="primary" data-act="open">Log ›</button>'}
        <button class="icon-btn ghost" data-act="menu" aria-label="Options">⋯</button></div>`;
  }).join('')}</div>`;
}

// One tap on the machine; the ones used most recently come first.
function openCardio(w) {
  const added = new Set(entries(w).map((e) => e.exerciseId));
  const last = (id) => Math.max(0, ...trainingLog().filter((x) => !x.deleted).flatMap((x) => (x.sets || []).filter((s) => s.exerciseId === id).map((s) => toMs(s.at))));
  const list = searchExercises(state.exMap, { muscle: CARDIO }).sort((a, b) => last(b.id) - last(a.id));
  const sheet = openSheet(`<div class="sheet-head"><h3 class="grow">🏃 Which machine?</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">${list.map((e) => `<button class="block" data-pick="${esc(e.id)}">${esc(e.name)}${added.has(e.id) ? ' <span class="tag">added</span>' : ''}</button>`).join('')}
      <button class="block ghost" data-x="new">＋ Another kind of cardio</button></div>`);
  sheet.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    const id = e.target.closest('[data-pick]')?.dataset.pick;
    if (x === 'new') { openExerciseForm({ presetMuscle: CARDIO, onSaved: (ex) => ex && addToWorkout(w, ex.id) }); return; }
    if (x || id) await closeSheet();
    if (id) addToWorkout(w, id);
  };
}

/* ---------- Warm-up and stretching blocks ---------- */

function blockCard(w, kind) {
  const { label, icon } = BLOCK_KINDS[kind];
  const b = blockOf(w, kind);
  if (!b) {
    return `<button class="block block-start" data-kind="${kind}" data-act="${w.end ? 'block-edit' : 'block-start'}">${icon} ${w.end ? `Add ${label.toLowerCase()}` : `Start ${label.toLowerCase()}`}</button>`;
  }
  const details = [esc(musclesText(b.muscles)), b.note ? esc(b.note) : ''].filter(Boolean).join(' · ');
  if (!b.end) {
    return `<div class="card blk running" data-kind="${kind}">
      <div class="row"><b class="grow">${icon} ${label}</b><span class="blk-time" data-since="${esc(b.start)}">${fmtElapsed(Date.now() - toMs(b.start))}</span></div>
      ${details ? `<div class="small muted" style="margin-top:.3rem">${details}</div>` : ''}
      <div class="grid2" style="margin-top:.6rem"><button class="go" data-act="block-finish">■ Finish</button><button data-act="block-edit">✎ Details</button></div>
    </div>`;
  }
  return `<div class="card blk" data-kind="${kind}" data-act="block-edit">
    <div class="row"><b class="grow">${icon} ${label}</b><span class="tag ok">✓ ${blockMinutes(b)} min</span></div>
    ${details ? `<div class="small muted" style="margin-top:.3rem">${details}</div>` : `<div class="small muted" style="margin-top:.3rem">${fmtTime(b.start)}–${fmtTime(b.end)} · tap to add muscles or a note</div>`}
  </div>`;
}

function startBlock(w, kind) {
  const now = isoLocal();
  endRunningBlocks(w, now); // only one block runs at a time
  w.blocks = [...(w.blocks || []), { id: uuid(), kind, start: now, muscles: [], note: '' }];
  persist(w);
}

function finishBlock(w, kind) {
  const b = blockOf(w, kind);
  if (!b || b.end) return;
  b.end = isoLocal();
  persist(w);
  toast(`✓ ${BLOCK_KINDS[kind].label}: ${blockMinutes(b)} min`);
}

function editBlock(w, kind) {
  const { label, icon } = BLOCK_KINDS[kind];
  const existing = blockOf(w, kind);
  const b = existing || { id: uuid(), kind, start: w.end ? w.start : isoLocal(), end: w.end ? w.start : null, muscles: [], note: '' };
  const picked = new Set(b.muscles || []);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${icon} ${label}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">
      <div><label>Muscles / areas (optional)</label><div class="chips">${MUSCLES.map((m) => `<button type="button" class="chip${picked.has(m) ? ' on' : ''}" data-m="${m}">${esc(muscleLabel(m))}</button>`).join('')}</div></div>
      <div><label>What did you do? (optional)</label><textarea id="note" placeholder="e.g. 5 min bike, arm circles, band pull-aparts">${esc(b.note || '')}</textarea></div>
      <div class="grid2">
        <div><label>Start</label><input type="datetime-local" id="start" value="${toLocalInput(b.start)}"></div>
        <div><label>End</label><input type="datetime-local" id="end" value="${b.end ? toLocalInput(b.end) : ''}"></div>
      </div>
      <p class="muted small">Doesn't count toward weekly muscle sets. ${b.end ? '' : 'Leave End empty while it is still running.'}</p>
      <button class="primary big" id="save">Save</button>
      ${existing ? `<button class="block danger" id="del">Delete ${label.toLowerCase()}</button>` : ''}
    </div>`);
  sheet.onclick = (e) => {
    if (e.target.closest('[data-x="close"]')) { closeSheet(); return; }
    const m = e.target.closest('[data-m]');
    if (m) { m.classList.toggle('on'); m.classList.contains('on') ? picked.add(m.dataset.m) : picked.delete(m.dataset.m); }
  };
  $('#save', sheet).onclick = async () => {
    const st = fromLocalInput($('#start', sheet).value);
    const en = fromLocalInput($('#end', sheet).value);
    if (!st) { toast('Set a start time'); return; }
    if (en && en < st) { toast('End is before start'); return; }
    const rec = { ...b, start: isoLocal(st), muscles: MUSCLES.filter((x) => picked.has(x)), note: $('#note', sheet).value.trim() };
    if (en) rec.end = isoLocal(en); else if (w.end) rec.end = rec.start; else delete rec.end;
    w.blocks = existing ? (w.blocks || []).map((x) => (x.id === b.id ? rec : x)) : [...(w.blocks || []), rec];
    await closeSheet();
    persist(w);
  };
  if (existing) $('#del', sheet).onclick = async () => {
    if (!confirm(`Delete this ${label.toLowerCase()}?`)) return;
    w.blocks = (w.blocks || []).filter((x) => x.id !== b.id);
    await closeSheet();
    persist(w);
  };
}

// "A · Legs · cycle 3" for a past workout that belongs to a cycle.
const planLine = (w) => (w.planId ? `<div class="plan-line small">🔁 <b>${esc(sessionLabel(planOf(w), w.sessionId))}</b> · cycle ${w.cycle}</div>` : '');

// " · cycle 3 · ~35 min left" while training a session.
function timeLeft(w, list) {
  if (!w.planId || w.end) return '';
  const rows = list.map((e) => ({ exerciseId: e.exerciseId, target: draftFor(w, e.exerciseId).target, done: workingCount(w, e.exerciseId), ...(e.supersetGroup ? { supersetGroup: e.supersetGroup } : {}) }));
  const left = estimateText(remainingMs(rows, timing(), state.exMap, Date.now() - toMs(w.start)));
  return ` · cycle ${w.cycle}${left ? ` · ${left} left` : ''}`;
}

function openExerciseMenu(w, exId) {
  const list = ordered(w);
  const same = list.filter((e) => isCardioEntry(e) === isCardio(state.exMap.get(exId))); // moves within its own block
  const i = same.findIndex((e) => e.exerciseId === exId);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${esc(exName(exId))}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">
      <button class="block" data-m="up" ${i <= 0 ? 'disabled' : ''}>↑ Move up</button>
      <button class="block" data-m="down" ${i >= same.length - 1 ? 'disabled' : ''}>↓ Move down</button>
      ${supersetButton(list, exId)}
      <button class="block" data-m="setup">📌 Machine setup (remembered)</button>
      <button class="block" data-m="note">📝 Note for today only</button>
      ${isCardio(state.exMap.get(exId)) ? '' : '<button class="block" data-m="felt">💪 Where did you feel it?</button>'}
      <button class="block" data-m="pain">🩹 Something hurts</button>
      <button class="block" data-m="edit">✎ Edit exercise (name, muscles, kg/lb, setup)</button>
      <button class="block danger" data-m="remove">Remove from workout</button>
    </div>`);
  sheet.onclick = async (e) => {
    if (e.target.closest('[data-x="close"]')) { closeSheet(); return; }
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (!m) return;
    await closeSheet();
    if (m === 'up' || m === 'down') moveExercise(w, exId, m === 'up' ? -1 : 1);
    if (m === 'pair') openPairPicker(list, exId, (id) => { w.exercises = pairUp(entries(w), exId, id, uuid()); persist(w); });
    if (m === 'unpair') { w.exercises = unpair(entries(w), exId); persist(w); }
    if (m === 'note') editEntryNote(w, exId);
    if (m === 'felt') openFelt(w, persist, exId);
    if (m === 'pain') openPain(w, persist, { exerciseId: exId });
    if (m === 'setup') editSetupNote(w, exId);
    if (m === 'edit') openExerciseForm({ exercise: state.exMap.get(exId) });
    if (m === 'remove') removeExercise(w, exId);
  };
}

/* ---------- Focus: one exercise, setup → sets → rest ---------- */

function weightBlock(ex, d) {
  const unit = unitOf(ex);
  const label = isAssisted(ex) ? 'Assistance <span class="muted small">(less = stronger)</span>' : `Weight${sideLabel(ex) ? ` (${sideLabel(ex)})` : ''}`;
  // A set to failure asks for its reps next to the Done button instead.
  return `<div class="field-lbl"><span>${label}</span>
      <span class="row" style="gap:.3rem"><span class="unit-toggle" role="group" aria-label="Unit">
        <button data-unit="kg" class="${unit === 'kg' ? 'on' : ''}">kg</button><button data-unit="lb" class="${unit === 'lb' ? 'on' : ''}">lb</button>
      </span><button class="info-btn ghost" data-tip="unit" aria-label="About units">ⓘ</button></span></div>
    <div class="stepper">
      <button data-step="kg:-1" aria-label="Less">−</button>
      <input data-field="kg" inputmode="decimal" value="${fmtNum(shownWeight(d.kg, ex))}" aria-label="${isAssisted(ex) ? 'Assistance' : 'Weight'} in ${unit}">
      <button data-step="kg:1" aria-label="More">+</button></div>
    ${totalLoadText(d.kg, ex) ? `<p class="hint">Total with the bar or machine: <b data-total>${esc(totalLoadText(d.kg, ex))}</b></p>` : ''}
    ${d.toFailure ? '' : `<div class="field-lbl"><span>${isTimed(ex) ? 'Seconds' : 'Reps'}</span></div>${amountStepper(ex, d)}`}`;
}

const amountStepper = (ex, d) => (isTimed(ex)
  ? `<div class="stepper"><button data-step="sec:-1" aria-label="Fewer seconds">−</button><input data-field="sec" inputmode="numeric" value="${d.sec}" aria-label="Seconds"><button data-step="sec:1" aria-label="More seconds">+</button></div>`
  : `<div class="stepper"><button data-step="reps:-1" aria-label="Fewer reps">−</button><input data-field="reps" inputmode="numeric" value="${d.reps}" aria-label="Reps"><button data-step="reps:1" aria-label="More reps">+</button></div>`);

function updateTotal(root, ex, d) {
  const el = root.querySelector('[data-total]');
  if (el) el.textContent = totalLoadText(d.kg, ex);
}

const lastWorkingSet = (w, exId) => [...setsOf(w, exId)].reverse().find((s) => !s.warmup);

const RIR_WORDS = ['none', 'hard', 'good', 'easy'];

// "How many more reps could you have done?" about the set just saved. One tap, optional (Settings → Workout).
// Once answered it is a small badge; tapping that opens it again.
// In a superset it is about the partner when that one did the last set.
function effortCard(w, ownId, { onlyIfMissing = false } = {}) {
  const partner = !w.end && partnerOf(entries(w), ownId)?.exerciseId;
  const lastAt = (id) => toMs(lastWorkingSet(w, id)?.at) || 0;
  const exId = partner && lastAt(partner) > lastAt(ownId) ? partner : ownId;
  const ex = state.exMap.get(exId);
  const s = lastWorkingSet(w, exId);
  if (state.settings.askRir === false || !s || s.toFailure || isCardio(ex) || isTimed(ex)) return '';
  const rated = Number.isFinite(s.rir);
  if (onlyIfMissing && rated) return '';
  const which = `${exId === ownId ? 'Set' : `${esc(exName(exId))}, set`} ${workingCount(w, exId)}`;
  if (rated && ui.rirOpen !== s.id) {
    return `<button class="rir-badge" data-act="rir-open" data-set-id="${esc(s.id)}" aria-label="${which}: ${rirLabel(s.rir)} reps left. Change">${which}: <b>${s.rir === 0 ? 'nothing left' : `${rirLabel(s.rir)} left`}</b> ✎</button>`;
  }
  return `<div class="card effort" data-rated="${esc(exId)}">
      <div class="row"><b class="grow">${which}: how many more reps could you have done?</b><button class="info-btn ghost" data-tip="rir" aria-label="About reps left">ⓘ</button></div>
      <div class="chips">${RIR_OPTIONS.map((r) => `<button class="chip${s.rir === r ? ' on' : ''}" data-rir="${r}" aria-pressed="${s.rir === r}">${rirLabel(r)}<small>${RIR_WORDS[r]}</small></button>`).join('')}</div>
    </div>`;
}

// "4 × 8–12", when the exercise comes from a session of the cycle.
function planText(w, exId) {
  const e = entryOf(w, exId);
  return e?.plannedSets && !isCardio(state.exMap.get(exId)) ? `${e.plannedSets} ${repsText(e) ? `× ${repsText(e)}` : `set${e.plannedSets === 1 ? '' : 's'}`}` : '';
}

const lastSetsOf = (w, exId) => previousSets(trainingLog(), countsAs(exId), { excludeWorkoutId: w.id, before: w.end ? toMs(w.start) : null });

// Pain and "where did you feel it" from the last time with this exercise.
function lastNotes(w, exId) {
  if (w.end) return '';
  const id = countsAs(exId);
  const hurt = lastPain(trainingLog(), id, w.id).map((p) => `<div>🩹 Last time: ${esc(painText(p))}, ${levelText(p)}${p.note ? ` (${esc(p.note)})` : ''}</div>`);
  const before = trainingLog().filter((x) => !x.deleted && x.id !== w.id && (x.sets || []).some((s) => s.exerciseId === id)).sort((a, b) => toMs(b.start) - toMs(a.start))[0];
  const felt = feltText(before?.exercises.find((e) => e.exerciseId === id)?.felt);
  return [...hurt, felt ? `<div>💪 Last time felt: ${esc(felt)}</div>` : ''].join('');
}

function lastTimeBox(w, exId, ex) {
  const prev = lastSetsOf(w, exId);
  if (!prev.length) return '<div class="last">First time. Write what the machine shows at the end.</div>';
  return `<div class="last">Last time (${esc(shortDate(prev[0].at))}): <b>${esc(formatSetsShort(prev, fmtOpts(ex)))}</b>${lastNotes(w, exId)}</div>`;
}
const shortDate = (iso) => fmtDate(iso, { day: 'numeric', month: 'short' });

// Setup screen: the plan, last time and today next to each other, set by set, and why today's values are what they are.
function compareBox(w, ex, d) {
  const prev = lastSetsOf(w, ex.id).filter((s) => !s.warmup);
  const plan = planText(w, ex.id);
  const amount = (x) => (isTimed(ex) ? `${x.sec ?? 0} s${x.kg ? ` · ${fmtNum(shownWeight(x.kg, ex))}` : ''}` : `${fmtNum(shownWeight(x.kg, ex))} × ${x.reps ?? 0}`);
  const rows = Array.from({ length: Math.max(prev.length, d.target) }, (_, i) => {
    const p = prev[i];
    return `<tr><th scope="row">${i + 1}</th><td>${p ? `${amount(p)}${effortText(p) ? ` <small>${esc(effortText(p))}</small>` : ''}` : '<span class="muted">–</span>'}</td><td class="now">${i < d.target ? amount(d) : '<span class="muted">–</span>'}</td></tr>`;
  });
  const s = d.suggestion;
  const on = s && sameValues(d, s);
  const same = s && sameValues(s, s.last);
  const link = (key, v, text) => `<button class="link" data-use="${key}">${text} (${esc(fmtLoad(v.kg, ex))} × ${v.reps})</button>`;
  return `<div class="compare" id="compare">
      <div class="row"><b class="grow">${plan ? `Plan: ${plan} reps`.replace(/ sets? reps$/, (x) => x.replace(' reps', '')) : 'Today'}</b><span class="small muted">${isTimed(ex) ? 'seconds' : `${isAssisted(ex) ? 'assist ' : ''}${unitOf(ex)} × reps`}</span></div>
      ${prev.length ? `<table><thead><tr><th>Set</th><th>Last time<small>${esc(shortDate(prev[0].at))}</small></th><th class="now">${on && !same ? '💡 ' : ''}Today</th></tr></thead><tbody>${rows.join('')}</tbody></table>`
    : '<p class="small">First time doing this one. Pick a weight you can lift with good form.</p>'}
      ${s ? `<div class="why">💡 ${esc(s.reason)}${s.comparedWith ? ` <span class="muted">(compared with ${esc(shortDate(s.comparedWith))}, same rep range)</span>` : ''}</div>
      ${same && on ? '' : `<div class="links">${on ? '' : link('suggestion', s, '💡 Use the suggestion')}${same || sameValues(d, s.last) ? '' : link('last', s.last, '↩ Use last time')}</div>`}` : ''}
      ${lastNotes(w, ex.id)}
    </div>`;
}

// Follows the + and − buttons and typed values.
function updateCompare(root, w, ex, d) {
  const el = root.querySelector('#compare');
  if (el) el.outerHTML = compareBox(w, ex, d);
}

function stuckBox(d) {
  if (!d.suggestion?.stuck) return '';
  return `<div class="suggest-box"><b>No progress in the last 3 workouts.</b> Two things that can help:
      <div class="options"><button class="toggle-chip fail${d.failLast ? ' on' : ''}" data-act="fail-last" aria-pressed="${!!d.failLast}">${d.failLast ? '✓ ' : ''}Last set to failure</button>
        <button class="info-btn ghost" data-tip="failure" aria-label="About sets to failure">ⓘ</button>
        <button class="toggle-chip" data-act="similar">⇄ Similar exercise</button></div></div>`;
}

function renderFocus(root, w, exId) {
  const ex = state.exMap.get(exId);
  const d = draftFor(w, exId);
  const sets = setsOf(w, exId);
  const working = sets.filter((s) => !s.warmup).length;
  const entry = entries(w).find((e) => e.exerciseId === exId);
  const rest = !w.end ? getRest() : null;
  const phase = phaseOf(w, exId, rest);
  const unit = unitOf(ex);
  const unitSmall = `<small>${unit}${isAssisted(ex) ? ' assist' : ''}</small>`;
  const target = d.toFailure ? `${fmtNum(shownWeight(d.kg, ex))} ${unitSmall} × max` : isTimed(ex) ? `${fmtNum(shownWeight(d.kg, ex))} ${unitSmall} · ${d.sec} <small>sec</small>` : `${fmtNum(shownWeight(d.kg, ex))} ${unitSmall} × ${d.reps}`;
  const nextLabel = d.warmup ? 'Warm-up set' : `Set ${working + 1} of ${Math.max(d.target, working + 1)}`;
  const dots = isCardio(ex) ? '' : `<div class="dots big">${dotsHtml(working, d.target)}</div>`;
  const setCount = isCardio(ex) ? '' : `<div class="set-count"><button class="toggle-chip" data-step="target:-1" ${d.target <= Math.max(1, working) ? 'disabled' : ''}>− set</button><button class="toggle-chip" data-step="target:1">＋ set</button></div>`;
  const setupLine = ex?.notes ? `<button class="sub setup-line" data-act="setup">📌 ${esc(ex.notes)}</button>` : '';
  const todayLine = entry?.note ? `<button class="sub setup-line" data-act="note">📝 ${esc(entry.note)}</button>` : '';
  document.body.classList.toggle('rest-big', phase === 'rest');

  const top = `<div class="focus-top">
      <button class="back" data-act="back">‹ All exercises</button>
      <span class="grow"></span>
      ${clockHtml(w)}
      <button class="help-btn" data-act="help" aria-label="How it works">?</button>
    </div>
    <div class="with-map"><div>
      <div class="focus-title">${esc(exName(exId))}</div>
      ${isCardio(ex) ? '<div class="ex-meta" style="margin:0 .2rem .5rem">Cardio</div>'
        : `<button class="ex-meta meta-btn" data-act="muscles" aria-label="Show muscles">${esc(typeLabel(ex?.type))} · ${esc(mainMusclesText(ex))}${isAssisted(ex) ? ' · assisted: less assistance = stronger' : ''} ›</button>`}
      ${phase === 'setup' ? figureButton(ex) : ''}
    </div>${phase === 'setup' && !isCardio(ex) ? `<span data-act="muscles">${exerciseMap(muscleWeightsOf(ex), { cls: 'mini' })}</span>` : ''}</div>`;

  const mate = !w.end && !isCardio(ex) ? partnerOf(entries(w), exId)?.exerciseId : null;
  const mateLine = mate ? `<button class="mate" data-act="mate">🔗 <span class="grow">Superset with <b>${esc(exName(mate))}</b></span> ${workingCount(w, mate)}/${draftFor(w, mate).target} ›</button>` : '';

  const doneSets = sets.length ? `<div class="done-sets">${(() => { let n = 0; return sets.map((s) => `<button class="${s.warmup ? 'w' : ''}" data-set="${s.id}">${s.warmup ? 'W' : ++n}: ${esc(setText(s, ex))}</button>`).join(''); })()}</div>` : '';

  const changeFold = (open = false) => `<details class="fold" ${open ? 'open' : ''}><summary>✎ Change weight / reps</summary><div class="body">${weightBlock(ex, d)}</div></details>`;
  const failureChip = `<button class="toggle-chip fail${d.toFailure ? ' on' : ''}" data-act="failure" aria-pressed="${d.toFailure}">${d.toFailure ? '✓ To failure · tap to undo' : 'Do this set to failure'}</button>`;
  const moreFold = `<details class="fold"><summary>⋯ More options</summary><div class="body stack">
      <div class="options">
        <button class="toggle-chip warm${d.warmup ? ' on' : ''}" data-act="warmup" aria-pressed="${d.warmup}">${d.warmup ? '✓ ' : ''}Next set is a warm-up</button>
        <button class="info-btn ghost" data-tip="warmup" aria-label="About warm-up">ⓘ</button>
      </div>
      ${d.warmup ? '' : `<div class="options">${failureChip}<button class="info-btn ghost" data-tip="failure" aria-label="About sets to failure">ⓘ</button></div>`}
      <button class="block" data-act="setup">📌 Machine setup (remembered for next time)</button>
      <button class="block" data-act="note">📝 Note for today only</button>
      ${isCardio(ex) ? '' : '<button class="block" data-act="felt">💪 Where did you feel it?</button>'}
      <button class="block" data-act="pain">🩹 Something hurts</button>
    </div></details>`;

  let body;
  if (phase === 'setup') {
    body = `<span class="phase setup">Step 1 · Setup</span>
      <div class="card stack">
        ${compareBox(w, ex, d)}
        ${stuckBox(d)}
        <div><label>📌 Machine setup <span class="muted small">(remembered for next time)</span></label>
          <input data-field="setupNote" value="${esc(d.setupNote)}" placeholder="e.g. seat 4, back pad 2" autocomplete="off"></div>
        <div>${weightBlock(ex, d)}</div>
        <div><div class="field-lbl"><span>Sets <span class="muted small" style="text-transform:none;letter-spacing:0">(${entry?.plannedSets ? 'today; the plan stays as it is' : 'remembered'})</span></span></div>
          <div class="stepper"><button data-step="target:-1" aria-label="Fewer sets">−</button><input data-field="target" inputmode="numeric" value="${d.target}" aria-label="Sets planned"><button data-step="target:1" aria-label="More sets">+</button></div></div>
        <div class="options"><button class="toggle-chip warm${d.warmupFirst ? ' on' : ''}" data-act="warmup-first" aria-pressed="${!!d.warmupFirst}">${d.warmupFirst ? '✓ ' : ''}🔥 Start with a warm-up set</button>
          <button class="info-btn ghost" data-tip="warmup" aria-label="About warm-up">ⓘ</button></div>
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
      ${effortCard(w, exId)}
      <div class="card" style="text-align:center"><div class="muted small" style="font-weight:700;text-transform:uppercase">Next · ${esc(nextLabel)}</div>
        <div style="font-size:1.6rem;font-weight:800;margin-top:.2rem">${target}</div>${dots}${setCount}${doneSets}</div>
      ${changeFold()}
      ${moreFold}`;
  } else if (isCardio(ex) && phase === 'sets') {
    body = `<div class="card stack">
        ${lastTimeBox(w, exId, ex)}
        <p class="hint">Fill in what you want. Every field is optional.</p>
        <div class="grid2">${CARDIO_FIELDS.map((f) => {
          const v = d.cardio[f.key];
          const shown = Number.isFinite(v) ? (f.toInput ? f.toInput(v) : v) : '';
          return `<div><label>${esc(f.label)} <span class="muted small">${esc(f.unit)}</span></label><input data-field="c:${f.key}" inputmode="decimal" value="${shown}"></div>`;
        }).join('')}</div>
        ${doneSets}
      </div>
      <button class="go huge" data-act="log">✓ Save ${esc(ex.name.toLowerCase())}</button>`;
  } else if (phase === 'complete') {
    const nextId = nextExerciseId(w, exId);
    body = `<span class="phase sets">Done</span>
      <div class="card hero complete">
        <div class="value">✓</div>
        <div class="label">${isCardio(ex) ? 'Saved' : 'Exercise complete'}</div>
        ${dots}${doneSets}
      </div>
      ${effortCard(w, exId)}
      ${feltButton(w, ex)}
      ${w.end ? '' : feltOffer(ex)}
      <button class="primary huge" data-act="next">${nextId ? `Next: ${esc(exName(nextId))} ›` : 'Next exercise ›'}</button>
      <div class="grid2" style="margin-top:.4rem">
        <button class="block" data-act="more-set">＋ ${isCardio(ex) ? 'Log another' : 'One more set'}</button>
        <button class="block" data-act="back">All exercises</button>
      </div>
      <p class="hint" style="text-align:center">Tap a set above to fix it.</p>`;
  } else {
    const fired = rest && rest.left <= 0;
    body = `<span class="phase sets">Step 2 · Sets</span>
      <div class="card hero${fired ? ' go-now' : ''}">
        <div class="label">${fired ? '⏰ Rest over · ' : ''}${esc(nextLabel)}</div>
        <div class="value">${target}</div>
        ${dots}
        ${setCount}
        ${repsText(entry) && !d.warmup ? `<div class="sub">Plan: ${repsText(entry)} reps</div>` : ''}
        ${working === 0 ? `<button class="toggle-chip warm${d.warmup ? ' on' : ''}" data-act="warmup" aria-pressed="${d.warmup}" style="margin-top:.6rem">${d.warmup ? '✓ 🔥 Warm-up set · tap for a real set' : '🔥 Make this a warm-up set'}</button>` : ''}
        ${!d.warmup && (d.toFailure || working + 1 >= d.target) ? `<div style="margin-top:.6rem">${failureChip}</div>` : ''}
        ${d.toFailure ? `<div class="fail-amount"><div class="field-lbl"><span>${isTimed(ex) ? 'Seconds you held' : 'Reps you got'}</span></div>${amountStepper(ex, d)}</div>` : ''}
        ${setupLine}
        ${todayLine}
        ${doneSets}
      </div>
      <button class="go huge" data-act="log">✓ Done · save ${d.warmup ? 'warm-up' : working + 1 >= d.target ? `last set (${working + 1})` : `set ${working + 1}`}</button>
      <p class="hint" style="text-align:center">${d.warmup ? 'Warm-ups are saved but not counted, and don\'t start the rest timer.' : working ? 'Tap a set above to fix it.' : mate ? `Do the set, then tap Done. The rest starts after both exercises.` : 'Do the set, then tap Done. The rest timer starts by itself.'}</p>
      ${effortCard(w, exId, { onlyIfMissing: true })}
      ${changeFold()}
      ${moreFold}
      <div class="grid2" style="margin-top:.4rem">
        <button class="block" data-act="back">✓ Finish early</button>
        <button class="block" data-act="add">＋ Next exercise</button>
      </div>`;
  }
  root.innerHTML = top + mateLine + body;
  startClock(w);

  // Keep the big timer moving; switch phase when the rest ends or is skipped.
  let lastPhase = phase;
  onRestTick((r) => {
    const ph = phaseOf(w, exId, r);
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
    if (!f) return;
    const dd = draftFor(w, exId);
    if (f === 'setupNote') dd.setupNote = ev.target.value;
    else if (f.startsWith('c:')) setCardioField(dd, f.slice(2), ev.target.value);
    else if (f === 'kg') { dd.kg = storedWeight(num(ev.target.value, shownWeight(dd.kg, ex)), ex); updateTotal(root, ex, dd); }
    else if (f === 'target') dd.target = clampTarget(num(ev.target.value, dd.target));
    else dd[f] = Math.max(0, num(ev.target.value, dd[f]));
    updateCompare(root, w, ex, dd);
  };
  root.onchange = (ev) => {
    const f = ev.target.dataset.field;
    // Typing the reps of a set to failure and tapping Done must work in one go: a redraw here would swallow the tap.
    if (ev.target.closest('.fail-amount')) return;
    if (f && f !== 'setupNote' && !f.startsWith('c:') && !needsSetup(w, exId)) rerenderFocus(root, w, exId);
  };
}

// Next set to failure: the planned reps come back after it.
function setFailure(d, on) {
  if (on === d.toFailure) return;
  d.toFailure = on;
  if (on) d.plan = { reps: d.reps, sec: d.sec }; else { Object.assign(d, d.plan || {}); d.plan = null; }
}

// Chosen on the setup screen: the last planned set is done to failure.
function failLastSet(w, exId, d) {
  if (d.failLast && !d.warmup && workingCount(w, exId) + 1 === d.target) setFailure(d, true);
}

// Next set becomes a warm-up: remember the working values (restored after it) and suggest about half the weight.
function startWarmup(d, ex) {
  setFailure(d, false);
  d.work = { kg: d.kg, reps: d.reps, sec: d.sec };
  d.warmup = true;
  if (d.kg > 0 && !isAssisted(ex)) {
    const step = stepFor(ex);
    const half = Math.max(0, Math.round(shownWeight(d.kg, ex) / 2 / step) * step);
    d.kg = storedWeight(half, ex);
  }
}

const clampTarget = (n) => Math.max(1, Math.min(20, Math.round(Number(n) || 1)));

function setCardioField(d, key, raw) {
  const f = CARDIO_FIELDS.find((x) => x.key === key);
  const v = num(String(raw).replace(',', '.'), NaN);
  if (!f) return;
  if (!Number.isFinite(v) || String(raw).trim() === '') delete d.cardio[key];
  else d.cardio[key] = f.fromInput ? f.fromInput(v) : v;
}

// The next exercise in this workout that is not complete yet.
function nextExerciseId(w, exId) {
  const list = ordered(w).map((e) => e.exerciseId);
  const i = list.indexOf(exId);
  const order = [...list.slice(i + 1), ...list.slice(0, Math.max(0, i))];
  return order.find((id) => workingCount(w, id) < draftFor(w, id).target) || null;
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
  if (kgEl) d.kg = storedWeight(num(kgEl.value, shownWeight(d.kg, ex)), ex);
  const noteEl = root.querySelector('[data-field="setupNote"]');
  if (noteEl) d.setupNote = noteEl.value;
  const tEl = root.querySelector('[data-field="target"]');
  if (tEl) d.target = clampTarget(num(tEl.value, d.target));
  for (const el of root.querySelectorAll('[data-field^="c:"]')) setCardioField(d, el.dataset.field.slice(2), el.value);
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
      // Shown value: weight, or assistance for assisted machines (never below 0 either way).
      const v = Math.max(0, Math.round((shownWeight(d.kg, ex) + Number(dir) * stepFor(ex)) * 100) / 100);
      d.kg = storedWeight(v, ex);
      input.value = fmtNum(v);
      updateTotal(root, ex, d);
    } else if (field === 'target') {
      d.target = Math.max(workingCount(w, exId), clampTarget(d.target + Number(dir))); // never below the sets already done
      if (input) input.value = d.target;
    } else {
      const v = Math.max(0, num(d[field]) + Number(dir) * (field === 'sec' ? 5 : 1));
      d[field] = v;
      input.value = v;
    }
    updateCompare(root, w, ex, d);
    // Update the big "next set" value (not needed during setup, where the steppers are the display).
    if (!needsSetup(w, exId)) {
      if (field === 'target' && !w.end && workingCount(w, exId) >= d.target) stopRest(); // nothing left to rest for
      rerenderFocus(root, w, exId);
    }
    return;
  }
  const use = t.closest('[data-use]')?.dataset.use;
  if (use) {
    readInputs(root, w, exId);
    const { kg, reps } = use === 'last' ? d.suggestion.last : d.suggestion;
    Object.assign(d, { kg, reps });
    renderFocus(root, w, exId);
    return;
  }
  const rir = t.closest('[data-rir]')?.dataset.rir;
  if (rir) {
    const s = lastWorkingSet(w, t.closest('[data-rated]').dataset.rated);
    if (!s) return;
    if (s.rir === Number(rir)) delete s.rir; else s.rir = Number(rir); // tap again to clear
    ui.rirOpen = null;
    persist(w);
    return;
  }
  const setId = t.closest('[data-set]')?.dataset.set;
  if (setId) { openSetEditor(w, setId); return; }

  if (act === 'rir-open') { ui.rirOpen = t.closest('[data-set-id]').dataset.setId; rerenderFocus(root, w, exId); return; }

  switch (act) {
    case 'back': backToOverview(w); break;
    case 'felt': openFelt(w, persist, exId); break;
    case 'felt-apply': {
      const weights = onFeltOffer(ex, true);
      // Library exercises only store the weights; the groups are derived from them.
      if (weights) { await patchExercise(exId, { muscleWeights: weights, ...(ex.source === 'library' ? {} : groupsFromWeights(weights)) }); toast('✓ Muscles adjusted'); }
      break;
    }
    case 'felt-later': onFeltOffer(ex, false); renderFocus(root, w, exId); break;
    case 'help': openHelp('log'); break;
    case 'muscles': openMuscles(ex); break;
    case 'figure': openFigure(ex); break;
    case 'pain': openPain(w, persist, { exerciseId: exId }); break;
    case 'start-sets': {
      readInputs(root, w, exId);
      const patch = {};
      const note = d.setupNote.trim();
      if (note !== (ex?.notes || '')) patch.notes = note;
      // A session's number of sets belongs to the plan, not to the exercise.
      if (!entryOf(w, exId)?.plannedSets && d.target !== targetSetsFor(ex, state.settings)) patch.targetSets = d.target;
      ui.setupDone.add(setupKey(w, exId));
      if (d.warmupFirst && !d.warmup) startWarmup(d, ex); else failLastSet(w, exId, d);
      if (Object.keys(patch).length) await patchExercise(exId, patch);
      unlockAudio();
      renderFocus(root, w, exId);
      break;
    }
    case 'log': readInputs(root, w, exId); logSet(w, exId); break;
    case 'warmup':
      readInputs(root, w, exId);
      if (!d.warmup) startWarmup(d, ex); else { Object.assign(d, d.work || {}); d.warmup = false; d.work = null; }
      rerenderFocus(root, w, exId);
      break;
    case 'failure':
      readInputs(root, w, exId);
      setFailure(d, !d.toFailure);
      rerenderFocus(root, w, exId);
      break;
    case 'fail-last':
      readInputs(root, w, exId);
      d.failLast = !d.failLast;
      renderFocus(root, w, exId);
      break;
    case 'similar': openSimilar(w, exId); break;
    case 'warmup-first':
      readInputs(root, w, exId);
      d.warmupFirst = !d.warmupFirst;
      renderFocus(root, w, exId);
      break;
    case 'rest-add': addRest(15); break;
    case 'rest-sub': addRest(-15); break;
    case 'rest-skip': stopRest(); break;
    case 'setup': editSetupNote(w, exId); break;
    case 'next': {
      const nextId = nextExerciseId(w, exId);
      if (nextId) location.replace(focusHash(w, nextId)); else { backToOverview(w); setTimeout(() => openPicker(w), 50); }
      break;
    }
    case 'mate': location.replace(focusHash(w, partnerOf(entries(w), exId).exerciseId)); break;
    case 'more-set': d.target = workingCount(w, exId) + 1; renderFocus(root, w, exId); break;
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
  const set = { id: uuid(), exerciseId: exId, kg: isCardio(ex) ? 0 : d.kg, warmup: !!d.warmup, at };
  if (unit !== 'kg' && !isCardio(ex)) set.unit = unit; // unit the weight was entered in (kg is still the stored value)
  if (isCardio(ex)) {
    if (!Object.keys(d.cardio).length) { toast('Fill in at least one value'); return; }
    Object.assign(set, d.cardio);
  } else if (isTimed(ex)) set.sec = d.sec; else set.reps = d.reps;
  if (d.toFailure) set.toFailure = true;
  // What was suggested when the working sets began: kept to see later whether it was followed.
  const suggested = !set.warmup && !workingCount(w, exId) ? suggestionFor(w, ex) : null;
  w.sets = [...(w.sets || []), set];
  if (!w.exercises.some((e) => e.exerciseId === exId)) w.exercises.push({ exerciseId: exId, note: '' });
  const entry = w.exercises.find((e) => e.exerciseId === exId);
  if (suggested && !entry.suggested) entry.suggested = { kg: suggested.kg, reps: suggested.reps, kind: suggested.kind };
  const number = setsOf(w, exId).filter((s) => !s.warmup).length;
  // Next set keeps the chosen values; after a warm-up, go back to the working values.
  const prevDraft = { ...d };
  setFailure(d, false);
  if (d.warmup) { Object.assign(d, d.work || {}); d.warmup = false; d.work = null; }
  failLastSet(w, exId, d);
  // No rest after the last planned set (or after cardio): the exercise is complete.
  const last = number >= d.target || isCardio(ex);
  // In a superset: over to the partner, and rest once both have done their set.
  const mate = !w.end && !set.warmup && !isCardio(ex) ? partnerOf(entries(w), exId)?.exerciseId : null;
  const turn = mate ? afterSet({ done: number, target: d.target }, { done: workingCount(w, mate), target: draftFor(w, mate).target }) : { go: false, rest: !last };
  const rest = !w.end && !set.warmup && turn.rest && state.settings.restTimerSec > 0;
  if (rest) startRest(state.settings.restTimerSec); // before saving, so the re-render shows the rest screen
  const ok = await persist(w);
  if (!ok) { w.sets = w.sets.filter((s) => s.id !== set.id); Object.assign(d, prevDraft); if (rest) stopRest(); return; }
  toast(set.warmup ? '✓ Warm-up saved' : isCardio(ex) ? '✓ Saved' : last ? `✓ ${ex.name} complete` : turn.go ? `✓ Set ${number} saved · now ${exName(mate)}` : `✓ Set ${number} saved`, 1500);
  if (navigator.vibrate) navigator.vibrate(last && !set.warmup ? [60, 80, 60] : 30);
  if (turn.go) { location.replace(focusHash(w, mate)); window.scrollTo(0, 0); }
}

function moveExercise(w, exId, dir) {
  w.exercises = moveItem(ordered(w), exId, dir);
  persist(w);
}

// Another exercise for the same muscles instead of this one, today only. It keeps the planned sets and reps.
function openSimilar(w, exId) {
  const list = entries(w);
  openExercisePicker({
    added: new Set(list.map((e) => e.exerciseId)), like: state.exMap.get(exId),
    onPick: (id) => {
      if (list.some((e) => e.exerciseId === id)) { toast('Already in this workout'); return; }
      const ex = state.exMap.get(id);
      const old = entryOf(w, exId);
      const next = { exerciseId: id, note: '' };
      if (old.plannedSets) {
        const { sets, repMin, repMax } = swapItem({ ...old, sets: old.plannedSets }, ex, state.settings);
        Object.assign(next, { plannedSets: sets }, repMin ? { repMin, repMax } : {});
      }
      const mate = partnerOf(list, exId);
      if (mate && canPair(ex, state.exMap.get(mate.exerciseId))) next.supersetGroup = old.supersetGroup;
      w.exercises = tidy(list.map((e) => (e.exerciseId === exId ? next : e)));
      persist(w);
      location.replace(focusHash(w, id));
    },
  });
}

function removeExercise(w, exId) {
  const n = setsOf(w, exId).length;
  if (n && !confirm(`Remove ${exName(exId)} and its ${n} set${n > 1 ? 's' : ''} from this workout?`)) return;
  w.exercises = tidy(entries(w).filter((e) => e.exerciseId !== exId));
  w.sets = (w.sets || []).filter((s) => s.exerciseId !== exId);
  persist(w);
}

function editEntryNote(w, exId) {
  const list = entries(w);
  const entry = list.find((e) => e.exerciseId === exId);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">📝 Note for today · ${esc(exName(exId))}</h3></div>
    <p class="muted small">Only for this workout (e.g. "left knee felt weird"). Seat or pin positions go in 📌 Machine setup, which is remembered for next time.</p>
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

// Which muscles an exercise trains, large.
function openMuscles(ex) {
  const weights = muscleWeightsOf(ex);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${esc(ex.name)}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">${exerciseMap(weights)}
      <div>${muscleTags(weights)}</div>
      <p class="hint"><b>½</b> and <b>¼</b>: muscles that help. They count as half or a quarter of a set on the muscle map.</p>
      ${figureButton(ex, 'block')}
      ${trainingLog().some((w) => !w.deleted && w.end && (w.sets || []).some((s) => s.exerciseId === countsAs(ex.id) && !s.warmup)) ? '<button class="block" data-x="progress">📈 Progress</button>' : ''}
      <button class="block" data-x="edit">✎ Edit exercise</button></div>`);
  sheet.onclick = async (e) => {
    const x = e.target.closest('[data-act="figure"]') ? 'figure' : e.target.closest('[data-x]')?.dataset.x;
    if (!x) return;
    if (x === 'progress') { go(`#history/progress/${countsAs(ex.id)}`); return; }
    await closeSheet();
    if (x === 'figure') openFigure(ex);
    if (x === 'edit') openExerciseForm({ exercise: ex });
  };
}

// Muscle map of one workout (finish summary and past workouts).
function workoutMap(w) {
  if (!workoutSummary(w, state.exMap).workingSets) return '';
  const vs = compareWithPlan(w, state.exMap);
  const tabs = vs ? `<div class="seg">${[['', 'Sets'], ['1', 'Vs plan']].map(([v, l]) => `<button data-mapview="${v}" class="${!!v === ui.vsPlan ? 'on' : ''}">${l}</button>`).join('')}</div>` : '';
  const body = vs && ui.vsPlan ? vsPlanBody(vs)
    : `${coverageMap(regionCoverage(resolveWorkouts([w], state.exMap)[0].sets, state.exMap))}${mapLegend()}`;
  return `<div class="stack" id="wmap">${tabs}${body}</div>`;
}

function vsPlanBody(vs) {
  const line = (r) => `${esc(exName(r.exerciseId))}: ${r.planned ? `${r.done} of ${r.planned} sets` : `${r.done} set${r.done === 1 ? '' : 's'}, not planned`}`;
  const list = (side, title) => {
    const rows = vs.exercises.filter((r) => r.side === side);
    return rows.length ? `<div class="small"><b>${title}</b><br>${rows.map(line).join('<br>')}</div>` : '';
  };
  return `${vsPlanMap(vs.regions)}${vsPlanLegend()}
    ${vs.exercises.length ? `${list('less', 'Less than planned')}${list('more', 'More than planned')}` : '<p class="small muted">Every exercise as planned.</p>'}
    ${vs.exact ? '' : '<p class="hint">Older workout: exercises removed or swapped during it are not known.</p>'}`;
}

// The Sets / Vs plan switch above a workout's map. Returns true if it was tapped.
function onMapView(ev, w) {
  const v = ev.target.closest('[data-mapview]')?.dataset.mapview;
  if (v === undefined) return false;
  ui.vsPlan = !!v;
  document.getElementById('wmap').outerHTML = workoutMap(w);
  return true;
}

// 📌 Machine setup: saved on the exercise, shown every time you do it.
function editSetupNote(w, exId) {
  const ex = state.exMap.get(exId);
  const d = draftFor(w, exId);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">📌 Machine setup · ${esc(exName(exId))}</h3></div>
    <p class="muted small">Remembered for next time (seat, pads, pin, grip…). For something about today only, use 📝 Note for today.</p>
    <input id="n" value="${esc(ex?.notes || '')}" placeholder="e.g. seat 4, back pad 2" autocomplete="off">
    <button class="primary big" id="ok" style="margin-top:10px">Save</button>`);
  $('#n', sheet).focus();
  $('#ok', sheet).onclick = async () => {
    const note = $('#n', sheet).value.trim();
    d.setupNote = note;
    await closeSheet();
    if (note !== (ex?.notes || '')) patchExercise(exId, { notes: note });
  };
}

function openSetEditor(w, setId) {
  const s = w.sets.find((x) => x.id === setId);
  if (!s) return;
  const ex = state.exMap.get(s.exerciseId);
  const timed = isTimed(ex);
  const cardio = isCardio(ex);
  const unit = unitOf(ex);
  const cardioInputs = cardio ? `<div class="grid2">${CARDIO_FIELDS.map((f) => {
    const v = s[f.key];
    return `<div><label>${esc(f.label)} <span class="muted small">${esc(f.unit)}</span></label><input data-c="${f.key}" inputmode="decimal" value="${Number.isFinite(v) ? (f.toInput ? f.toInput(v) : v) : ''}"></div>`;
  }).join('')}</div>` : '';
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Edit ${cardio ? '' : 'set · '}${esc(exName(s.exerciseId))}</h3><button class="ghost icon-btn" data-x="close">✕</button></div>
    <div class="stack">
      ${cardio ? cardioInputs : `<div class="grid2">
        <div><label>${isAssisted(ex) ? 'Assistance' : 'Weight'}, ${unit}${sideLabel(ex) ? ` (${sideLabel(ex)})` : ''}</label><input id="kg" inputmode="decimal" value="${fmtNum(shownWeight(s.kg, ex))}"></div>
        ${timed ? `<div><label>Seconds</label><input id="sec" inputmode="numeric" value="${s.sec ?? 0}"></div>`
                : `<div><label>Reps</label><input id="reps" inputmode="numeric" value="${s.reps ?? 0}"></div>`}
      </div>`}
      <label class="check"><input type="checkbox" id="warm" ${s.warmup ? 'checked' : ''}> Warm-up</label>
      ${cardio ? '' : `<label class="check"><input type="checkbox" id="fail" ${s.toFailure ? 'checked' : ''}> To failure (as many as possible)</label>`}
      ${cardio || timed ? '' : `<div><label>Reps left (how many more you could have done)</label><select id="rir"><option value="">—</option>${RIR_OPTIONS.map((r) => `<option value="${r}" ${s.rir === r ? 'selected' : ''}>${rirLabel(r)}</option>`).join('')}</select></div>`}
      <div><label>Note</label><input id="note" value="${esc(s.note || '')}"></div>
      <button class="go big" id="save">Save changes</button>
      <button class="block danger" id="del">Delete set</button>
    </div>`);
  sheet.onclick = (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); };
  $('#save', sheet).onclick = async () => {
    if (cardio) {
      const d = { cardio: {} };
      for (const el of sheet.querySelectorAll('[data-c]')) setCardioField(d, el.dataset.c, el.value);
      for (const f of CARDIO_FIELDS) if (f.key in d.cardio) s[f.key] = d.cardio[f.key]; else delete s[f.key];
    } else {
      const typed = num($('#kg', sheet).value, NaN);
      if (Number.isFinite(typed) && typed !== shownWeight(s.kg, ex)) {
        s.kg = storedWeight(typed, ex);
        if (unit !== 'kg') s.unit = unit; else delete s.unit;
      }
    }
    if (cardio) { /* no reps */ } else if (timed) s.sec = Math.max(0, Math.round(num($('#sec', sheet).value, s.sec))); else s.reps = Math.max(0, Math.round(num($('#reps', sheet).value, s.reps)));
    s.warmup = $('#warm', sheet).checked;
    if ($('#fail', sheet)) { if ($('#fail', sheet).checked) s.toFailure = true; else delete s.toFailure; }
    if ($('#rir', sheet)) { const r = $('#rir', sheet).value; if (r !== '') s.rir = Number(r); else delete s.rir; }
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
  openExercisePicker({ added: new Set(entries(w).map((e) => e.exerciseId)), onPick: (id) => addToWorkout(w, id) });
}

function addToWorkout(w, exId) {
  if (!entries(w).some((e) => e.exerciseId === exId)) {
    w.exercises = [...entries(w), { exerciseId: exId, note: '' }];
    persist(w);
  }
  location.hash = focusHash(w, exId);
}

// Which session of the cycle this workout counts as.
function sessionSelect(w) {
  const plan = planOf(w) || activePlan();
  if (!plan || !currentCycle(plan)) return '';
  const own = w.planId === plan.id;
  const list = (plan.sessions || []).filter((s) => !s.deleted || (own && s.id === w.sessionId));
  return `<div><label>Counts as session (${esc(plan.name)}, cycle ${own ? w.cycle : currentCycle(plan).n})</label><select id="session">
    <option value="">Not part of the cycle</option>
    ${list.map((s) => `<option value="${esc(s.id)}" ${own && w.sessionId === s.id ? 'selected' : ''}>${esc(sessionLabel(plan, s.id))}</option>`).join('')}</select></div>`;
}

function linkSession(w, sessionId) {
  if (!sessionId) { delete w.planId; delete w.sessionId; delete w.cycle; delete w.planned; return; }
  if (w.sessionId === sessionId && planOf(w)) return;
  if (w.planId && planOf(w)) w.sessionId = sessionId; // stays in the cycle it was in
  else {
    const plan = activePlan();
    Object.assign(w, { planId: plan.id, sessionId, cycle: currentCycle(plan).n });
  }
  w.planned = plannedItems(sessionOf(planOf(w), sessionId));
}

// Finish summary: how far the cycle is.
function cycleRow(w) {
  const plan = livePlans().find((p) => p.id === w.planId);
  if (!plan || currentCycle(plan)?.n !== w.cycle) return '';
  const st = cycleStatus(plan, trainingLog());
  return `<tr><td>Cycle ${st.n}</td><td>${st.complete ? 'complete 🎉' : `${st.done} of ${st.total} done${st.next ? ` · next: ${esc(sessionLabel(plan, st.next.id))}` : ''}`}</td></tr>`;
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
      ${sessionSelect(w)}
      <p class="muted small">Changing the times doesn't move the sets' own timestamps.</p>
      <div class="grid2"><button class="block" data-x="ready">😴 How I felt</button><button class="block" data-x="pain">🩹 Something hurt</button></div>
      <button class="primary big" id="save">Save</button>
      <button class="block danger" id="del">Delete workout</button>
    </div>`);
  sheet.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'close') closeSheet();
    if ((x === 'ready' || x === 'pain') && await store()) { if (x === 'ready') openReadiness(w, persist); else openPain(w, persist); }
  };
  const store = async () => {
    w.notes = $('#notes', sheet).value.trim();
    const st = fromLocalInput($('#start', sheet).value);
    if (st) w.start = isoLocal(st);
    if (past) { const en = fromLocalInput($('#end', sheet).value); if (en) w.end = isoLocal(en); }
    if (w.end && toMs(w.end) < toMs(w.start)) { toast('End is before start'); return false; }
    if ($('#session', sheet)) linkSession(w, $('#session', sheet).value);
    await closeSheet();
    return persist(w);
  };
  $('#save', sheet).onclick = store;
  $('#del', sheet).onclick = async () => {
    if (!confirm(`Delete this workout with ${(w.sets || []).length} sets? This can't be undone (unless you import a backup).`)) return;
    w.deleted = true;
    if (!w.end) { w.end = isoLocal(); stopRest(); }
    await persist(w);
    toast('Workout deleted');
    go(past ? '#history' : '#today');
  };
}

function wentUpRow(w) {
  const text = (p) => {
    const ex = state.exMap.get(p.exerciseId);
    if (p.reps) return `+${p.reps} rep${p.reps === 1 ? '' : 's'}`;
    const by = shownWeight(p.kg, ex) - shownWeight(p.fromKg, ex);
    return `${by < 0 ? '−' : '+'}${fmtNum(Math.abs(by))} ${unitOf(ex)}${isAssisted(ex) ? ' assist' : ''}`;
  };
  const rows = progressOf(resolveWorkouts([w], state.exMap)[0], trainingLog(), state.exMap, state.settings);
  return rows.length ? `<tr><td>Went up 📈</td><td>${rows.map((p) => `${esc(exName(p.exerciseId))} <b>${text(p)}</b>`).join('<br>')}</td></tr>` : '';
}

async function finishWorkout(w) {
  const sum = workoutSummary(w, state.exMap);
  if (!(w.sets || []).length && !(w.blocks || []).length) {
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
  endRunningBlocks(w, w.end);
  stopRest();
  if (!(await persist(w))) { w.end = null; return; }
  const s2 = workoutSummary(w, state.exMap);
  await go('#today');
  ui.vsPlan = false;
  openSheet(`
    <div class="sheet-head"><h3 class="grow">Workout done 💪</h3></div>
    ${workoutMap(w)}
    ${earlyHint(planOf(w) || activePlan())}
    <table class="kv">
      ${cycleRow(w)}
      <tr><td>Duration</td><td>${formatDuration(s2.durationMs)}</td></tr>
      <tr><td>Exercises</td><td>${s2.exercises}</td></tr>
      <tr><td>Working sets</td><td>${s2.workingSets}${sum.warmupSets ? ` (+${sum.warmupSets} warm-up)` : ''}</td></tr>
      ${s2.cardioSec ? `<tr><td>Cardio</td><td>${Math.round(s2.cardioSec / 60)} min</td></tr>` : ''}
      ${Object.entries(BLOCK_KINDS).map(([k, v]) => { const b = blockOf(w, k); return b ? `<tr><td>${v.label}</td><td>${blockMinutes(b)} min</td></tr>` : ''; }).join('')}
      <tr><td>Volume</td><td>${s2.volumeKg.toLocaleString('en-GB')} kg</td></tr>
      <tr><td>Muscles</td><td>${esc(musclesText(s2.muscles)) || '—'}</td></tr>
      ${wentUpRow(w)}
    </table>
    ${state.settings.devMode ? '<button class="block" id="devnote" style="margin-top:14px">💡 How did the app do today?</button>' : ''}
    <button class="primary big" id="ok" style="margin-top:14px">OK</button>`);
  $('#ok').onclick = () => closeSheet();
  $('#sheet').onclick = (e) => { if (!onMapView(e, w)) onEarlyClick(e); };
  if ($('#devnote')) $('#devnote').onclick = () => openNoteSheet();
}
