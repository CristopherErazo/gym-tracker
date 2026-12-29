import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setsCsv, bodyCsv, csvCell } from '../js/logic/csv.js';
import { combineExercises, searchExercises } from '../js/logic/exercises.js';
import { isoLocal, weekStart, daysBetween, formatClock } from '../js/logic/time.js';
import { MUSCLES, EXERCISE_TYPES } from '../js/logic/constants.js';

test('csvCell escapes', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell(['chest', 'triceps']), 'chest|triceps');
  assert.equal(csvCell(null), '');
});

test('sets CSV has one row per set, oldest first, without deleted workouts', () => {
  const ex = new Map([['e', { name: 'Leg press', type: 'machine', primaryMuscles: ['quads'], secondaryMuscles: [] }]]);
  const workouts = [
    { id: 'w2', start: '2026-12-02T10:00:00.000+01:00', sets: [{ id: 's3', exerciseId: 'e', kg: 100, reps: 10, at: '2026-12-02T10:05:00.000+01:00' }] },
    { id: 'w1', start: '2026-12-01T10:00:00.000+01:00', sets: [
      { id: 's2', exerciseId: 'e', kg: 90, reps: 8, at: '2026-12-01T10:06:00.000+01:00', note: 'hard, really' },
      { id: 's1', exerciseId: 'e', kg: 50, reps: 12, warmup: true, at: '2026-12-01T10:01:00.000+01:00' },
    ] },
    { id: 'wd', deleted: true, start: '2026-12-03T10:00:00.000+01:00', sets: [{ id: 'sx', exerciseId: 'e' }] },
  ];
  const lines = setsCsv(workouts, ex).trim().split('\r\n');
  assert.equal(lines.length, 4);
  assert.ok(lines[1].includes(',s1,'));
  assert.ok(lines[2].includes('"hard, really"'));
  assert.ok(lines[3].includes(',s3,'));
});

test('body CSV', () => {
  const csv = bodyCsv([{ id: 'b', date: '2026-12-01T08:00:00.000+01:00', kg: 75.4, measurements: { waistCm: 82 } }]);
  assert.equal(csv.trim().split('\r\n')[1], 'b,2026-12-01T08:00:00.000+01:00,75.4,82,,,');
});

test('library overlay changes only notes and archived; user exercises can be searched', () => {
  const lib = [{ id: 'lib-x', name: 'Leg press', type: 'machine', primaryMuscles: ['quads'], notes: '', archived: false }];
  const user = [
    { id: 'lib-x', source: 'library', notes: 'seat 4', archived: true, name: 'IGNORED' },
    { id: 'u1', source: 'user', name: 'Hack squat', type: 'machine', primaryMuscles: ['quads'] },
    { id: 'u2', source: 'user', name: 'Gone', type: 'machine', primaryMuscles: ['quads'], deleted: true },
  ];
  const m = combineExercises(lib, user);
  assert.equal(m.get('lib-x').name, 'Leg press');
  assert.equal(m.get('lib-x').notes, 'seat 4');
  assert.equal(m.has('u2'), false);
  assert.deepEqual(searchExercises(m, { muscle: 'quads' }).map((e) => e.id), ['u1']);
  assert.equal(searchExercises(m, { query: 'hack', equipment: ['dumbbell'] }).length, 0);
});

test('isoLocal round trips and includes an offset', () => {
  const d = new Date(2026, 6, 1, 12, 34, 56, 789);
  const s = isoLocal(d);
  assert.match(s, /[+-]\d\d:\d\d$/);
  assert.equal(new Date(s).getTime(), d.getTime());
});

test('weekStart is local Monday midnight; daysBetween counts calendar days', () => {
  const ws = weekStart(new Date(2026, 11, 20, 23), 1); // Sunday
  assert.equal(ws.getDay(), 1);
  assert.equal(ws.getDate(), 14);
  assert.equal(weekStart(new Date(2026, 11, 14, 0, 0, 1), 1).getDate(), 14);
  assert.equal(daysBetween(new Date(2026, 11, 1, 23), new Date(2026, 11, 2, 1)), 1);
  assert.equal(formatClock(90), '1:30');
});

test('exercise library is valid and IDs are unique', () => {
  const lib = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url))).exercises;
  assert.ok(lib.length >= 30);
  const ids = new Set();
  for (const e of lib) {
    assert.match(e.id, /^lib-[a-z0-9-]+$/);
    assert.ok(!ids.has(e.id), `duplicate ${e.id}`);
    ids.add(e.id);
    assert.ok(EXERCISE_TYPES.includes(e.type), e.id);
    assert.ok(e.primaryMuscles.length > 0 || e.measure === 'cardio', e.id); // cardio doesn't count toward muscle sets
    for (const m of [...e.primaryMuscles, ...e.secondaryMuscles]) assert.ok(MUSCLES.includes(m), `${e.id}: ${m}`);
  }
  for (const m of MUSCLES) assert.ok(lib.some((e) => e.primaryMuscles.includes(m)), `no exercise for ${m}`);
});
