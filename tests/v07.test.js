import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGION_IDS } from '../js/logic/muscles.js';
import { SHAPES, CLIPS } from '../js/logic/bodyshapes.js';
import { regionCoverage, setsBetween, stepForSets, stepForLevel } from '../js/logic/coverage.js';
import { suggestFromName } from '../js/logic/knowledge.js';

test('every muscle is drawn, on both sides of the body', () => {
  for (const s of SHAPES) assert.ok(s.d && (s.region === null || REGION_IDS.includes(s.region)) && (!s.clip || CLIPS[s.clip]), s.region);
  for (const r of REGION_IDS) assert.ok(SHAPES.filter((s) => s.region === r).length >= 2, r);
});

test('coverage: fractional sets, contributors, no warm-ups, cardio or deleted workouts', () => {
  const ex = new Map([
    ['row', { muscleWeights: { mid_back: 1, biceps: 0.5 } }], ['curl', { primaryMuscles: ['biceps'] }],
    ['run', { measure: 'cardio', primaryMuscles: [] }],
  ]);
  const at = (d) => `2026-12-${d}T10:00:00.000+01:00`;
  const s = (exerciseId, d, x = {}) => ({ exerciseId, at: at(d), ...x });
  const workouts = [
    { sets: [s('row', 20), s('row', 20), s('curl', 20), s('curl', 20, { warmup: true }), s('run', 20), s('gone', 20)] },
    { sets: [s('row', 10)] }, { deleted: true, sets: [s('row', 20)] },
  ];
  const c = regionCoverage(setsBetween(workouts, Date.parse(at(15)), Date.parse(at(21))), ex);
  assert.equal(c.mid_back.sets, 2);
  assert.equal(c.biceps.sets, 2);
  assert.deepEqual(c.biceps.by.map((b) => b.exerciseId).sort(), ['curl', 'row']);
  assert.equal(c.chest.sets, 0);
});

test('color steps', () => {
  assert.deepEqual([0, 0.25, 3.75, 4, 6.5, 7, 9.5, 10, 30].map(stepForSets), [0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.deepEqual([undefined, 0.25, 0.5, 1].map(stepForLevel), [0, 1, 2, 4]);
});

test('common typos in names are still recognised', () => {
  assert.equal(suggestFromName('Calve press').muscleWeights.calves, 1);
  assert.equal(suggestFromName('Smith hip thrush').pattern, 'hip_thrust');
  assert.equal(suggestFromName('Front squad').pattern, 'squat');
});
