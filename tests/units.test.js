import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDisplay, fromDisplay, fmtWeight, stepFor, unitOf } from '../js/logic/units.js';
import { formatSetsShort } from '../js/logic/stats.js';
import { combineExercises } from '../js/logic/exercises.js';

test('lb round trip stays exact for typical plate values', () => {
  for (const lb of [2.5, 5, 45, 47.5, 135, 225, 315]) assert.equal(toDisplay(fromDisplay(lb, 'lb'), 'lb'), lb);
  assert.equal(fromDisplay(45, 'lb'), 20.4117);
  assert.equal(fromDisplay(20, 'kg'), 20);
});

test('assisted (negative) weights convert too', () => {
  assert.equal(toDisplay(fromDisplay(-50, 'lb'), 'lb'), -50);
});

test('formatting and steps', () => {
  assert.equal(fmtWeight(20, 'kg'), '20 kg');
  assert.equal(fmtWeight(20.4117, 'lb'), '45 lb');
  assert.equal(unitOf({}), 'kg');
  assert.equal(stepFor({ type: 'machine', unit: 'lb' }), 5);
  assert.equal(stepFor({ type: 'dumbbell' }), 1);
  assert.equal(stepFor({ type: 'barbell' }), 2.5);
  assert.equal(formatSetsShort([{ kg: 20.4117, reps: 10 }, { kg: 20.4117, reps: 9 }], { unit: 'lb' }), '45 × 10, 9');
});

test('library overlay can set the unit', () => {
  const m = combineExercises([{ id: 'lib-x', name: 'X' }], [{ id: 'lib-x', source: 'library', unit: 'lb' }]);
  assert.equal(m.get('lib-x').unit, 'lb');
});
