import test from 'node:test';
import assert from 'node:assert/strict';
import { stepForShare } from '../js/logic/coverage.js';
import { plannedOf, compareWithPlan } from '../js/logic/vsplan.js';
import { plannedItems } from '../js/logic/plans.js';

const ex = (id, muscleWeights, extra = {}) => [id, { id, type: 'machine', muscleWeights, ...extra }];
const exMap = new Map([ex('press', { chest: 1 }), ex('curl', { biceps: 1 }), ex('row', { lats: 1 }), ex('old', { lats: 1 }, { mergedInto: 'row' })]);
const sets = (id, n, warmup = false) => Array.from({ length: n }, (_, i) => ({ id: `${id}${i}${warmup}`, exerciseId: id, warmup, at: '2026-12-30T10:00:00+01:00' }));

test('colour steps are shares of the target', () => {
  assert.deepEqual([[0, 8], [3, 8], [4, 8], [6, 8], [8, 8], [12, 8]].map(([s, t]) => stepForShare(s, t)), [0, 1, 2, 3, 4, 4]);
  assert.equal(stepForShare(3, 0), 'more');
  assert.equal(stepForShare(0, 0), 0);
});

test('a workout is compared with the planned session', () => {
  const planned = plannedItems({ items: [{ exerciseId: 'press', sets: 4, repMin: 8 }, { exerciseId: 'old', sets: 3 }] });
  const vs = compareWithPlan({ id: 'w', planId: 'p', planned, sets: [...sets('press', 2), ...sets('press', 2, true), ...sets('row', 3), ...sets('curl', 2)] }, exMap);
  assert.equal(vs.exact, true);
  assert.deepEqual([vs.regions.chest.side, vs.regions.lats.side, vs.regions.biceps.side, vs.regions.quads.side], ['less', 'same', 'more', '']);
  assert.deepEqual(vs.exercises.map((r) => [r.exerciseId, r.planned, r.done]), [['press', 4, 2], ['curl', 0, 2]]);
});

test('older workouts fall back to their entries; others have no plan', () => {
  const w = { planId: 'p', exercises: [{ exerciseId: 'press', plannedSets: 3 }, { exerciseId: 'curl' }] };
  assert.deepEqual(plannedOf(w), { items: [{ exerciseId: 'press', sets: 3 }], exact: false });
  assert.equal(plannedOf({ exercises: w.exercises }), null);
  assert.equal(compareWithPlan({ sets: sets('press', 1) }, exMap), null);
});
