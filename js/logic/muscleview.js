// The muscle list on Today: one row per muscle, most missing first. Calculated, never stored.
import { MUSCLES } from './constants.js';
import { REGIONS, REGION_IDS, muscleWeightsOf } from './muscles.js';
import { isCardio } from './cardio.js';
import { liveWorkouts, muscleStatus } from './stats.js';
import { toMs } from './time.js';

const byMissing = (rows) => rows.map((r, i) => ({ ...r, i })).sort((a, b) => b.missing - a.missing || a.i - b.i).map(({ i, ...r }) => r);
const row = (id, sets, target, last) => ({ id, sets, target, missing: Math.max(0, target - sets), last });

export const isMissing = (r) => r.missing >= 1 - 1e-9; // less than one set is not something to do

// This cycle: the 19 regions, done and planned (from cycleCoverage).
export const cycleRows = ({ done, planned }, last) => byMissing(REGION_IDS.map((r) => row(r, done[r].sets, planned[r].sets, last[r])));

// A week: the 13 groups against their weekly target. totals and last: { group: … }; targetOf(group) → sets.
export const weekRows = (totals, last, targetOf, now = new Date()) => byMissing(MUSCLES.map((m) => {
  const r = row(m, totals[m], targetOf(m), last[m]);
  return { ...r, status: muscleStatus({ sets: r.sets, target: r.target, lastMs: r.last, now }) };
}));

export const regionsOf = (group) => REGIONS.filter((r) => r.group === group).map((r) => r.id);

// Which exercises gave a group its sets (main muscles only), biggest share first.
export function groupBy(sets, exMap, group) {
  const n = new Map();
  for (const s of sets) if (!s.warmup && exMap.get(s.exerciseId)?.primaryMuscles?.includes(group)) n.set(s.exerciseId, (n.get(s.exerciseId) || 0) + 1);
  return [...n].map(([exerciseId, count]) => ({ exerciseId, sets: count })).sort((a, b) => b.sets - a.sets);
}

// Most recent working set (ms) per region, as a main muscle, or null.
export function lastPerRegion(workouts, exMap, { now = new Date() } = {}) {
  const last = Object.fromEntries(REGION_IDS.map((r) => [r, null]));
  for (const s of liveWorkouts(workouts).flatMap((w) => w.sets || [])) {
    const ex = exMap.get(s.exerciseId);
    const t = toMs(s.at);
    if (s.warmup || !ex || isCardio(ex) || !(t <= now.getTime())) continue;
    for (const [r, share] of Object.entries(muscleWeightsOf(ex))) if (share === 1 && r in last && (last[r] === null || t > last[r])) last[r] = t;
  }
  return last;
}
