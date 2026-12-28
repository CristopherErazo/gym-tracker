import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shownWeight, storedWeight, fmtLoad } from '../js/logic/units.js';
import { cardioText, isCardio, CARDIO_FIELDS } from '../js/logic/cardio.js';
import { formatSetsShort, targetSetsFor, workoutSummary, weeklyMuscleSets } from '../js/logic/stats.js';
import { combineExercises } from '../js/logic/exercises.js';
import { setsCsv } from '../js/logic/csv.js';

const assisted = { assisted: true, type: 'machine' };

test('assisted: shown as positive assistance, stored negative', () => {
  assert.equal(storedWeight(30, assisted), -30);
  assert.equal(shownWeight(-30, assisted), 30);
  assert.equal(shownWeight(0, assisted), 0);
  assert.equal(fmtLoad(-30, assisted), '30 kg assist');
  assert.equal(storedWeight(50, { ...assisted, unit: 'lb' }), -22.6796);
  assert.equal(formatSetsShort([{ kg: -30, reps: 8 }, { kg: -30, reps: 7 }], { assisted: true }), 'assist 30 × 8, 7');
  assert.equal(fmtLoad(20, { type: 'machine' }), '20 kg');
});

test('target sets: exercise, then settings, then 4; cardio is 1', () => {
  assert.equal(targetSetsFor({ targetSets: 3 }, { defaultTargetSets: 5 }), 3);
  assert.equal(targetSetsFor({}, { defaultTargetSets: 5 }), 5);
  assert.equal(targetSetsFor({}, {}), 4);
  assert.equal(targetSetsFor({ measure: 'cardio', targetSets: 3 }, {}), 1);
  const m = combineExercises([{ id: 'lib-x', name: 'X' }], [{ id: 'lib-x', source: 'library', targetSets: 3 }]);
  assert.equal(m.get('lib-x').targetSets, 3);
});

test('cardio: text, summary and weekly totals ignore it as sets', () => {
  const ex = new Map([['tm', { id: 'tm', measure: 'cardio', primaryMuscles: [] }], ['lp', { id: 'lp', primaryMuscles: ['quads'] }]]);
  const s = { id: 's', exerciseId: 'tm', sec: 900, distanceKm: 2.1, speedKmh: 8.4, at: '2026-12-22T07:30:00.000+01:00' };
  assert.equal(cardioText(s), '15 min · 2.1 km · 8.4 km/h');
  assert.equal(cardioText({ hrAvg: 140 }), '♥ 140 bpm');
  assert.ok(isCardio(ex.get('tm')));
  const w = { id: 'w', start: '2026-12-22T07:25:00.000+01:00', end: '2026-12-22T08:30:00.000+01:00', sets: [s, { id: 'l', exerciseId: 'lp', kg: 50, reps: 10, at: '2026-12-22T07:50:00.000+01:00' }] };
  const sum = workoutSummary(w, ex);
  assert.equal(sum.workingSets, 1);
  assert.equal(sum.cardioSec, 900);
  assert.equal(weeklyMuscleSets([w], ex, { now: new Date('2026-12-22T12:00:00+01:00') }).quads, 1);
  assert.equal(formatSetsShort([s], { cardio: true }), '15 min · 2.1 km · 8.4 km/h');
  const csv = setsCsv([w], ex).split('\r\n')[1];
  assert.ok(csv.endsWith(',2.1,8.4,,,,,'), csv);
  assert.equal(CARDIO_FIELDS[0].fromInput(15), 900);
});
