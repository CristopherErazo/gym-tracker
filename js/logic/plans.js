// Plans: a cycle is an ordered list of sessions, not tied to weekdays.
//   plan     { id, name, sessions: [{ id, name, items, deleted? }], cycles: [{ n, start, skipped: [sessionId], items?, fit? }],
//              goal?, priorities?, maxMinutes? (see goals.js) }
//            cycles[].items = { sessionId: [item] }: accepted adjustments that count for that cycle only
//            cycles[].fit: the rest of the cycle was put into fewer sessions (see refit.js)
//   item     { exerciseId, sets, repMin?, repMax?, supersetGroup? (see supersets.js), mergedFrom? (see merges.js) }
//   workout  { …, planId?, sessionId?, cycle?, planned?: [{ exerciseId, sets }] (see vsplan.js) } + exercises[] entries with plannedSets?, repMin?, repMax?, supersetGroup? (a copy of the plan that day)
// What's done, next or missing is always calculated from the workouts, never stored.
import { REGION_IDS, muscleWeightsOf } from './muscles.js';
import { regionCoverage } from './coverage.js';
import { isCardio } from './cardio.js';
import { targetSetsFor } from './stats.js';
import { toMs } from './time.js';
import { tidy } from './supersets.js';

export const DEFAULT_REPS = [8, 12];
const REP_RANGES = [[3, 5], [5, 8], DEFAULT_REPS, [12, 15], [15, 20], [20, 30]];

export const liveSessions = (plan) => (plan?.sessions || []).filter((s) => !s.deleted);
export const sessionOf = (plan, id) => (plan?.sessions || []).find((s) => s.id === id) || null;
export const currentCycle = (plan) => (plan?.cycles || [])[(plan?.cycles || []).length - 1] || null;

// A session counts as done when its workout is finished and has at least one working set.
const isDone = (w) => !!w.end && (w.sets || []).some((s) => !s.warmup);
const inCycle = (w, plan, c) => !w.deleted && !!c && w.planId === plan.id && w.cycle === c.n;

// { n, rows: [{ session, state: 'done'|'active'|'skipped'|'todo', workout, adjusted }], done, skipped, total, next, complete }
// `session.items` are the ones of this cycle: with its one-off adjustments, until the cycle is complete.
export function cycleStatus(plan, workouts) {
  const c = currentCycle(plan);
  const linked = workouts.filter((w) => inCycle(w, plan, c)).sort((a, b) => toMs(b.start) - toMs(a.start));
  const rows = liveSessions(plan).map((session) => {
    const own = linked.filter((w) => w.sessionId === session.id);
    const active = own.find((w) => !w.end);
    const done = own.find(isDone);
    const state = active ? 'active' : done ? 'done' : c?.skipped?.includes(session.id) ? 'skipped' : 'todo';
    return { session, state, workout: active || done || null, adjusted: false };
  });
  const count = (s) => rows.filter((r) => r.state === s).length;
  const complete = rows.length > 0 && !count('todo') && !count('active');
  if (!complete) {
    for (const r of rows) {
      const items = c?.items?.[r.session.id];
      if (items) Object.assign(r, { session: { ...r.session, items }, adjusted: true });
    }
  }
  return {
    n: c?.n || 1, rows, done: count('done'), skipped: count('skipped'), total: rows.length,
    next: rows.find((r) => r.state === 'todo')?.session || null,
    complete,
  };
}

// The plan with a new cycle started at `startIso`. Earlier cycles stay as they are.
export const withNewCycle = (plan, startIso) => ({
  ...plan, cycles: [...(plan.cycles || []), { n: (currentCycle(plan)?.n || 0) + 1, start: startIso, skipped: [] }],
});

// The plan with one session of the current cycle skipped, or not skipped any more.
export const withSkipped = (plan, sessionId, on) => ({
  ...plan,
  cycles: plan.cycles.map((c, i) => (i < plan.cycles.length - 1 ? c
    : { ...c, skipped: [...(c.skipped || []).filter((x) => x !== sessionId), ...(on ? [sessionId] : [])] })),
});

// The plan with one-off items for sessions of the current cycle: { sessionId: [item] }; null removes them again.
export const withAdjusted = (plan, bySession) => ({
  ...plan,
  cycles: (plan.cycles || []).map((c, i) => {
    if (i < plan.cycles.length - 1) return c;
    const { items: old, ...rest } = c;
    const items = Object.fromEntries(Object.entries({ ...old, ...bySession }).filter(([, v]) => v));
    return Object.keys(items).length ? { ...rest, items } : rest;
  }),
});

// A new cycle to build on, with the same goal. Its history stays with the original.
export const copyOfPlan = (plan, newId) => ({
  ...Object.fromEntries(['goal', 'priorities', 'maxMinutes'].filter((k) => plan[k] !== undefined).map((k) => [k, structuredClone(plan[k])])),
  id: newId(), name: `${plan.name} (copy)`, sessions: liveSessions(plan).map((s) => ({ ...structuredClone(s), id: newId() })), cycles: [],
});

// Everything trained in a cycle (default: the current one): its own sessions plus unplanned workouts from its start to the next one's.
export function cycleWorkouts(plan, workouts, c = currentCycle(plan)) {
  if (!c) return [];
  const next = plan.cycles[plan.cycles.findIndex((x) => x.n === c.n) + 1];
  const during = (w) => toMs(w.start) >= toMs(c.start) && (!next || toMs(w.start) < toMs(next.start));
  return workouts.filter((w) => !w.deleted && (inCycle(w, plan, c) || (w.planId !== plan.id && during(w))));
}

// Planned items as sets, so that regionCoverage() can count them.
const asSets = (items) => (items || []).flatMap((i) => Array.from({ length: i.sets || 0 }, () => ({ exerciseId: i.exerciseId })));
export const plannedCoverage = (sessions, exMap) => regionCoverage(sessions.flatMap((s) => asSets(s.items)), exMap);

