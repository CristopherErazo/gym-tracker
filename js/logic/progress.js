// Progression: the weight and reps to try today, calculated from past workouts (data rule 1: nothing is stored).
// Double progression: more reps at the same weight up to the top of the rep range, then one step more weight.
import { toMs } from './time.js';
import { isCardio } from './cardio.js';
import { repsLeft } from './effort.js';
import { liveWorkouts, isWorkingSet, targetSetsFor } from './stats.js';
import { DEFAULT_REPS, repRangeFor } from './plans.js';
import { stepFor, shownWeight, storedWeight, isAssisted, totalLoadKg, unitOf, fmtNum } from './units.js';

const STUCK_AFTER = 3; // workouts without progress
const MARGIN = 2; // a new weight may cost this many reps below the range
const MAX_REPS = 30; // the estimate says nothing useful beyond this

const EPS = 1e-6;
const sameKg = (a, b) => Math.abs(a - b) < 0.01;
const sameRange = (a, b) => a[0] === b[0] && a[1] === b[1];
const rangeOf = (entry) => (entry?.repMin ? [entry.repMin, entry.repMax || entry.repMin] : null);
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));
const avg = (sets) => sets.reduce((t, s) => t + (s.reps || 0), 0) / sets.length;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Epley: estimated weight for one rep, and the reps left in it at another weight.
export const oneRepMax = (load, reps) => load * (1 + reps / 30);
const repsAt = (max, load) => 30 * (max / load - 1);

// What was really lifted, for the estimate. 0 = unknown (bodyweight and assisted exercises: the body is not in the log).
const loadOf = (kg, ex) => (isAssisted(ex) || ex.type === 'bodyweight' ? 0 : totalLoadKg(kg, ex) ?? kg);

// One step heavier (1) or lighter (-1), in the unit the user sees. Assistance goes the other way and stops at 0.
function stepped(kg, ex, dir, steps = 1) {
  const by = stepFor(ex) * steps * dir * (isAssisted(ex) ? -1 : 1);
  return storedWeight(Math.max(0, Math.round((shownWeight(kg, ex) + by) * 100) / 100), ex);
}

// The set today's values start from: the last working set, if possible not one to failure (its reps are a test result).
export function lastWorkSet(sets) {
  const work = sets.filter(isWorkingSet).reverse();
  return work.find((s) => !s.toFailure) || work[0] || null;
}

// Past workouts with this exercise, newest first:
// { at, range (null without a plan), planned, sets, kg (the working weight), work (planned sets done at that weight or more) }
// Workouts without a plan are judged by today's number of sets, `defaultSets`.
function historyOf(ex, workouts, defaultSets, excludeWorkoutId) {
  const rows = [];
  for (const w of liveWorkouts(workouts)) {
    if (w.id === excludeWorkoutId) continue;
    const sets = (w.sets || []).filter((s) => s.exerciseId === ex.id && isWorkingSet(s)).sort((a, b) => toMs(a.at) - toMs(b.at));
    if (!sets.length) continue;
    const entry = (w.exercises || []).find((e) => e.exerciseId === ex.id);
    const planned = entry?.plannedSets || defaultSets;
    const { kg = 0 } = lastWorkSet(sets);
    const work = sets.filter((s) => (s.kg ?? 0) > kg - 0.01).slice(0, planned);
    rows.push({ at: sets[sets.length - 1].at, range: rangeOf(entry), planned, sets, kg, work });
  }
  return rows.sort((a, b) => toMs(b.at) - toMs(a.at));
}

// Without a plan: 8–12, unless the user clearly trains in another range (sets of 5, sets of 20).
function usualRange(h) {
  const reps = h.work.map((s) => s.reps || 0);
  const mid = Math.floor(avg(h.work));
  return mid < DEFAULT_REPS[0] - MARGIN || mid > DEFAULT_REPS[1] + MARGIN ? repRangeFor(reps) : DEFAULT_REPS;
}

// Best estimated one-rep max of a workout, in loadOf() kg.
const bestMax = (h, ex, withEffort) => Math.max(...h.sets.map((s) => oneRepMax(loadOf(s.kg ?? 0, ex), (s.reps || 0) + (withEffort ? repsLeft(s) || 0 : 0))));

// What went up from workout `a` to workout `b`: { kg } or { reps } (over the same number of sets), else null.
function gain(a, b) {
  if (!sameKg(a.kg, b.kg)) return b.kg > a.kg ? { kg: b.kg } : null;
  const n = Math.min(a.work.length, b.work.length);
  const sum = (h) => h.work.slice(0, n).reduce((t, s) => t + (s.reps || 0), 0);
  return sum(b) > sum(a) ? { reps: sum(b) - sum(a) } : null;
}

function isStuck(refs, ex) {
  if (refs.length < STUCK_AFTER) return false;
  const first = refs[STUCK_AFTER - 1];
  return refs.slice(0, STUCK_AFTER - 1).every((h) => !gain(first, h) && bestMax(h, ex) <= bestMax(first, ex) + 0.01);
}

const belowRange = (h, range) => h.work.filter((s) => !s.toFailure && (s.reps || 0) < (h.range || range)[0]).length >= Math.min(2, h.planned);

