import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suggestNext, progressOf } from '../js/logic/progress.js';
import { repsLeft } from '../js/logic/effort.js';
import { stepFor, storedWeight } from '../js/logic/units.js';
import { combineExercises } from '../js/logic/exercises.js';

const library = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url))).exercises;
const exMap = combineExercises(library, []);
const get = (x) => exMap.get(`lib-${x}`);
const press = get('leg-press');
const plan = (plannedSets = 3, repMin = 8, repMax = 12) => ({ plannedSets, repMin, repMax });

// One workout per day: sets as [kg, reps, extra fields].
let n = 0;
function workout(day, ex, sets, entry = plan(sets.length)) {
  const at = (m) => `2026-03-${String(day).padStart(2, '0')}T10:${String(m).padStart(2, '0')}:00+01:00`;
  return {
    id: `w${n++}`, start: at(0), end: at(59), exercises: [{ exerciseId: ex.id, note: '', ...entry }],
    sets: sets.map(([kg, reps, more], i) => ({ id: `s${n++}`, exerciseId: ex.id, kg, reps, at: at(i + 1), ...more })),
  };
}
const same = (kg, reps, count = 3, more) => Array.from({ length: count }, () => [kg, reps, more]);
const suggest = (ex, workouts, entry = plan(), more = {}) => suggestNext(ex, workouts, { entry, ...more });
const short = (s) => s && [s.kind, s.kg, s.reps];

test('all planned sets at the top: one step more, reps back to the bottom', () => {
  const s = suggest(press, [workout(1, press, same(40, 12))]);
  assert.deepEqual(short(s), ['up', 42.5, 8]);
  assert.equal(s.reason, '+2.5 kg: all 3 sets reached 12 reps.');
  assert.deepEqual([s.last, s.comparedWith, s.stuck], [{ kg: 40, reps: 12 }, null, false]);
  // Warm-ups and extra sets don't matter.
  assert.equal(suggest(press, [workout(1, press, [[20, 5, { warmup: true }], ...same(40, 12), [40, 7]], plan(3))]).kind, 'up');
});

test('reps left: 0 blocks the increase, missing is unknown', () => {
  assert.equal(suggest(press, [workout(1, press, same(40, 12, 3, { rir: 1 }))]).kind, 'up');
  assert.deepEqual(short(suggest(press, [workout(1, press, [[40, 12], [40, 12], [40, 12, { rir: 0 }]])])), ['hold', 40, 12]);
  // A planned set to failure that reached the top is not a sign that it was too heavy.
  assert.equal(suggest(press, [workout(1, press, [[40, 12], [40, 12], [40, 13, { toFailure: true }]])]).kind, 'up');
  assert.equal(suggest(press, [workout(1, press, [[40, 12], [40, 12], [40, 10, { toFailure: true }]])]).kind, 'reps');
  assert.deepEqual([{}, { rir: 0 }, { rpe: 10 }, { rpe: 7 }, { toFailure: true }].map(repsLeft), [null, 0, 0, 3, 0]);
});

test('not at the top yet: same weight, more reps', () => {
  assert.deepEqual(short(suggest(press, [workout(1, press, same(40, 10))])), ['reps', 40, 11]);
  assert.deepEqual(short(suggest(press, [workout(1, press, [[40, 12], [40, 12], [40, 9]])])), ['reps', 40, 12]);
  assert.deepEqual(short(suggest(press, [workout(1, press, same(40, 6))])), ['reps', 40, 8]);
  // Fewer sets than planned at this weight: first all of them.
  assert.deepEqual(short(suggest(press, [workout(1, press, [[35, 12], [35, 12], [40, 12]])])), ['hold', 40, 12]);
});

test('the last workout is judged by its own plan, one without a plan by today’s', () => {
  // A shortened workout: both of its 2 sets reached the top.
  assert.equal(suggest(press, [workout(1, press, same(40, 12, 2))], plan(4)).kind, 'up');
  const free = workout(1, press, same(40, 12), {});
  assert.deepEqual(short(suggest(press, [free], plan(3, 12, 15))), ['reps', 40, 13]);
  assert.deepEqual(short(suggest(press, [free], null, { settings: { defaultTargetSets: 3 } })), ['up', 42.5, 8]);
  // Clearly another way of training: sets of 5 stay sets of 5.
  assert.deepEqual(short(suggest(press, [workout(1, press, same(80, 5), {})], null, { settings: { defaultTargetSets: 3 } })), ['up', 82.5, 3]);
});

test('two rep ranges in one cycle: compared with the last time in the same range', () => {
  const heavy = workout(1, press, same(80, 5), plan(3, 5, 8));
  const light = workout(3, press, same(50, 15), plan(3, 12, 15));
  const s = suggest(press, [light, heavy], plan(3, 5, 8));
  assert.deepEqual(short(s), ['reps', 80, 6]);
  assert.deepEqual([s.last, s.comparedWith], [{ kg: 50, reps: 15 }, heavy.sets[2].at]);
  assert.deepEqual(short(suggest(press, [light, heavy], plan(3, 12, 15))), ['up', 52.5, 12]);
  // A range never done before: estimated, rounded down to a step.
  const lighter = suggest(press, [heavy], plan(3, 15, 20));
  assert.deepEqual(short(lighter), ['range', 57.5, 15]);
  const heavier = suggest(press, [light], plan(3, 5, 8));
  assert.ok(heavier.kg > 50 && heavier.kg < 75 && heavier.reps === 5);
});

