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

// Color step for a muscle's level in one exercise.
export const stepForLevel = (level) => ({ 1: 4, 0.5: 2, 0.25: 1 }[level] || 0);
