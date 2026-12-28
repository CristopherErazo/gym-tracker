import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MUSCLES } from '../js/logic/constants.js';
import { REGIONS, REGION_IDS, LEVELS, weightsFromGroups, groupsFromWeights, muscleWeightsOf, nextLevel } from '../js/logic/muscles.js';
import { PATTERNS, MECHANICS, suggestFromName, suggestFor, needsTagReview } from '../js/logic/knowledge.js';
import { effortText } from '../js/logic/effort.js';
import { totalLoadKg, totalLoadText, sideLabel } from '../js/logic/units.js';
import { combineExercises } from '../js/logic/exercises.js';
import { setsCsv } from '../js/logic/csv.js';
import { buildExport, parseImport } from '../js/logic/backup.js';

const library = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url))).exercises;
const main = (name, type) => Object.entries(suggestFromName(name, type)?.muscleWeights || {}).filter(([, v]) => v === 1).map(([k]) => k).sort();

test('every group has a region and every region a group', () => {
  assert.equal(new Set(REGION_IDS).size, REGION_IDS.length);
  for (const r of REGIONS) assert.ok(MUSCLES.includes(r.group), r.id);
  for (const g of MUSCLES) {
    assert.ok(REGIONS.some((r) => r.group === g), g);
    // Old tags read as regions and back give the same groups, so old exercises keep their totals.
    assert.deepEqual(groupsFromWeights(weightsFromGroups([g])).primaryMuscles, [g]);
  }
});

test('groups from weights: 1 = main, 0.5 = secondary, 0.25 = neither', () => {
  assert.deepEqual(groupsFromWeights({ rear_delts: 1, side_delts: 0.5, mid_back: 0.5, forearms: 0.25 }),
    { primaryMuscles: ['shoulders'], secondaryMuscles: ['upper_back'] });
  assert.deepEqual(muscleWeightsOf({ primaryMuscles: ['quads'], secondaryMuscles: ['glutes', 'quads'] }), { quads: 1, glutes: 0.5 });
  assert.deepEqual([0, 1, 0.5, 0.25].map(nextLevel), [1, 0.5, 0.25, 0]);
});

test('library: complete, valid, and main muscles agree with the old groups', () => {
  for (const e of library.filter((x) => x.measure !== 'cardio')) {
    assert.ok(e.muscleWeights, e.id);
    for (const [r, v] of Object.entries(e.muscleWeights)) assert.ok(REGION_IDS.includes(r) && LEVELS.includes(v), `${e.id}: ${r}`);
    assert.deepEqual(groupsFromWeights(e.muscleWeights).primaryMuscles, MUSCLES.filter((m) => e.primaryMuscles.includes(m)), e.id);
    assert.ok(e.pattern in PATTERNS && e.mechanic in MECHANICS, e.id);
  }
});

test('names → main muscles, including names that look alike', () => {
  const cases = {
    'Hammer curl': ['biceps', 'forearms'], 'Leg curl': ['hamstrings'], 'Preacher curl (machine)': ['biceps'], 'Wrist curl': ['forearms'],
    'Romanian deadlift': ['glutes', 'hamstrings'], 'BB RDL': ['glutes', 'hamstrings'], Deadlift: ['glutes', 'hamstrings', 'lower_back'],
    'Calf raise on leg press': ['calves'], 'Leg press': ['glutes', 'quads'], 'Hack squat': ['quads'], 'Bulgarian split squat': ['glutes', 'quads'],
    'Cable fly': ['chest'], 'Reverse cable fly': ['rear_delts'], 'Reverse pec deck': ['rear_delts'], 'Face pull': ['rear_delts'],
    'Chest-supported row': ['lats', 'mid_back'], 'Incline DB press': ['chest'], 'Upright row': ['side_delts', 'upper_traps'],
    'Hip abduction machine': ['abductors'], 'Hip adduction': ['adductors'], 'Glute kickback': ['glutes'], 'Triceps kickback': ['triceps'],
    'Leg extension': ['quads'], 'Rope triceps extension': ['triceps'], 'Back extension': ['lower_back'], 'Hyperextension': ['lower_back'],
    'Close-grip bench press': ['triceps'], 'Side plank': ['obliques'], 'Dead bug': ['abs'], 'Hanging leg raise': ['abs'],
    'Straight-arm pulldown': ['lats'], 'Triceps rope pushdown': ['triceps'], 'Machine shoulder press': ['front_delts'],
  };
  for (const [name, want] of Object.entries(cases)) assert.deepEqual(main(name), want, name);
  assert.deepEqual(main('Pullover', 'dumbbell'), ['chest', 'lats']);
  assert.deepEqual(main('Pullover', 'machine'), ['lats']);
  assert.equal(suggestFromName('Incline barbell row').muscleWeights.lower_back, undefined);
  assert.equal(suggestFromName('Single-arm lat pulldown').unilateral, true);
  assert.equal(suggestFromName('Machine 14'), null);
  assert.equal(suggestFromName(''), null);
});