test('a big step for a light weight: more reps first', () => {
  const s = suggest(press, [workout(1, press, same(5, 12))]);
  assert.deepEqual(short(s), ['reps', 5, 13]);
  assert.match(s.reason, /\+2.5 kg is a big step from 5 kg/);
  assert.equal(suggest(press, [workout(1, press, same(5, 24))]).kind, 'up');
  // The bar counts: 5 kg per side on a 20 kg bar is a small step.
  assert.equal(suggest({ ...press, perSide: true, baseKg: 20 }, [workout(1, press, same(5, 12))]).kind, 'up');
  // So does an own, smaller step.
  assert.deepEqual(short(suggest({ ...press, stepKg: 0.5 }, [workout(1, press, same(5, 12))])), ['up', 5.5, 8]);
});

test('below the range twice in a row: one step less', () => {
  const [a, b] = [workout(1, press, same(40, 6)), workout(3, press, same(40, 7))];
  assert.deepEqual(short(suggest(press, [a, b])), ['down', 37.5, 8]);
  assert.equal(suggest(press, [b]).kind, 'reps');
  assert.equal(suggest(press, [workout(1, press, same(42.5, 6)), b]).kind, 'reps'); // already lowered
});

test('stuck: 3 workouts without more weight, reps or estimated strength', () => {
  const days = (...reps) => reps.map((r, i) => workout(1 + 2 * i, press, r));
  assert.equal(suggest(press, days(same(40, 10), same(40, 10), same(40, 10))).stuck, true);
  assert.equal(suggest(press, days(same(40, 10), same(40, 9), same(40, 10))).stuck, true);
  assert.equal(suggest(press, days(same(40, 10), same(40, 10))).stuck, false);
  assert.equal(suggest(press, days(same(40, 9), same(40, 10), same(40, 10))).stuck, false);
  assert.equal(suggest(press, days(same(40, 10), same(40, 10), [[40, 10], [40, 10], [40, 14, { toFailure: true }]])).stuck, false);
  assert.equal(suggest(press, days(same(40, 12), same(40, 12), same(40, 12))).stuck, false); // more weight is the answer
});

test('pounds, assistance and bodyweight', () => {
  const lb = { ...press, unit: 'lb' };
  const s = suggest(lb, [workout(1, lb, same(storedWeight(70, lb), 12))]);
  assert.deepEqual([s.kg, s.reason], [storedWeight(75, lb), '+5 lb: all 3 sets reached 12 reps.']);

  const pull = get('assisted-pull-up');
  const up = suggest(pull, [workout(1, pull, same(-30, 12))]);
  assert.deepEqual([...short(up), up.reason], ['up', -27.5, 8, '−2.5 kg assist: all 3 sets reached 12 reps.']);
  assert.equal(suggest(pull, [workout(1, pull, same(-1, 12))]).kg + 0, 0); // never past 0
  assert.equal(suggest(pull, [workout(1, pull, same(0, 12))]).kind, 'hold');
  assert.equal(suggest(pull, [workout(1, pull, same(-30, 6)), workout(3, pull, same(-30, 6))]).kg, -32.5);
  assert.equal(suggest(pull, [workout(1, pull, same(30, 12))]), null); // old entries with the wrong sign

  const ext = get('back-extension');
  assert.deepEqual(short(suggest(ext, [workout(1, ext, same(0, 10))])), ['reps', 0, 11]);
  assert.deepEqual(short(suggest(ext, [workout(1, ext, same(0, 12))])), ['up', 1, 8]);
  assert.deepEqual(short(suggest(ext, [workout(1, ext, same(0, 6)), workout(3, ext, same(0, 6))])), ['reps', 0, 8]);
});

test('no suggestion: first time, timed, cardio, deleted, today itself', () => {
  assert.equal(suggest(press, []), null);
  assert.equal(suggest(get('plank'), [workout(1, get('plank'), [[0, 0, { sec: 30 }]])]), null);
  assert.equal(suggest({ id: 'x', measure: 'cardio' }, [workout(1, { id: 'x' }, [[0, 0]])]), null);
  const w = workout(1, press, same(40, 12));
  assert.equal(suggest(press, [{ ...w, deleted: true }]), null);
  assert.equal(suggest(press, [w], plan(), { excludeWorkoutId: w.id }), null);
  assert.equal(suggest(press, [workout(1, press, [[20, 10, { warmup: true }]])]), null);
});

test('own step: on library exercises, in the shown unit', () => {
  const own = combineExercises(library, [{ id: press.id, source: 'library', stepKg: 1.25 }]).get(press.id);
  assert.equal(stepFor(own), 1.25);
  assert.equal(stepFor({ type: 'machine', unit: 'lb', stepKg: storedWeight(2.5, { unit: 'lb' }) }), 2.5);
  assert.deepEqual([stepFor(press), stepFor({ type: 'dumbbell', stepKg: 0 })], [2.5, 1]);
});

test('what went up in a workout', () => {
  const up = (...ws) => progressOf(ws[ws.length - 1], ws, exMap);
  const [id, first] = [press.id, workout(1, press, same(40, 10))];
  assert.deepEqual(up(first, workout(3, press, same(42.5, 8))), [{ exerciseId: id, kg: 42.5, fromKg: 40 }]);
  assert.deepEqual(up(first, workout(3, press, same(40, 11))), [{ exerciseId: id, reps: 3 }]);
  assert.deepEqual(up(first, workout(3, press, same(40, 10, 4))), []); // only more sets
  assert.deepEqual(up(first, workout(3, press, same(60, 5), plan(3, 3, 5))), []); // another rep range
  assert.deepEqual(up(first), []);
});
