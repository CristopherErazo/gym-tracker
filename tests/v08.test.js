import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cycleStatus, withNewCycle, withSkipped, cycleWorkouts, cycleCoverage, currentCycle, itemFor, itemsFromWorkout, repRangeFor,
  withReps, swapItem, entriesFor, itemText, similarity, sortBySimilarity,
} from '../js/logic/plans.js';
import { timingStats, estimateMs, remainingMs, estimateText, average } from '../js/logic/timing.js';
import { previewImport } from '../js/logic/merge.js';
import { buildExport, parseImport } from '../js/logic/backup.js';

const MIN = 60000;
const T0 = Date.parse('2026-12-01T10:00:00.000+01:00');
const at = (min) => new Date(T0 + min * MIN).toISOString();
const ex = new Map([
  { id: 'row', name: 'Row', muscleWeights: { mid_back: 1, lats: 1, biceps: 0.5 } },
  { id: 'pull', name: 'Pulldown', muscleWeights: { lats: 1, mid_back: 0.5, biceps: 0.5 } },
  { id: 'press', name: 'Press', muscleWeights: { chest: 1, triceps: 0.5 } },
  { id: 'plank', name: 'Plank', measure: 'time', muscleWeights: { abs: 1 } },
  { id: 'run', name: 'Treadmill', measure: 'cardio' },
].map((e) => [e.id, e]));
const item = (exerciseId, sets = 3) => ({ exerciseId, sets, repMin: 8, repMax: 12 });
const plan0 = { id: 'p', name: 'P', sessions: [{ id: 'a', name: 'A', items: [item('row')] }, { id: 'b', name: 'B', items: [item('press')] }] };
const plan = withNewCycle(plan0, at(0));
const workout = (sessionId, start, sets, x = {}) => ({
  id: `${sessionId}${start}`, start: at(start), end: at(start + 60), exercises: [], sets: sets.map(([exerciseId, n], i) => Array.from({ length: n }, (_, k) => ({ exerciseId, reps: 10, at: at(start + 5 + i * 20 + k * 2) }))).flat(),
  ...(sessionId ? { planId: 'p', sessionId, cycle: 1 } : {}), ...x,
});

test('cycle status: next, done in any order, active, skipped, complete', () => {
  let st = cycleStatus(plan, []);
  assert.deepEqual([st.n, st.done, st.total, st.next.id, st.complete], [1, 0, 2, 'a', false]);
  st = cycleStatus(plan, [workout('b', 10, [['press', 3]])]);
  assert.deepEqual([st.done, st.next.id], [1, 'a']);
  st = cycleStatus(plan, [workout('b', 10, [['press', 3]]), workout('a', 90, [], { end: null })]);
  assert.deepEqual([st.rows[0].state, st.next, st.complete], ['active', null, false]);
  assert.equal(cycleStatus(plan, [workout('a', 10, [['row', 3]]), workout('b', 90, [['press', 3]])]).complete, true);
  const skipped = withSkipped(plan, 'a', true);
  st = cycleStatus(skipped, [workout('b', 10, [['press', 3]])]);
  assert.deepEqual([st.skipped, st.complete], [1, true]);
  assert.equal(cycleStatus(withSkipped(skipped, 'a', false), []).next.id, 'a');
  assert.equal(cycleStatus({ id: 'e', sessions: [] }, []).complete, false);
});

test('deleted workouts, empty workouts and other cycles do not count as done', () => {
  const none = [workout('a', 10, [['row', 3]], { deleted: true }), workout('b', 10, []), workout('a', 10, [['row', 3]], { cycle: 9 })];
  assert.equal(cycleStatus(plan, none).done, 0);
});

test('a new cycle keeps the old ones and starts empty', () => {
  const next = withNewCycle(withSkipped(plan, 'b', true), at(500));
  assert.deepEqual(next.cycles.map((c) => [c.n, c.skipped]), [[1, ['b']], [2, []]]);
  assert.equal(currentCycle(next).start, at(500));
  assert.equal(cycleStatus(next, [workout('a', 10, [['row', 3]])]).done, 0);
  assert.equal(plan.cycles.length, 1); // the original is not changed
});

test('this cycle: own sessions, unplanned workouts since the start, and workouts linked afterwards', () => {
  const p = withNewCycle(plan0, at(100));
  const before = workout(null, 10, [['row', 1]]);
  const linked = workout('a', 20, [['row', 1]]);
  const free = workout(null, 200, [['row', 1]]);
  const old = workout('a', 210, [['row', 1]], { cycle: 0 });
  assert.deepEqual(cycleWorkouts(p, [before, linked, free, old]), [linked, free]);
});

test('missing sets: planned minus done, never negative, with the exercises still to come', () => {
  const c = cycleCoverage(plan, [workout('a', 10, [['row', 2], ['pull', 2]])], ex);
  assert.equal(c.planned.mid_back.sets, 3);
  assert.equal(c.done.mid_back.sets, 3);
  assert.equal(c.missing.mid_back.sets, 0);
  assert.equal(c.missing.lats.sets, 0); // did 4 of 3
  assert.equal(c.missing.chest.sets, 3);
  assert.deepEqual(c.missing.chest.by, [{ exerciseId: 'press', sets: 3 }]);
});

