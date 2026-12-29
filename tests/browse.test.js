import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browseExercises, exerciseUse, mainMuscle } from '../js/logic/browse.js';

const ex = new Map([
  { id: 'row', name: 'Row', type: 'cable', source: 'library', muscleWeights: { mid_back: 1, lats: 1, biceps: 0.5 } },
  { id: 'curl', name: 'Curl', type: 'dumbbell', source: 'user', muscleWeights: { biceps: 1, forearms: 0.5 } },
  { id: 'bench', name: 'Bench press', type: 'barbell', source: 'library', muscleWeights: { chest: 1, triceps: 0.5 } },
  { id: 'old', name: 'Old curl', type: 'cable', source: 'user', archived: true, muscleWeights: { biceps: 1 } },
  { id: 'bike', name: 'Bike', type: 'machine', source: 'library', measure: 'cardio' },
].map((e) => [e.id, e]));
const s = (exerciseId, day, warmup = false) => ({ exerciseId, warmup, at: `2026-12-${day}T10:00:00Z` });
const use = exerciseUse([
  { id: 'a', sets: [s('row', 10), s('row', 10), s('bench', 10, true)] },
  { id: 'b', sets: [s('row', 12)] }, { id: 'c', sets: [s('curl', 15)] },
  { id: 'd', deleted: true, sets: [s('bench', 20)] }]);
const ids = (o) => browseExercises(ex, use, o).map((e) => e.id);

test('use counts workouts with a working set, without deleted ones', () => {
  assert.deepEqual([...use].map(([id, u]) => [id, u.count, new Date(u.last).getUTCDate()]), [['row', 2, 12], ['curl', 1, 15]]);
});

test('filters combine; archived only on request', () => {
  assert.deepEqual(ids(), ['bench', 'bike', 'curl', 'row']);
  assert.deepEqual(ids({ muscle: 'biceps' }), ['curl', 'row']); // main before helping
  assert.deepEqual(ids({ muscle: 'biceps', archived: true }), ['curl', 'old', 'row']);
  assert.deepEqual(ids({ muscle: 'biceps', type: 'cable' }), ['row']);
  assert.deepEqual(ids({ muscle: 'cardio' }), ['bike']);
  assert.deepEqual([ids({ show: 'done' }), ids({ show: 'never' }), ids({ show: 'own' })], [['curl', 'row'], ['bench', 'bike'], ['curl']]);
  assert.deepEqual(ids({ show: 'done', query: 'ro' }), ['row']);
});

test('order: recent, most done, main muscle', () => {
  assert.deepEqual(ids({ order: 'recent' }), ['curl', 'row', 'bench', 'bike']);
  assert.deepEqual(ids({ order: 'most' }), ['row', 'curl', 'bench', 'bike']);
  assert.deepEqual(ids({ order: 'muscle' }), ['bench', 'row', 'curl', 'bike']);
  assert.deepEqual(['row', 'bike'].map((id) => mainMuscle(ex.get(id))), ['mid_back', 'cardio']);
  assert.deepEqual(ids({ order: 'most', muscle: 'biceps' }), ['curl', 'row']);
});
