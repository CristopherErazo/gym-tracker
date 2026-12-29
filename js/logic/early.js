// Work of a later session that was already done as an extra in this cycle. Calculated; the user decides what to do with it.
import { currentCycle, cycleStatus, cycleWorkouts, liveSessions, sessionOf, withAdjusted, withSkipped } from './plans.js';
import { applyChanges } from './optimizer.js';
import { isCardio } from './cardio.js';

const add = (map, id, n) => map.set(id, (map.get(id) || 0) + n);

// Sets done in this cycle that no session had planned: Map(exerciseId → sets).
function extraSets(plan, workouts, exMap) {
  const out = new Map();
  for (const w of cycleWorkouts(plan, workouts)) {
    if (!w.end) continue;
    const session = w.planId === plan.id ? sessionOf(plan, w.sessionId) : null;
    const planned = new Set([
      ...(w.exercises || []).filter((e) => e.plannedSets).map((e) => e.exerciseId),
      ...(session?.items || []).map((i) => i.exerciseId), // workouts linked by hand have no plannedSets
    ]);
    for (const s of w.sets || []) if (!s.warmup && !planned.has(s.exerciseId) && !isCardio(exMap.get(s.exerciseId))) add(out, s.exerciseId, 1);
  }
  return out;
}

// [{ type: 'remove'|'sets', sessionId, exerciseId, from, sets, done }], as changes for applyChanges().
// The latest session gives way first. Nothing during a workout.
export function doneEarly(plan, workouts, exMap) {
  const st = cycleStatus(plan, workouts);
  if (!currentCycle(plan) || st.complete || st.rows.some((r) => r.state === 'active')) return [];
  const extra = extraSets(plan, workouts, exMap);
  if (!extra.size) return [];
  // Sets the cycle has already lost against the plan (an earlier yes to this, a skipped session) are not taken off twice.
  const lost = new Map();
  for (const s of liveSessions(plan)) for (const i of s.items || []) add(lost, i.exerciseId, i.sets);
  for (const r of st.rows) if (r.state !== 'skipped') for (const i of r.session.items || []) add(lost, i.exerciseId, -i.sets);
  const left = new Map([...extra].map(([id, n]) => [id, n - Math.max(0, lost.get(id) || 0)]));
  const out = [];
  for (const { session } of st.rows.filter((r) => r.state === 'todo').reverse()) {
    for (const i of session.items || []) {
      const have = left.get(i.exerciseId) || 0;
      let sets = i.sets - Math.min(have, i.sets);
      if (sets === 1) sets = 0; // not worth setting up the exercise for
      const off = i.sets - sets;
      if (have < 1 || (sets && off < 2)) continue;
      left.set(i.exerciseId, have - Math.min(have, off));
      out.push({ type: sets ? 'sets' : 'remove', sessionId: session.id, exerciseId: i.exerciseId, from: i.sets, sets, done: extra.get(i.exerciseId) });
    }
  }
  return out;
}

// Sessions that would have nothing left after these changes.
export function emptiedBy(plan, changes, workouts, exMap) {
  return cycleStatus(plan, workouts).rows.filter((r) => changes.some((c) => c.sessionId === r.session.id)
    && !applyChanges(r.session.id, r.session.items, changes, exMap).length).map((r) => r.session.id);
}

// The plan with that work taken off, this cycle only. A session with nothing left counts as skipped.
export function withoutEarly(plan, changes, workouts, exMap) {
  const rows = cycleStatus(plan, workouts).rows.filter((r) => changes.some((c) => c.sessionId === r.session.id));
  const empty = emptiedBy(plan, changes, workouts, exMap);
  let out = withAdjusted(plan, Object.fromEntries(rows.filter((r) => !empty.includes(r.session.id))
    .map((r) => [r.session.id, applyChanges(r.session.id, r.session.items, changes, exMap)])));
  for (const id of empty) out = withSkipped(out, id, true);
  return out;
}