test('building items', () => {
  assert.deepEqual(itemFor(ex.get('row'), { defaultTargetSets: 3 }), { exerciseId: 'row', sets: 3, repMin: 8, repMax: 12 });
  assert.deepEqual(itemFor(ex.get('plank'), {}), { exerciseId: 'plank', sets: 4 });
  assert.deepEqual(itemFor(ex.get('run'), {}), { exerciseId: 'run', sets: 1 });
  assert.deepEqual([repRangeFor([6, 6, 5]), repRangeFor([12, 12]), repRangeFor([15, 15]), repRangeFor([1]), repRangeFor([50]), repRangeFor([])], [[5, 8], [8, 12], [12, 15], [3, 5], [20, 30], [8, 12]]);
  const w = workout(null, 0, [['run', 1], ['row', 4], ['gone', 2]]);
  w.exercises = [{ exerciseId: 'press' }, { exerciseId: 'row' }];
  w.sets.push({ exerciseId: 'row', warmup: true, reps: 20, at: at(1) });
  assert.deepEqual(itemsFromWorkout(w, ex), [{ exerciseId: 'row', sets: 4, repMin: 8, repMax: 12 }, { exerciseId: 'run', sets: 1 }]);
  assert.deepEqual(withReps(item('row'), 'repMin', 15), { ...item('row'), repMin: 15, repMax: 15 });
  assert.deepEqual(withReps(item('row'), 'repMax', 6), { ...item('row'), repMin: 6, repMax: 6 });
  assert.deepEqual(swapItem({ ...item('row', 5), repMin: 5, repMax: 8 }, ex.get('pull'), {}), { exerciseId: 'pull', sets: 5, repMin: 5, repMax: 8 });
  assert.deepEqual(swapItem(item('row', 5), ex.get('plank'), {}), { exerciseId: 'plank', sets: 5 });
  assert.deepEqual(entriesFor({ items: [item('row'), item('gone')] }, ex), [{ exerciseId: 'row', note: '', plannedSets: 3, repMin: 8, repMax: 12 }]);
  assert.deepEqual([itemText(item('row'), ex.get('row')), itemText({ sets: 1 }, ex.get('plank')), itemText({ sets: 1 }, ex.get('run'))], ['3 × 8–12', '1 set', 'cardio']);
});

test('similar exercises come first, done ones before new ones', () => {
  assert.ok(similarity(ex.get('row').muscleWeights, ex.get('pull').muscleWeights) > 0.8);
  assert.equal(similarity(ex.get('row').muscleWeights, ex.get('press').muscleWeights), 0);
  const twin = { id: 'row2', name: 'A row', muscleWeights: ex.get('row').muscleWeights };
  const list = [ex.get('press'), twin, ex.get('pull'), { ...twin, id: 'row3', name: 'Z row' }];
  assert.deepEqual(sortBySimilarity(list, ex.get('row'), new Set(['row3'])).map((e) => e.id), ['row3', 'row2', 'pull', 'press']);
});

test('timing: averages from the log, ignoring pauses, cardio and sets added later', () => {
  const s = (exerciseId, min, x = {}) => ({ exerciseId, at: at(min), ...x });
  const w = (d) => ({
    start: at(d), end: at(d + 60), sets: [
      s('run', d + 10, { sec: 600 }), s('row', d + 15), s('row', d + 18), s('row', d + 21), s('row', d + 24),
      s('press', d + 30), s('press', d + 32), s('press', d + 34), s('press', d + 34.5, { warmup: true }), s('plank', d + 39), s('plank', d + 40), s('plank', d + 58),
    ],
  });
  const t = timingStats([w(0), w(1000), w(2000), { ...w(3000), deleted: true }, { ...w(4000), end: null }], ex, { restSec: 60 });
  assert.equal(t.measured, true);
  assert.equal(t.gap, 2.6 * MIN);
  assert.equal(t.gapOf('row'), 3 * MIN);
  assert.equal(t.gapOf('press'), 2 * MIN);
  assert.equal(t.gapOf('plank'), t.gap); // one-minute gaps and the 18-minute pause are ignored: falls back to the overall average
  assert.equal(t.move, 5.5 * MIN);
  assert.equal(t.lead, 5 * MIN); // 15 min to the first set, 10 of them on the treadmill
  assert.equal(t.tail, 2 * MIN);
  assert.equal(t.cardioMs('run'), 600000);
  assert.equal(estimateMs([item('row', 4), item('press', 3), { exerciseId: 'run', sets: 1 }, item('gone')], t, ex), (5 + 2 + 10 + 9 + 4 + 5.5) * MIN);
  assert.equal(estimateMs([], t, ex), 0);
  assert.equal(remainingMs([{ exerciseId: 'row', target: 4, done: 2 }, { exerciseId: 'press', target: 2, done: 0 }], t, ex), (6 + 5.5 + 2 + 2) * MIN);
  assert.equal(remainingMs([{ exerciseId: 'row', target: 4, done: 4 }], t, ex), 0);
});

test('timing without history uses the rest setting; texts are rounded', () => {
  const t = timingStats([], ex, { restSec: 90 });
  assert.equal(t.measured, false);
  assert.equal(t.gap, 135000);
  assert.deepEqual([average([]), average([3, 1, 2]), average([1, 2, 3, 4])], [null, 2, 2.5]);
  assert.deepEqual([0, 1, 63, 82, 101].map((m) => estimateText(m * MIN)), ['', '~5 min', '~65 min', '~80 min', '~1 h 40']);
});

test('cycles are part of backups; older backups without them still import', () => {
  const p = { ...plan, updatedAt: at(0) };
  const file = parseImport(JSON.stringify(buildExport({ plans: [p] }, { exportedAt: at(0), appVersion: 'x' })));
  assert.deepEqual(file.data.plans, [p]);
  assert.equal(previewImport({ plans: [] }, file.data).plans.added, 1);
  const old = parseImport('{"app":"gym-tracker","schemaVersion":1,"workouts":[]}');
  assert.deepEqual(old.data.plans, []);
});
