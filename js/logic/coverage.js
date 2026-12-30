// How much work each muscle region got: fractional set counting (main 1, ½, ¼; see muscles.js). Calculated, never stored.
import { REGION_IDS, muscleWeightsOf } from './muscles.js';
import { isCardio } from './cardio.js';
import { toMs } from './time.js';

// Working sets of non-deleted workouts with from <= time <= to (ms).
export const setsBetween = (workouts, from, to) => workouts.filter((w) => !w.deleted)
  .flatMap((w) => w.sets || []).filter((s) => !s.warmup && toMs(s.at) >= from && toMs(s.at) <= to);

// { region: { sets, by: [{ exerciseId, sets }] } } for every region; `by` is sorted, biggest share first.
export function regionCoverage(sets, exMap) {
  const out = Object.fromEntries(REGION_IDS.map((r) => [r, { sets: 0, by: [] }]));
  for (const s of sets) {
    const ex = exMap.get(s.exerciseId);
    if (s.warmup || !ex || isCardio(ex)) continue;
    for (const [r, share] of Object.entries(muscleWeightsOf(ex))) {
      if (!out[r]) continue;
      out[r].sets += share;
      const row = out[r].by.find((x) => x.exerciseId === s.exerciseId);
      if (row) row.sets += share; else out[r].by.push({ exerciseId: s.exerciseId, sets: share });
    }
  }
  for (const c of Object.values(out)) c.by.sort((a, b) => b.sets - a.sets);
  return out;
}

// Color step 0–4 for a number of sets. Weekly volume of about 10+ sets is the usual muscle-building range.
export const STEP_LABELS = ['0', '< 4', '4–6', '7–9', '10+'];
export const stepForSets = (n) => (n <= 0 ? 0 : n < 4 ? 1 : n < 7 ? 2 : n < 10 ? 3 : 4);

// Color step 0–4 for the share of a target (planned sets or weekly target), so every period reads the same way.
// 'more': trained although there is no target.
export const SHARE_LABELS = ['0', '< 50%', '50%+', '75%+', 'target'];
export function stepForShare(sets, target) {
  if (sets <= 0) return 0;
  if (!(target > 0)) return 'more';
  const share = sets / target + 1e-9;
  return share < 0.5 ? 1 : share < 0.75 ? 2 : share < 1 ? 3 : 4;
}

// Color step for a muscle's level in one exercise.
export const stepForLevel = (level) => ({ 1: 4, 0.5: 2, 0.25: 1 }[level] || 0);

// One workout, muscle by muscle: what today's list trains and how much of it is done.
// rows: [{ exerciseId, target (sets) }].  Returns { region: { planned, done, state: ''|'left'|'part'|'done', by: [{ exerciseId, done, planned }] } }
export function workoutProgress(rows, sets, exMap) {
  const work = sets.filter((s) => !s.warmup);
  const doneOf = (id) => work.filter((s) => s.exerciseId === id).length;
  const all = rows.map((r) => ({ ...r, target: Math.max(r.target, doneOf(r.exerciseId)) }));
  const planned = regionCoverage(all.flatMap((r) => Array.from({ length: r.target }, () => ({ exerciseId: r.exerciseId }))), exMap);
  const done = regionCoverage(work, exMap);
  return Object.fromEntries(REGION_IDS.map((r) => {
    const [p, d] = [planned[r].sets, done[r].sets];
    // Less than one set in total (a little help) is not something to do or to miss.
    const state = p < 1 ? '' : d <= 0 ? 'left' : d < p - 1e-6 ? 'part' : 'done';
    return [r, { planned: p, done: d, state, by: planned[r].by.map((b) => ({ exerciseId: b.exerciseId, planned: b.sets, done: done[r].by.find((x) => x.exerciseId === b.exerciseId)?.sets || 0 })) }];
  }));
}
