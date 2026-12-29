// Numbers behind the charts. Everything is calculated from the log (data rule 1).
import { toMs, weekStart } from './time.js';
import { isWorkingSet, liveWorkouts } from './stats.js';
import { isCardio } from './cardio.js';
import { isAssisted, isPerHand, shownWeight, toDisplay, totalLoadKg, unitOf } from './units.js';
import { oneRepMax } from './progress.js';
import { setsBetween, regionCoverage } from './coverage.js';
import { cycleWorkouts } from './plans.js';

const DAY = 86400000;
const r1 = (n) => Math.round(n * 10) / 10;

// What to follow for an exercise: { label, unit, lowerIsBetter?, note?, of: (set) => number or null }
function measureOf(ex, sets) {
  if (isCardio(ex)) return { label: 'Time', unit: 'min', sum: true, of: (s) => (s.sec > 0 ? s.sec / 60 : null) };
  if (ex.measure === 'time') return { label: 'Longest hold', unit: 's', of: (s) => (s.sec > 0 ? s.sec : null) };
  const unit = unitOf(ex);
  // Positive values on an assisted exercise come from before v0.4 and can't be told from added weight.
  if (isAssisted(ex)) return { label: 'Least assistance', unit, lowerIsBetter: true, of: (s) => (s.kg <= 0 && s.reps > 0 ? shownWeight(s.kg, ex) : null) };
  if (!sets.some((s) => s.kg > 0)) return { label: 'Most reps', unit: 'reps', of: (s) => (s.reps > 0 ? s.reps : null) };
  if (ex.type === 'bodyweight') return { label: 'Most added weight', unit, of: (s) => (s.reps > 0 ? toDisplay(s.kg, unit) : null) };
  const total = ex.baseKg > 0;
  return {
    label: 'Estimated max', unit,
    note: `The weight you could probably lift once${total ? ', with the bar or machine' : isPerHand(ex) ? (ex.type === 'dumbbell' ? ', per hand' : ', per side') : ''}. A rough estimate, best for sets up to about 12 reps.`,
    of: (s) => (s.kg > 0 && s.reps > 0 ? toDisplay(s.reps === 1 ? totalLoadKg(s.kg, ex) ?? s.kg : oneRepMax(totalLoadKg(s.kg, ex) ?? s.kg, s.reps), unit) : null),
  };
}

// One point per finished workout with the exercise, oldest first:
// { label, unit, lowerIsBetter, note, points: [{ at (ms), workoutId, y, sets }], best }
export function trendOf(ex, workouts) {
  const rows = liveWorkouts(workouts).filter((w) => w.end)
    .map((w) => ({ w, sets: (w.sets || []).filter((s) => s.exerciseId === ex.id && isWorkingSet(s)).sort((a, b) => toMs(a.at) - toMs(b.at)) }))
    .filter((r) => r.sets.length).sort((a, b) => toMs(a.w.start) - toMs(b.w.start));
  const { of, sum, ...measure } = measureOf(ex, rows.flatMap((r) => r.sets));
  const pick = measure.lowerIsBetter ? Math.min : Math.max;
  const points = rows.flatMap(({ w, sets }) => {
    const ys = sets.map(of).filter((y) => y !== null);
    return ys.length ? [{ at: toMs(w.start), workoutId: w.id, y: r1(sum ? ys.reduce((a, b) => a + b, 0) : pick(...ys)), sets }] : [];
  });
  return { lowerIsBetter: false, note: '', ...measure, points, best: points.length ? pick(...points.map((p) => p.y)) : null };
}

// Every exercise done at least once, last done first: [{ ex, trend }]
export function trendsByExercise(workouts, exMap) {
  const ids = new Set(liveWorkouts(workouts).flatMap((w) => (w.end ? w.sets || [] : [])).filter(isWorkingSet).map((s) => s.exerciseId));
  return [...ids].flatMap((id) => {
    const ex = exMap.get(id);
    const trend = ex && trendOf(ex, workouts);
    return trend?.points.length ? [{ ex, trend }] : [];
  }).sort((a, b) => b.trend.points.at(-1).at - a.trend.points.at(-1).at || a.ex.name.localeCompare(b.ex.name));
}

/* ---------- Sets per week or per cycle ---------- */

// The last `count` weeks: [{ from, to (ms, inclusive), current }], without empty weeks before the first workout.
export function weeksUntil(now, workouts, { count = 8, weekStartsOn = 1 } = {}) {
  const first = Math.min(...liveWorkouts(workouts).map((w) => toMs(w.start)));
  const thisWeek = weekStart(now, weekStartsOn);
  return Array.from({ length: count }, (_, i) => {
    const day = (weeks) => new Date(thisWeek.getFullYear(), thisWeek.getMonth(), thisWeek.getDate() - 7 * weeks).getTime(); // not a fixed number of ms: summer time
    const back = count - 1 - i;
    return { from: day(back), to: day(back - 1) - 1, current: back === 0 };
  }).filter((w) => w.current || w.to >= first);
}

// Sets logged in a week: all working sets, or the share of one muscle region (1, ½, ¼ per set).
export function setsInWeek(week, workouts, exMap, region = '') {
  return countSets(setsBetween(workouts, week.from, week.to), exMap, region);
}
// The same for one cycle, counted like "This cycle" on the muscle map.
export function setsInCycle(plan, cycle, workouts, exMap, region = '') {
  return countSets(cycleWorkouts(plan, workouts, cycle).flatMap((w) => w.sets || []), exMap, region);
}
function countSets(sets, exMap, region) {
  if (region) return regionCoverage(sets, exMap)[region].sets;
  return sets.filter((s) => isWorkingSet(s) && exMap.has(s.exerciseId) && !isCardio(exMap.get(s.exerciseId))).length;
}

/* ---------- Body ---------- */

// Values of one body measurement with the average of the 7 days up to each: [{ at (ms), y, avg }], oldest first.
export function bodyTrend(body, get) {
  const rows = body.filter((b) => !b.deleted && Number.isFinite(get(b))).map((b) => ({ at: toMs(b.date), y: get(b) })).sort((a, b) => a.at - b.at);
  return rows.map((r) => {
    const near = rows.filter((x) => x.at > r.at - 7 * DAY && x.at <= r.at);
    return { ...r, avg: r1(near.reduce((t, x) => t + x.y, 0) / near.length) };
  });
}

/* ---------- Axis ---------- */

// 2–5 round tick values that enclose lo–hi.
export function ticksFor(lo, hi) {
  if (hi - lo < 1e-9) { const pad = Math.max(1, Math.abs(hi) * 0.05); lo -= lo >= pad ? pad : lo; hi += pad; }
  const raw = (hi - lo) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw - 1e-9);
  const out = [];
  for (let i = Math.floor(lo / step + 1e-9); ; i++) {
    out.push(Math.round(i * step * 1000) / 1000);
    if (i * step >= hi - 1e-9) return out;
  }
}
