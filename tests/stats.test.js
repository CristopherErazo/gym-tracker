import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weeklyMuscleSets, lastTrained, muscleStatus, previousSets, prefill, formatSetsShort, workoutSummary, targetFor } from '../js/logic/stats.js';
import { isoLocal } from '../js/logic/time.js';

const ex = new Map([
  ['bench', { id: 'bench', primaryMuscles: ['chest'], secondaryMuscles: ['triceps', 'shoulders'] }],
  ['row', { id: 'row', primaryMuscles: ['upper_back', 'lats'], secondaryMuscles: ['biceps'] }],
]);
const at = (y, m, d, h = 18) => isoLocal(new Date(y, m - 1, d, h));
const set = (id, exerciseId, when, extra = {}) => ({ id, exerciseId, kg: 40, reps: 10, warmup: false, at: when, ...extra });

// Wednesday 2026-12-16; week starts Monday 2026-12-14.
const now = new Date(2026, 11, 16, 20);

test('weekly totals count main muscles only, skip warm-ups, other weeks and deleted workouts', () => {
  const workouts = [
    { id: 'w1', sets: [
      set('a', 'bench', at(2026, 12, 14)), set('b', 'bench', at(2026, 12, 14)),
      set('c', 'bench', at(2026, 12, 14), { warmup: true }),
      set('d', 'row', at(2026, 12, 15)),
    ] },
    { id: 'w0', sets: [set('e', 'bench', at(2026, 12, 13))] }, // Sunday, last week
    { id: 'wx', deleted: true, sets: [set('f', 'bench', at(2026, 12, 15))] },
  ];
  const t = weeklyMuscleSets(workouts, ex, { now });
  assert.equal(t.chest, 2);
  assert.equal(t.upper_back, 1);
  assert.equal(t.lats, 1);
  assert.equal(t.triceps, 0);
  assert.equal(t.biceps, 0);
});

test('secondary weight is supported if ever enabled', () => {
  const t = weeklyMuscleSets([{ id: 'w', sets: [set('a', 'bench', at(2026, 12, 15))] }], ex, { now, secondaryWeight: 0.5 });
  assert.equal(t.triceps, 0.5);
});

test('lastTrained and status', () => {
  const workouts = [{ id: 'w', sets: [set('a', 'bench', at(2026, 12, 15, 19)), set('b', 'row', at(2026, 12, 10))] }];
  const last = lastTrained(workouts, ex, { now });
  assert.equal(last.chest, new Date(2026, 11, 15, 19).getTime());
  assert.equal(last.core, null);
  assert.equal(muscleStatus({ sets: 1, target: 8, lastMs: last.chest, now }), 'recent');
  assert.equal(muscleStatus({ sets: 0, target: 8, lastMs: last.lats, now }), 'behind');
  assert.equal(muscleStatus({ sets: 8, target: 8, lastMs: last.chest, now }), 'met');
});

test('targetFor uses overrides then default', () => {
  const s = { weeklyTargetDefault: 8, weeklyTargets: { chest: 12 } };
  assert.equal(targetFor(s, 'chest'), 12);
  assert.equal(targetFor(s, 'lats'), 8);
});

test('previousSets picks the latest other workout, sorted by time', () => {
  const workouts = [
    { id: 'old', sets: [set('a', 'bench', at(2026, 12, 1), { kg: 30 })] },
    { id: 'new', sets: [set('c', 'bench', at(2026, 12, 8, 19), { kg: 40, reps: 9 }), set('b', 'bench', at(2026, 12, 8, 18), { kg: 40 })] },
    { id: 'cur', sets: [set('d', 'bench', at(2026, 12, 16))] },
  ];
  const p = previousSets(workouts, 'bench', { excludeWorkoutId: 'cur' });
  assert.deepEqual(p.map((s) => s.id), ['b', 'c']);
  assert.equal(formatSetsShort(p), '40 × 10, 9');
});

test('formatSetsShort groups by weight and skips warm-ups', () => {
  const s = [
    { kg: 20, reps: 12, warmup: true }, { kg: 45, reps: 10 }, { kg: 45, reps: 10 }, { kg: 50, reps: 8 },
  ];
  assert.equal(formatSetsShort(s), '45 × 10, 10 · 50 × 8');
  assert.equal(formatSetsShort([{ kg: 0, sec: 45 }], { timed: true }), '0 × 45s');
});

test('prefill follows last time set by set, then repeats the last set', () => {
  const previous = [{ kg: 45, reps: 10 }, { kg: 45, reps: 9 }];
  assert.deepEqual(prefill({ previous }).reps, 10);
  assert.deepEqual(prefill({ previous, current: [{ kg: 47.5, reps: 10 }] }).reps, 9);
  const third = prefill({ previous, current: [{ kg: 47.5, reps: 10 }, { kg: 47.5, reps: 8 }] });
  assert.equal(third.kg, 47.5);
  assert.equal(third.reps, 8);
  assert.deepEqual(prefill({}), { kg: 0, reps: 10, sec: 30 });
});

test('workoutSummary', () => {
  const w = { id: 'w', start: at(2026, 12, 16, 18), end: at(2026, 12, 16, 19), sets: [
    set('a', 'bench', at(2026, 12, 16, 18)), set('b', 'row', at(2026, 12, 16, 18), { warmup: true }),
  ] };
  const s = workoutSummary(w, ex);
  assert.equal(s.workingSets, 1);
  assert.equal(s.warmupSets, 1);
  assert.deepEqual(s.muscles, ['chest']);
  assert.equal(s.durationMs, 3600000);
  assert.equal(s.volumeKg, 400);
});