test('suggestions never share an object with the rule table', () => {
  suggestFromName('Leg curl').muscleWeights.chest = 1;
  assert.equal(suggestFromName('Leg curl').muscleWeights.chest, undefined);
});

test('tag review lists only the user\'s own untagged strength exercises', () => {
  const m = combineExercises(library, [
    { id: 'a', source: 'user', name: 'Hammer curl', primaryMuscles: ['triceps'] },
    { id: 'b', source: 'user', name: 'Tagged', primaryMuscles: ['chest'], muscleWeights: { chest: 1 } },
    { id: 'c', source: 'user', name: 'Bike', measure: 'cardio', primaryMuscles: [] },
    { id: 'd', source: 'user', name: 'Old', archived: true, primaryMuscles: ['chest'] },
  ]);
  assert.deepEqual(needsTagReview(m).map((e) => e.id), ['a']);
  assert.equal(suggestFor(m.get('a')).from, 'name');
  assert.deepEqual(suggestFor({ name: 'Zzz', primaryMuscles: ['chest'] }), { muscleWeights: { chest: 1 }, from: 'groups' });
});

test('library overlay can override muscles and base weight', () => {
  const m = combineExercises(library, [{ id: 'lib-leg-press', source: 'library', baseKg: 45, muscleWeights: { quads: 1, glutes: 0.5 } }]);
  const e = m.get('lib-leg-press');
  assert.equal(e.baseKg, 45);
  assert.deepEqual([e.primaryMuscles, e.secondaryMuscles], [['quads'], ['glutes']]);
  assert.deepEqual(combineExercises(library, []).get('lib-leg-press').primaryMuscles, ['quads', 'glutes']);
});

test('base weight: total load, per side doubles the plates, never for assisted', () => {
  assert.equal(totalLoadKg(40, { baseKg: 20, perSide: true }), 100);
  assert.equal(totalLoadKg(40, { baseKg: 20 }), 60);
  assert.equal(totalLoadKg(40, {}), null);
  assert.equal(totalLoadKg(-30, { baseKg: 20, assisted: true }), null);
  assert.equal(totalLoadText(40, { baseKg: 20, perSide: true }), '2 × 40 + 20 = 100 kg');
  assert.equal(totalLoadText(20.4117, { baseKg: 20.4117, unit: 'lb' }), '45 + 45 = 90 lb');
  assert.deepEqual([{ type: 'dumbbell' }, { type: 'machine', perSide: true }, { type: 'machine' }].map(sideLabel), ['per hand', 'per side', '']);
});

test('effort text and CSV columns; old rpe is still exported', () => {
  assert.deepEqual([{ rir: 0 }, { rir: 3 }, { rir: 1, toFailure: true }, { rpe: 8 }, {}].map(effortText), ['0 left', '3+ left', 'to failure', '', '']);
  const at = '2026-12-28T10:00:00.000+01:00';
  const w = { id: 'w', start: at, sets: [{ id: 's', exerciseId: 'x', kg: 10, reps: 8, rir: 0, at }, { id: 't', exerciseId: 'x', kg: 10, reps: 8, rpe: 8, toFailure: true, at }] };
  const [head, a, b] = setsCsv([w], new Map()).trim().split('\r\n').map((l) => l.split(','));
  assert.deepEqual(head.slice(-2), ['rir', 'to_failure']);
  assert.deepEqual(a.slice(-2), ['0', '']);
  assert.deepEqual(b.slice(-2), ['', '1']);
  assert.equal(b[head.indexOf('rpe')], '8');
});

test('backup round trip keeps the new fields', () => {
  const data = {
    exercises: [{ id: 'a', updatedAt: 'x', name: 'A', baseKg: 20, muscleWeights: { chest: 1 }, pattern: 'chest_fly', mechanic: 'isolation' }],
    workouts: [{ id: 'w', updatedAt: 'x', sets: [{ id: 's', rir: 0 }, { id: 't', toFailure: true }] }],
  };
  const back = parseImport(JSON.stringify(buildExport(data, { exportedAt: 'now', appVersion: '0.6.0' })));
  assert.deepEqual(back.data.exercises, data.exercises);
  assert.deepEqual(back.data.workouts, data.workouts);
});
