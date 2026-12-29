// Everything here is calculated from the log (data rule 1). Nothing is stored.
import { MUSCLES, RECENT_HOURS } from './constants.js';
import { toMs, weekStart } from './time.js';
import { toDisplay, fmtNum } from './units.js';
import { isCardio, cardioText } from './cardio.js';

export const liveWorkouts = (workouts) => workouts.filter((w) => !w.deleted);

export const isWorkingSet = (s) => !s.warmup;

export function targetFor(settings, muscle) {
  const v = settings?.weeklyTargets?.[muscle];
  return Number.isFinite(v) ? v : settings?.weeklyTargetDefault ?? 8;
}

// Working sets per muscle group in the week containing `now`, or since `from` (ms).
// Main muscles count 1; secondary muscles count `secondaryWeight` (0 by decision, see DECISIONS.md).
export function weeklyMuscleSets(workouts, exMap, { now = new Date(), weekStartsOn = 1, secondaryWeight = 0, from = weekStart(now, weekStartsOn).getTime() } = {}) {
  const to = now.getTime();
  const totals = Object.fromEntries(MUSCLES.map((m) => [m, 0]));
  for (const w of liveWorkouts(workouts)) {
    for (const s of w.sets || []) {
      if (!isWorkingSet(s)) continue;
      const t = toMs(s.at);
      if (!(t >= from && t <= to)) continue;
      const ex = exMap.get(s.exerciseId);
      if (!ex) continue;
      for (const m of ex.primaryMuscles || []) if (m in totals) totals[m] += 1;
      if (secondaryWeight) for (const m of ex.secondaryMuscles || []) if (m in totals) totals[m] += secondaryWeight;
    }
  }
  return totals;
}

// Most recent working set time (ms) per muscle group (main muscles only), or null.
export function lastTrained(workouts, exMap, { now = new Date() } = {}) {
  const last = Object.fromEntries(MUSCLES.map((m) => [m, null]));
  const nowMs = now.getTime();
  for (const w of liveWorkouts(workouts)) {
    for (const s of w.sets || []) {
      if (!isWorkingSet(s)) continue;
      const t = toMs(s.at);
      if (!Number.isFinite(t) || t > nowMs) continue;
      const ex = exMap.get(s.exerciseId);
      if (!ex) continue;
      for (const m of ex.primaryMuscles || []) if (m in last && (last[m] === null || t > last[m])) last[m] = t;
    }
  }
  return last;
}

// 'met' | 'recent' | 'behind'
export function muscleStatus({ sets, target, lastMs, now = new Date(), recentHours = RECENT_HOURS }) {
  if (sets >= target) return 'met';
  if (lastMs !== null && now.getTime() - lastMs < recentHours * 3600000) return 'recent';
  return 'behind';
}

// Sets of an exercise in the most recent other workout that has it, ordered by time.
export function previousSets(workouts, exerciseId, { excludeWorkoutId = null, before = null } = {}) {
  let best = null;
  let bestMs = -Infinity;
  for (const w of liveWorkouts(workouts)) {
    if (w.id === excludeWorkoutId) continue;
    const sets = (w.sets || []).filter((s) => s.exerciseId === exerciseId);
    if (!sets.length) continue;
    const ms = Math.max(...sets.map((s) => toMs(s.at)));
    if (before !== null && ms >= before) continue;
    if (ms > bestMs) { bestMs = ms; best = sets; }
  }
  return best ? [...best].sort((a, b) => toMs(a.at) - toMs(b.at)) : [];
}

// "45 × 10, 10, 9" (working sets; consecutive equal weights are grouped). Weights in `unit` (kg or lb).
export function formatSetsShort(sets, { timed = false, unit = 'kg', assisted = false, cardio = false } = {}) {
  const work = sets.filter(isWorkingSet);
  if (!work.length) return '';
  if (cardio) return work.map(cardioText).join(' | ');
  const groups = [];
  for (const s of work) {
    const val = timed ? `${s.sec ?? 0}s` : `${s.reps ?? 0}`;
    const g = groups[groups.length - 1];
    if (g && g.kg === s.kg) g.vals.push(val);
    else groups.push({ kg: s.kg, vals: [val] });
  }
  const w = (kg) => { const v = toDisplay(kg, unit) * (assisted ? -1 : 1); return fmtNum(v === 0 ? 0 : v); };
  return groups.map((g) => `${assisted ? 'assist ' : ''}${w(g.kg)} × ${g.vals.join(', ')}`).join(' · ');
}

export function fmtKg(kg) {
  const n = Number(kg) || 0;
  return `${Math.round(n * 100) / 100}`;
}

// Pre-fill for the next set: the matching working set from last time,
// else the last set logged now, else the last working set from last time, else defaults.
export function prefill({ current = [], previous = [], warmup = false, timed = false }) {
  const cur = current.filter((s) => !!s.warmup === warmup);
  const prev = previous.filter((s) => !!s.warmup === warmup);
  const pick = prev[cur.length] ?? cur[cur.length - 1] ?? prev[prev.length - 1]
    ?? (warmup ? null : current[current.length - 1]) ?? null;
  if (pick) return { kg: pick.kg ?? 0, reps: pick.reps ?? 10, sec: pick.sec ?? 30 };
  return { kg: 0, reps: timed ? 0 : 10, sec: 30 };
}

export function workoutSummary(w, exMap) {
  const work = (w.sets || []).filter(isWorkingSet);
  const muscles = new Set();
  const exIds = new Set();
  let volume = 0;
  let strengthSets = 0;
  let cardioSec = 0;
  for (const s of work) {
    exIds.add(s.exerciseId);
    const ex = exMap.get(s.exerciseId);
    if (isCardio(ex)) { cardioSec += Number(s.sec) || 0; continue; }
    strengthSets++;
    for (const m of ex?.primaryMuscles || []) muscles.add(m);
    if (s.kg > 0 && s.reps > 0) volume += s.kg * s.reps;
  }
  const startMs = toMs(w.start);
  const endMs = w.end ? toMs(w.end) : Date.now();
  return {
    workingSets: strengthSets, // cardio entries are not counted as sets
    cardioSec,
    warmupSets: (w.sets || []).length - work.length,
    exercises: exIds.size,
    muscles: MUSCLES.filter((m) => muscles.has(m)),
    durationMs: endMs - startMs,
    volumeKg: Math.round(volume),
  };
}

export const DEFAULT_TARGET_SETS = 4;

// Planned working sets for an exercise: its own target, else the settings default, else 4. Cardio: 1 entry.
export function targetSetsFor(ex, settings) {
  if (isCardio(ex)) return 1;
  const own = Number(ex?.targetSets);
  if (Number.isInteger(own) && own > 0) return own;
  const def = Number(settings?.defaultTargetSets);
  return Number.isInteger(def) && def > 0 ? def : DEFAULT_TARGET_SETS;
}

// IDs of exercises with at least one logged set in a non-deleted workout (to mark the never-done ones).
export function doneExerciseIds(workouts) {
  const ids = new Set();
  for (const w of workouts) if (!w.deleted) for (const s of w.sets || []) ids.add(s.exerciseId);
  return ids;
}