// Suggestion for the first set of `ex` today, or null (first time, cardio, timed).
//   entry   today's workout entry (planned sets and rep range, if any)
//   result  { kg, reps, kind, reason, stuck, last: { kg, reps }, comparedWith: date or null (when it isn't the last workout) }
export function suggestNext(ex, workouts, { entry = null, settings = {}, excludeWorkoutId = null } = {}) {
  if (!ex || isCardio(ex) || ex.measure === 'time') return null;
  const setsToday = entry?.plannedSets || targetSetsFor(ex, settings);
  const all = historyOf(ex, workouts, setsToday, excludeWorkoutId);
  // Assistance logged as a positive number (before v0.4): it can't be told from added weight.
  if (!all.length || (isAssisted(ex) && all[0].kg > 0)) return null;

  const range = rangeOf(entry) || all[0].range || usualRange(all[0]);
  const [min, max] = range;
  // The same exercise can be heavy in one session and light in another: compare with the last time in this rep range.
  const refs = all.filter((h) => (!h.range || sameRange(h.range, range)) && !(isAssisted(ex) && h.kg > 0));
  const h = refs[0] || all[0];
  const { kg } = h;
  const last = lastWorkSet(all[0].sets);
  const result = (kind, newKg, reps, reason) => ({
    kg: newKg, reps, kind, reason,
    stuck: ['reps', 'hold'].includes(kind) && isStuck(refs, ex),
    last: { kg: last.kg ?? 0, reps: last.reps ?? 0 },
    comparedWith: h === all[0] ? null : h.at,
  });

  const u = `${unitOf(ex)}${isAssisted(ex) ? ' assist' : ''}`;
  const change = (to) => { const d = shownWeight(to, ex) - shownWeight(kg, ex); return `${d < 0 ? '−' : '+'}${fmtNum(Math.abs(d))} ${u}`; };
  const normal = h.work.filter((s) => !s.toFailure);
  const done = Math.floor(avg(normal.length ? normal : h.work) + EPS);

  // Another rep range than ever before: estimate the weight for the middle of the range.
  if (!refs.length || (!h.range && done < min - MARGIN)) {
    const load = loadOf(kg, ex);
    const goal = oneRepMax(1, (min + max) / 2);
    const text = `${min === max ? min : `${min}–${max}`} reps`;
    if (load <= 0) return result('range', kg, clamp(done, range), `Same weight, now for ${text}.`);
    const perStep = loadOf(stepped(kg, ex, 1), ex) - load;
    const steps = Math.floor((bestMax(h, ex, true) / goal - load) / perStep + EPS);
    let to = steps < 0 ? stepped(kg, ex, -1, -steps) : stepped(kg, ex, 1, steps);
    if (to <= 0) to = Math.min(kg, stepped(0, ex, 1));
    return result('range', to, min, `Estimated from last time, now for ${text}.`);
  }

  const reached = h.work.length >= h.planned && h.work.every((s) => (s.reps || 0) >= max);
  const heavier = stepped(kg, ex, 1);
  if (reached) {
    if (normal.some((s) => repsLeft(s) === 0)) return result('hold', kg, done, 'Same weight: last time you had 0 reps left.');
    if (heavier === kg) return result('hold', kg, done, 'No assistance left: you are ready to try it without the machine.');
    const load = loadOf(kg, ex);
    const next = loadOf(heavier, ex);
    // A step that is big for this weight (5 → 7.5 kg): more reps first, until the next weight looks doable.
    const needed = load > 0 ? Math.ceil(30 * ((next / load) * oneRepMax(1, min - MARGIN) - 1) - EPS) : 0;
    if (load > 0 && done < Math.min(needed, MAX_REPS) && repsAt(bestMax(h, ex, true), next) < min - MARGIN - EPS) {
      return result('reps', kg, done + 1, `More reps first: ${change(heavier)} is a big step from ${fmtNum(shownWeight(kg, ex))} ${u}.`);
    }
    const n = h.planned;
    return result('up', heavier, min, `${change(heavier)}: ${h.sets.length === n && n > 1 ? 'all ' : ''}${plural(n, 'set')} reached ${max} reps.`);
  }

  // Too heavy twice in a row at the same weight.
  const lighter = stepped(kg, ex, -1);
  if (refs[1] && sameKg(refs[1].kg, kg) && belowRange(h, range) && belowRange(refs[1], range)
    && !sameKg(lighter, kg) && (lighter > 0 || isAssisted(ex) || ex.type === 'bodyweight')) {
    return result('down', lighter, clamp(done + 1, range), `${change(lighter)}: below ${min} reps in the last 2 workouts.`);
  }
  if (h.work.length < h.planned && done >= min) {
    return result('hold', kg, clamp(done, range), `Same weight: last time only ${h.work.length} of ${plural(h.planned, 'set')} at this weight.`);
  }
  const reps = clamp(done + 1, range);
  const then = isAssisted(ex) ? 'take off assistance' : 'add weight';
  return result('reps', kg, reps, `Same weight, ${reps} reps. ${setsToday > 1 ? `When all ${setsToday} sets reach ${max}` : `At ${max}`}, ${then}.`);
}

// What went up in workout `w` compared with the time before, in the same rep range: [{ exerciseId, kg?, reps? }]
export function progressOf(w, workouts, exMap, settings = {}) {
  const start = toMs(w.start);
  const before = workouts.filter((x) => x.id !== w.id && toMs(x.start) < start);
  return [...new Set((w.sets || []).filter(isWorkingSet).map((s) => s.exerciseId))].flatMap((exerciseId) => {
    const ex = exMap.get(exerciseId);
    if (!ex || isCardio(ex) || ex.measure === 'time') return [];
    const target = targetSetsFor(ex, settings);
    const [now] = historyOf(ex, [w], target, null);
    const prev = historyOf(ex, before, target, null).find((h) => !h.range || !now.range || sameRange(h.range, now.range));
    const up = prev && !(isAssisted(ex) && Math.max(prev.kg, now.kg) > 0) ? gain(prev, now) : null;
    if (!up) return [];
    return [{ exerciseId, ...up, ...(up.kg !== undefined ? { fromKg: prev.kg } : {}) }];
  });
}
