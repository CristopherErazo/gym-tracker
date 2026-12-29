import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { trendOf, trendsByExercise, weeksUntil, setsInWeek, setsInCycle, bodyTrend, ticksFor } from '../js/logic/insights.js';
import { readinessText, painText, painSummary, lastPain, postureStatus, postureText } from '../js/logic/wellbeing.js';
import { cycleWorkouts } from '../js/logic/plans.js';
import { combineExercises } from '../js/logic/exercises.js';

const library = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url))).exercises;
const exMap = combineExercises(library, [
  { id: 'mine', source: 'user', name: 'Sled push', type: 'machine', baseKg: 20, muscleWeights: { quads: 1 }, primaryMuscles: ['quads'] },
  { id: 'helped', source: 'user', name: 'Assisted dip', type: 'machine', assisted: true, muscleWeights: { chest: 1 }, primaryMuscles: ['chest'] },
]);
const get = (id) => exMap.get(id.startsWith('lib-') || ['mine', 'helped'].includes(id) ? id : `lib-${id}`);
let n = 0;
const workout = (date, id, sets, more = {}) => {
  const at = `${date}T10:00:00.000+01:00`;
  return { id: `w${n++}`, start: at, end: at, exercises: [], sets: sets.map((s) => ({ id: `s${n++}`, exerciseId: get(id).id, at, ...s })), ...more };
};
const ys = (t) => t.points.map((p) => p.y);

test('progress of an exercise: best estimated max per workout, oldest first', () => {
  const ws = [
    workout('2026-03-08', 'leg-press', [{ kg: 60, reps: 10 }, { kg: 60, reps: 8 }]),
    workout('2026-03-01', 'leg-press', [{ kg: 100, reps: 5, warmup: true }, { kg: 50, reps: 12 }]),
    workout('2026-03-02', 'leg-press', [{ kg: 90, reps: 10 }], { deleted: true }),
    workout('2026-03-09', 'leg-press', [{ kg: 90, reps: 10 }], { end: null }),
    workout('2026-03-10', 'leg-press', [{ kg: 70, reps: 1 }]),
  ];
  const t = trendOf(get('leg-press'), ws);
  assert.deepEqual(ys(t), [70, 80, 70]); // one rep is the weight itself
  assert.deepEqual([t.label, t.unit, t.best, t.lowerIsBetter], ['Estimated max', 'kg', 80, false]);
  assert.equal(trendOf({ ...get('leg-press'), unit: 'lb' }, ws).points[0].y, 154.3);
  assert.equal(trendOf(get('leg-extension'), ws).best, null);
  assert.deepEqual(trendsByExercise([...ws, workout('2026-03-20', 'plank', [{ sec: 40 }])], exMap).map((r) => r.ex.id), ['lib-plank', 'lib-leg-press']);
});

test('progress: bar weight, assistance, bodyweight, timed and cardio exercises', () => {
  const y = (id, sets) => { const t = trendOf(get(id), [workout('2026-03-01', id, sets)]); return [t.label, t.unit, t.best]; };
  assert.deepEqual(y('mine', [{ kg: 40, reps: 15 }]), ['Estimated max', 'kg', 90]); // (40 + 20) × 1.5
  assert.deepEqual(y('helped', [{ kg: -30, reps: 8 }, { kg: -20, reps: 6 }]), ['Least assistance', 'kg', 20]);
  assert.deepEqual(y('helped', [{ kg: 30, reps: 8 }]), ['Least assistance', 'kg', null]);
  assert.deepEqual(y('pull-up', [{ kg: 0, reps: 8 }, { kg: 0, reps: 6 }]), ['Most reps', 'reps', 8]);
  assert.deepEqual(y('pull-up', [{ kg: 0, reps: 8 }, { kg: 5, reps: 6 }]), ['Most added weight', 'kg', 5]);
  assert.deepEqual(y('plank', [{ sec: 40, kg: 0 }, { sec: 55, kg: 0 }]), ['Longest hold', 's', 55]);
  assert.deepEqual(y('treadmill', [{ sec: 600 }, { sec: 300 }]), ['Time', 'min', 15]);
});

test('weeks: Monday to Sunday, nothing before the first workout, also over the change to summer time', () => {
  const ws = [workout('2026-03-18', 'leg-press', [{ kg: 1, reps: 1 }, { kg: 1, reps: 1 }]), workout('2026-03-30', 'treadmill', [{ sec: 60 }]), workout('2026-04-01', 'leg-press', [{ kg: 1, reps: 1 }])];
  const weeks = weeksUntil(new Date(2026, 3, 2, 12), ws);
  assert.equal(weeks.length, 3);
  assert.deepEqual(weeks.map((w) => [new Date(w.from).getDay(), new Date(w.from).getHours(), w.current]), [[1, 0, false], [1, 0, false], [1, 0, true]]);
  assert.deepEqual(weeks.map((w) => setsInWeek(w, ws, exMap)), [2, 0, 1]); // cardio is not a set
  assert.deepEqual(weeks.map((w) => setsInWeek(w, ws, exMap, 'adductors')), [1, 0, 0.5]);
  assert.equal(weeksUntil(new Date(2026, 3, 2), []).length, 1);
});

