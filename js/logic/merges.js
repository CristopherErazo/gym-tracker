// Two exercises that are really the same one: exercise.mergedInto = id of the exercise that goes on.
// The log keeps the old id (facts don't change); every calculation reads the workouts through resolveWorkouts().
// Plan items are rewritten to the new exercise and remember what they were, so that a merge can be undone:
//   item.mergedFrom = [{ …the item it was, added?: true }]   added = its sets were put on top of an item already there
import { isAssisted, isPerHand } from './units.js';
import { tidy } from './supersets.js';

// The exercise that counts for this id (itself when it wasn't merged).
export function targetIdOf(id, exMap) {
  const seen = new Set();
  let now = id;
  while (!seen.has(now)) {
    seen.add(now);
    const next = exMap.get(now)?.mergedInto;
    if (!next || !exMap.has(next)) return now;
    now = next;
  }
  return id; // a loop (two phones merged in opposite directions): leave it alone
}

// The workouts as the calculations should see them. Copies, only where something changes: never save these.
export function resolveWorkouts(workouts, exMap) {
  const to = new Map();
  for (const e of exMap.values()) if (e.mergedInto) { const t = targetIdOf(e.id, exMap); if (t !== e.id) to.set(e.id, t); }
  if (!to.size) return workouts;
  const swap = (x) => (to.has(x.exerciseId) ? { ...x, exerciseId: to.get(x.exerciseId) } : x);
  const touched = (list) => (list || []).some((x) => to.has(x.exerciseId));
  return workouts.map((w) => {
    if (!touched(w.sets) && !touched(w.exercises) && !touched(w.pains)) return w;
    const entries = [];
    for (const e of (w.exercises || []).map(swap)) {
      const same = entries.findIndex((x) => x.exerciseId === e.exerciseId);
      if (same < 0) { entries.push(e); continue; }
      const planned = (entries[same].plannedSets || 0) + (e.plannedSets || 0);
      entries[same] = { ...e, ...entries[same], ...(planned ? { plannedSets: planned } : {}) };
    }
    return { ...w, exercises: entries, sets: (w.sets || []).map(swap), ...(w.pains ? { pains: w.pains.map(swap) } : {}) };
  });
}

const kindOf = (ex) => ex.measure || 'reps';

// Why `a` can't be merged into `b`, or ''.
export function mergeProblem(a, b) {
  if (!a || !b || a.id === b.id) return 'Choose another exercise.';
  if (b.mergedInto || b.archived) return 'That exercise is archived.';
  if (kindOf(a) !== kindOf(b)) return 'They are logged in different ways (reps, seconds or cardio).';
  if (isAssisted(a) !== isAssisted(b)) return 'One of them is an assisted machine: the weights mean something else.';
  if (kindOf(a) === 'reps' && isPerHand(a) !== isPerHand(b)) return 'One is logged per hand or side and the other as a total. Make that the same first.';
  return '';
}

// Differences that don't stop a merge but make old and new weights hard to compare.
export function mergeWarnings(a, b) {
  const out = [];
  if (a.type !== b.type) out.push('They use different equipment, so the weights may not be comparable.');
  if ((a.baseKg || 0) !== (b.baseKg || 0)) out.push('The empty bar or machine weight is different; the one of the exercise you keep will count.');
  return out;
}

/* ---------- Plans ---------- */

const plain = ({ added, ...item }) => item;

function mergeItems(items, from, to) {
  const own = items?.find((i) => i.exerciseId === from);
  if (!own) return items;
  const there = items.find((i) => i.exerciseId === to);
  if (!there) return items.map((i) => (i === own ? { ...own, exerciseId: to, mergedFrom: [own] } : i));
  return tidy(items.filter((i) => i !== own).map((i) => (i === there
    ? { ...there, sets: there.sets + own.sets, mergedFrom: [...(there.mergedFrom || []), { ...own, added: true }] } : i)));
}

function unmergeItems(items, id) {
  return items && tidy(items.flatMap((i) => {
    const was = (i.mergedFrom || []).find((f) => f.exerciseId === id);
    if (!was) return [i];
    const { mergedFrom, ...now } = i;
    const others = mergedFrom.filter((f) => f !== was);
    if (!was.added && !others.length) {
      // Sets and reps changed after the merge stay as they are now.
      const { exerciseId, mergedFrom: earlier } = was;
      return [{ ...now, exerciseId, ...(earlier ? { mergedFrom: earlier } : {}) }];
    }
    if (!was.added) others[0] = plain(others[0]);
    const rest = { ...now, sets: Math.max(1, i.sets - was.sets), ...(others.length ? { mergedFrom: others } : {}) };
    return was.added ? [rest, plain(was)] : [plain(was), rest];
  }));
}

function mapItems(plan, fn) {
  const all = (bySession) => Object.fromEntries(Object.entries(bySession).map(([id, items]) => [id, fn(items)]));
  return {
    ...plan,
    sessions: (plan.sessions || []).map((s) => (s.items ? { ...s, items: fn(s.items) } : s)),
    cycles: (plan.cycles || []).map((c) => ({
      ...c,
      ...(c.items ? { items: all(c.items) } : {}),
      ...(c.fit?.items ? { fit: { ...c.fit, items: all(c.fit.items) } } : {}),
    })),
  };
}

export const mergeInPlan = (plan, from, to) => mapItems(plan, (items) => mergeItems(items, from, to));
export const unmergeInPlan = (plan, id) => mapItems(plan, (items) => unmergeItems(items, id));