// Per muscle: planned and done sets of this cycle, and what is still missing.
// `missing[r].by` lists the exercises of the sessions still to do that train it.
export function cycleCoverage(plan, workouts, exMap) {
  const status = cycleStatus(plan, workouts);
  const planned = plannedCoverage(liveSessions(plan), exMap);
  const done = regionCoverage(cycleWorkouts(plan, workouts).flatMap((w) => w.sets || []), exMap);
  const ahead = plannedCoverage(status.rows.filter((r) => r.state === 'todo' || r.state === 'active').map((r) => r.session), exMap);
  const missing = Object.fromEntries(REGION_IDS.map((r) => [r, { sets: Math.max(0, planned[r].sets - done[r].sets), by: ahead[r].by }]));
  return { planned, done, missing };
}

/* ---------- Building sessions ---------- */

const hasReps = (ex) => !isCardio(ex) && ex?.measure !== 'time';

export function itemFor(ex, settings) {
  const item = { exerciseId: ex.id, sets: targetSetsFor(ex, settings) };
  if (hasReps(ex)) [item.repMin, item.repMax] = DEFAULT_REPS;
  return item;
}

// The usual rep range that fits the reps done (by their median).
export function repRangeFor(reps) {
  const r = reps.filter((x) => x > 0).sort((a, b) => a - b);
  if (!r.length) return DEFAULT_REPS;
  const mid = r[Math.floor(r.length / 2)];
  const fits = REP_RANGES.filter(([lo, hi]) => mid >= lo && mid <= hi);
  return fits.find((x) => x === DEFAULT_REPS) || fits[0] || (mid < 3 ? REP_RANGES[0] : REP_RANGES[REP_RANGES.length - 1]);
}

// A past workout as session items: same exercises in the same order, with the working sets that were done.
export function itemsFromWorkout(w, exMap) {
  const work = (w.sets || []).filter((s) => !s.warmup).sort((a, b) => toMs(a.at) - toMs(b.at));
  const ids = [...new Set([...(w.exercises || []).map((e) => e.exerciseId), ...work.map((s) => s.exerciseId)])];
  const groupOf = (id) => (w.exercises || []).find((e) => e.exerciseId === id)?.supersetGroup;
  return tidy(ids.flatMap((id) => {
    const ex = exMap.get(id);
    const own = work.filter((s) => s.exerciseId === id);
    if (!ex || !own.length) return [];
    const item = { exerciseId: id, sets: isCardio(ex) ? 1 : own.length };
    if (hasReps(ex)) [item.repMin, item.repMax] = repRangeFor(own.filter((s) => !s.toFailure).map((s) => s.reps));
    if (groupOf(id)) item.supersetGroup = groupOf(id);
    return [item];
  }));
}

// Changing one end of the rep range moves the other end along when needed.
export function withReps(item, field, value) {
  const v = Math.max(1, Math.min(100, Math.round(value)));
  const next = { ...item, [field]: v };
  if (!next.repMin || (field === 'repMax' && next.repMin > v)) next.repMin = v;
  if (!next.repMax || (field === 'repMin' && next.repMax < v)) next.repMax = v;
  return next;
}

// A replacement keeps the sets and reps of the plan where they make sense.
export function swapItem(item, ex, settings) {
  const next = itemFor(ex, settings);
  if (!isCardio(ex)) next.sets = item.sets;
  if (hasReps(ex) && item.repMin) Object.assign(next, { repMin: item.repMin, repMax: item.repMax });
  return next;
}

// What a workout remembers as planned: the session as saved in the cycle, without one-off adjustments.
export const plannedItems = (session) => (session?.items || []).map((i) => ({ exerciseId: i.exerciseId, sets: i.sets }));

// Workout entries for a session. Exercises that don't exist (any more) are left out.
export const entriesFor = (session, exMap) => tidy((session.items || []).filter((i) => exMap.has(i.exerciseId)).map((i) => {
  const e = { exerciseId: i.exerciseId, note: '', plannedSets: i.sets };
  if (i.repMin) Object.assign(e, { repMin: i.repMin, repMax: i.repMax });
  if (i.supersetGroup) e.supersetGroup = i.supersetGroup;
  return e;
}));

// "8–12", or '' without a rep range.
export const repsText = (i) => (!i?.repMin ? '' : i.repMin === i.repMax ? `${i.repMin}` : `${i.repMin}–${i.repMax}`);

export function itemText(i, ex) {
  if (isCardio(ex)) return 'cardio';
  return repsText(i) && hasReps(ex) ? `${i.sets} × ${repsText(i)}` : `${i.sets} set${i.sets === 1 ? '' : 's'}`;
}

/* ---------- Similar exercises (for swaps) ---------- */

// 1 = same muscles in the same proportions, 0 = nothing in common.
export function similarity(a = {}, b = {}) {
  const dot = REGION_IDS.reduce((t, r) => t + (a[r] || 0) * (b[r] || 0), 0);
  const len = (v) => Math.sqrt(REGION_IDS.reduce((t, r) => t + (v[r] || 0) ** 2, 0));
  return dot ? dot / (len(a) * len(b)) : 0;
}

// Most similar first; among equally similar ones, those already done come first.
export function sortBySimilarity(list, ex, doneIds) {
  const score = (e) => Math.round(similarity(muscleWeightsOf(ex), muscleWeightsOf(e)) * 10);
  return list.map((e) => ({ e, s: score(e), d: doneIds.has(e.id) ? 0 : 1 }))
    .sort((x, y) => y.s - x.s || x.d - y.d || x.e.name.localeCompare(y.e.name)).map((x) => x.e);
}