test('cycles: own sessions, plus workouts without the plan until the next cycle starts', () => {
  const plan = { id: 'p', sessions: [], cycles: [{ n: 1, start: '2026-03-01T00:00:00+01:00' }, { n: 2, start: '2026-03-10T00:00:00+01:00' }] };
  const one = [{ kg: 1, reps: 1 }];
  const ws = [
    workout('2026-02-20', 'leg-press', one), workout('2026-03-02', 'leg-press', one, { planId: 'p', cycle: 1 }), workout('2026-03-03', 'leg-press', one),
    workout('2026-03-11', 'leg-press', [...one, ...one], { planId: 'p', cycle: 2 }), workout('2026-03-12', 'leg-press', one),
  ];
  assert.deepEqual(plan.cycles.map((c) => setsInCycle(plan, c, ws, exMap)), [2, 3]);
  assert.equal(cycleWorkouts(plan, ws).length, 2);
});

test('body trend: average of the 7 days up to each value; missing values are skipped', () => {
  const b = (d, kg) => ({ id: d, date: `2026-03-${d}T08:00:00+01:00`, ...(kg ? { kg } : {}) });
  assert.deepEqual(bodyTrend([b('20', 70), b('01', 72), b('04', 71), b('05')], (x) => x.kg).map((r) => [r.y, r.avg]), [[72, 72], [71, 71.5], [70, 70]]);
});

test('axis ticks are round and enclose the values', () => {
  for (const [lo, hi] of [[71.2, 72.9], [0, 0], [50, 50], [3, 187], [0.1, 0.3], [-5, 12], [1000, 5200]]) {
    const t = ticksFor(lo, hi);
    assert.ok(t[0] <= lo && t.at(-1) >= hi && t.length >= 2 && t.length <= 6, `${lo}–${hi}: ${t}`);
  }
  assert.deepEqual(ticksFor(71.2, 72.9), [71, 72, 73]);
});

test('readiness and pain as text', () => {
  assert.equal(readinessText({ sleep: 3, soreness: 1 }), '😴 Sleep: good · 🦵 Sore: none');
  assert.equal(readinessText(undefined), '');
  assert.equal(painText({ spot: 'knee', side: 'left' }), 'Left knee');
  assert.equal(painText({ spot: 'lower_back' }), 'Lower back');
  assert.equal(painText({ spot: 'wrist', side: 'both' }), 'Wrist / hand, both sides');
});

test('pain: counted per spot and side, one per workout; reminder only from the last time', () => {
  const p = (date, more) => ({ id: `p${n++}`, at: `${date}T10:00:00+01:00`, spot: 'knee', side: 'left', level: 1, exerciseId: 'lib-leg-press', ...more });
  const sets = [{ kg: 1, reps: 1 }];
  const a = workout('2026-03-01', 'leg-press', sets, { pains: [p('2026-03-01', { level: 3 }), p('2026-03-01')] });
  const b = workout('2026-03-08', 'leg-press', sets, { pains: [p('2026-03-08'), p('2026-03-08', { spot: 'from-a-newer-version' })] });
  const now = new Date('2026-03-20T10:00:00+01:00');
  const [row, ...rest] = painSummary([a, b, { ...a, id: 'x', deleted: true }], { now });
  assert.deepEqual([rest.length, row.count, row.worst, row.exerciseIds], [0, 2, 3, ['lib-leg-press']]);
  assert.equal(painSummary([a], { now: new Date('2026-09-01T10:00:00+02:00') }).length, 0);
  assert.equal(lastPain([a, b], 'lib-leg-press', 'other').length, 2);
  assert.equal(lastPain([a, b], 'lib-leg-press', b.id).length, 2);
  assert.equal(lastPain([a, workout('2026-03-09', 'leg-press', sets)], 'lib-leg-press', null).length, 0, 'the last time was fine');
});

test('posture check: due after a month', () => {
  const b = (id, date, measurements) => ({ id, date, measurements });
  const now = new Date('2026-04-20T10:00:00+02:00');
  assert.deepEqual(postureStatus([b('w', '2026-04-19T08:00:00+02:00', { waistCm: 80 })], now), { last: null, previous: null, due: true });
  const old = b('a', '2026-03-01T08:00:00+01:00', { headWallCm: 4 });
  const recent = b('b', '2026-04-01T08:00:00+02:00', { headWallCm: 0, armsWall: 'almost' });
  assert.equal(postureStatus([old], now).due, true);
  assert.deepEqual(postureStatus([old, recent], now), { last: recent, previous: old, due: false });
  assert.equal(postureText(recent), 'head touches the wall · arms on the wall: almost');
});
