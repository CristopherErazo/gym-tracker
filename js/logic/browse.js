// The exercise list in Settings: filters and order. Pure; the choices are UI state, never stored.
import { searchExercises, CARDIO } from './exercises.js';
import { REGION_IDS, muscleWeightsOf, regionsAt, LEVELS } from './muscles.js';
import { isCardio } from './cardio.js';
import { liveWorkouts } from './stats.js';
import { toMs } from './time.js';

export const SHOW = { '': 'All', done: 'Done before', never: 'Never done', own: 'Created by me' };
export const ORDER = { name: 'Name (A–Z)', muscle: 'Main muscle', recent: 'Last done', most: 'Most done' };

// Map of exerciseId → { count (workouts with a working set), last (ms) }
export function exerciseUse(workouts) {
  const use = new Map();
  for (const w of liveWorkouts(workouts)) {
    const work = (w.sets || []).filter((s) => !s.warmup);
    for (const id of new Set(work.map((s) => s.exerciseId))) {
      const last = Math.max(...work.filter((s) => s.exerciseId === id).map((s) => toMs(s.at)));
      const u = use.get(id) || { count: 0, last: -Infinity };
      use.set(id, { count: u.count + 1, last: Math.max(u.last, last) });
    }
  }
  return use;
}

// The first of the strongest muscles, 'cardio', or '' when unknown.
export function mainMuscle(ex) {
  if (isCardio(ex)) return CARDIO;
  const weights = muscleWeightsOf(ex);
  return LEVELS.map((l) => regionsAt(weights, l)[0]).find(Boolean) || '';
}

// muscle: a region, 'cardio' or ''. With a region chosen, its main exercises come before the ones where it only helps.
export function browseExercises(exMap, use, { query = '', muscle = '', type = '', show = '', order = 'name', archived = false } = {}) {
  const share = (e) => (muscle && muscle !== CARDIO ? muscleWeightsOf(e)[muscle] || 0 : 0);
  const count = (e) => use.get(e.id)?.count || 0;
  const place = (e) => { const i = [...REGION_IDS, CARDIO].indexOf(mainMuscle(e)); return i < 0 ? 99 : i; };
  const by = {
    recent: (a, b) => (use.get(b.id)?.last ?? 0) - (use.get(a.id)?.last ?? 0),
    most: (a, b) => count(b) - count(a),
    muscle: (a, b) => place(a) - place(b),
  }[order] || (() => 0);
  return searchExercises(exMap, { query, includeArchived: archived }) // already by name; sorting keeps that order for equals
    .filter((e) => !type || e.type === type)
    .filter((e) => !muscle || (muscle === CARDIO ? isCardio(e) : !isCardio(e) && share(e) > 0))
    .filter((e) => ({ done: count(e) > 0, never: !count(e), own: e.source === 'user' }[show] ?? true))
    .sort((a, b) => share(b) - share(a) || by(a, b));
}
