// Where the user felt an exercise, noted after doing it. Optional; missing means not answered.
//   workout.exercises[].felt = { regions: { region: 1 (some) | 2 (strong) }, limiter?: id of LIMITERS, note? }
// When that differs from the exercise's muscle weights again and again, the app offers to change them. The user decides.
import { REGION_IDS, muscleWeightsOf, regionLabel } from './muscles.js';
import { toMs } from './time.js';

export const LIMITERS = { muscle: 'The muscle itself', grip: 'Grip', breath: 'Breath', joint: 'A joint', balance: 'Balance' };
const LAST = 4; // the most recent answers
const OFTEN = 3; // of those

export const feltText = (f) => [
  ...[[2, 'strong'], [1, 'some']].flatMap(([l, word]) => {
    const list = REGION_IDS.filter((r) => f?.regions?.[r] === l).map(regionLabel);
    return list.length ? [`${list.join(', ')} (${word})`] : [];
  }),
  f?.limiter && LIMITERS[f.limiter] ? `stopped by: ${LIMITERS[f.limiter].toLowerCase()}` : '',
  f?.note || '',
].filter(Boolean).join(' · ');

// Tap order on the body: off → strong → some → off.
export const nextFelt = (level) => ({ 0: 2, 2: 1, 1: 0 }[level || 0]);

// Answers about one exercise, newest first: [{ felt, workoutId }]
export const feltHistory = (workouts, exerciseId) => workouts.filter((w) => !w.deleted)
  .flatMap((w) => (w.exercises || []).filter((e) => e.exerciseId === exerciseId && Object.keys(e.felt?.regions || {}).length).map((e) => ({ felt: e.felt, workoutId: w.id, at: toMs(w.start) })))
  .sort((a, b) => b.at - a.at);

// { changes: [{ region, from, to, times, of }], weights (with the changes), key } or null.
// Felt more than the weights say → at least ½ (strong) or ¼ (some). A main muscle that is hardly ever felt → ½, as long as another main one is left.
export function feltSuggestion(ex, workouts) {
  const last = feltHistory(workouts, ex.id).slice(0, LAST);
  if (last.length < OFTEN) return null;
  const now = muscleWeightsOf(ex);
  const times = (r, level) => last.filter((x) => (x.felt.regions[r] || 0) >= level).length;
  const weights = { ...now };
  const changes = [];
  const set = (region, to, n) => { changes.push({ region, from: now[region] || 0, to, times: n, of: last.length }); weights[region] = to; };
  for (const r of REGION_IDS) {
    if (times(r, 2) >= OFTEN) { if ((now[r] || 0) < 0.5) set(r, 0.5, times(r, 2)); }
    else if (times(r, 1) >= OFTEN && !now[r]) set(r, 0.25, times(r, 1));
  }
  const missed = (r) => last.length - times(r, 1);
  for (const r of REGION_IDS.filter((x) => now[x] === 1 && missed(x) >= OFTEN)) {
    if (REGION_IDS.some((x) => x !== r && weights[x] === 1)) set(r, 0.5, missed(r));
  }
  return changes.length ? { changes, weights, key: `${ex.id}:${last[0].workoutId}` } : null;
}
