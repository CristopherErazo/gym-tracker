// One workout next to what was planned for it: per exercise and per muscle. Calculated, never stored.
// workout.planned = [{ exerciseId, sets }] is the session as it was saved in the cycle when the workout started.
import { REGION_IDS } from './muscles.js';
import { regionCoverage } from './coverage.js';
import { isCardio } from './cardio.js';
import { targetIdOf, resolveWorkouts } from './merges.js';

const NOTABLE = 0.5; // sets; less of a difference counts as planned

// The planned items, or null. `exact` is false for workouts from before `planned` was saved:
// then only the exercises still in the workout are known.
export function plannedOf(w) {
  if (w.planned?.length) return { items: w.planned, exact: true };
  const items = (w.exercises || []).filter((e) => e.plannedSets).map((e) => ({ exerciseId: e.exerciseId, sets: e.plannedSets }));
  return w.planId && items.length ? { items, exact: false } : null;
}

const side = (done, planned) => (done - planned >= NOTABLE ? 'more' : planned - done >= NOTABLE ? 'less' : 'same');

// { exact, regions: { region: { planned, done, side: ''|'less'|'same'|'more' } }, exercises: [{ exerciseId, planned, done, side }] }
// `exercises` lists only those that differ. Cardio and warm-ups are left out.
export function compareWithPlan(w, exMap) {
  const plan = plannedOf(w);
  if (!plan) return null;
  const counts = new Map();
  const row = (id) => {
    const key = targetIdOf(id, exMap);
    if (!counts.has(key)) counts.set(key, { exerciseId: key, planned: 0, done: 0 });
    return counts.get(key);
  };
  const usable = (id) => { const ex = exMap.get(targetIdOf(id, exMap)); return ex && !isCardio(ex); };
  for (const i of plan.items) if (usable(i.exerciseId)) row(i.exerciseId).planned += i.sets || 0;
  const work = (resolveWorkouts([w], exMap)[0].sets || []).filter((s) => !s.warmup);
  for (const s of work) if (usable(s.exerciseId)) row(s.exerciseId).done += 1;
  const rows = [...counts.values()];
  const asSets = rows.flatMap((r) => Array.from({ length: r.planned }, () => ({ exerciseId: r.exerciseId })));
  const planned = regionCoverage(asSets, exMap);
  const done = regionCoverage(work, exMap);
  const regions = Object.fromEntries(REGION_IDS.map((r) => {
    const [p, d] = [planned[r].sets, done[r].sets];
    return [r, { planned: p, done: d, side: p || d ? side(d, p) : '' }];
  }));
  return { exact: plan.exact, regions, exercises: rows.filter((r) => r.done !== r.planned).map((r) => ({ ...r, side: side(r.done, r.planned) })) };
}
