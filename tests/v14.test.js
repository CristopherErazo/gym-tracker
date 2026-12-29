import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { targetIdOf, resolveWorkouts, mergeProblem, mergeInPlan, unmergeInPlan } from '../js/logic/merges.js';
import { doneEarly, withoutEarly } from '../js/logic/early.js';
import { refit, refitRange, withRefit } from '../js/logic/refit.js';
import { feltSuggestion, feltText, nextFelt } from '../js/logic/felt.js';
import { workoutProgress } from '../js/logic/coverage.js';
import { combineExercises, searchExercises } from '../js/logic/exercises.js';
import { cycleStatus, currentCycle, withSkipped } from '../js/logic/plans.js';
import { previousSets, weeklyMuscleSets } from '../js/logic/stats.js';
import { cycleRows, weekRows, isMissing, groupBy, lastPerRegion } from '../js/logic/muscleview.js';
import { REGION_IDS } from '../js/logic/muscles.js';
import { MUSCLES } from '../js/logic/constants.js';
import { suggestNext } from '../js/logic/progress.js';
import { trendOf } from '../js/logic/insights.js';
import { timingStats } from '../js/logic/timing.js';

const library = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url))).exercises;
const id = (x) => (x.length < 3 ? x : `lib-${x}`);
const user = (i, more = {}) => ({ id: i, source: 'user', name: `Fly ${i}`, type: 'dumbbell', muscleWeights: { rear_delts: 1, mid_back: 0.5 }, primaryMuscles: ['shoulders'], ...more });
const mapOf = (...own) => combineExercises(library, own);
const item = (x, sets = 3, more = {}) => ({ exerciseId: id(x), sets, repMin: 8, repMax: 12, ...more });
let n = 0;
const DAY = 86400000;
const at = (day, min = 0) => new Date(Date.parse('2026-03-01T10:00:00Z') + day * DAY + min * 60000).toISOString();
// done: { exercise: sets }.  planned: names that came from the session.
const workout = (day, done, more = {}, planned = []) => {
  let m = 0;
  return {
    id: `w${n++}`, start: at(day), end: at(day, 60), exercises: Object.keys(done).map((x) => ({ exerciseId: id(x), note: '', ...(planned.includes(x) ? { plannedSets: 3, repMin: 8, repMax: 12 } : {}) })),
    sets: Object.entries(done).flatMap(([x, k]) => Array.from({ length: k }, () => ({ id: `s${n++}`, exerciseId: id(x), kg: 10, reps: 10, at: at(day, ++m) }))), ...more,
  };
};
const planOf = (sessions, more = {}) => ({ id: 'p', name: 'P', sessions: Object.entries(sessions).map(([k, items]) => ({ id: k, name: k, items })), cycles: [{ n: 1, start: at(0), skipped: [] }], ...more });
const inPlan = (sessionId) => ({ planId: 'p', sessionId, cycle: 1 });
const list = (items) => (items || []).map((i) => `${i.exerciseId.replace('lib-', '')}:${i.sets}`).join(' ');
const itemsNow = (plan, ws, s) => list(cycleStatus(plan, ws).rows.find((r) => r.session.id === s).session.items);
const states = (plan, ws) => cycleStatus(plan, ws).rows.map((r) => r.state[0]).join('');

/* ---------- Merge ---------- */

test('merge: calculations see one exercise, the log is untouched', () => {
  const ex = mapOf(user('a', { archived: true, mergedInto: 'b' }), user('b'));
  const ws = [workout(1, { a: 3 }), workout(2, { b: 2, a: 1 }), workout(3, { 'leg-press': 1 })];
  const copy = structuredClone(ws);
  const seen = resolveWorkouts(ws, ex);
  assert.deepEqual(ws, copy);
  assert.equal(seen[2], ws[2]); // nothing to change: the same object
  assert.deepEqual(seen[1].exercises.map((e) => e.exerciseId), ['b']);
  assert.equal(previousSets(seen, 'b').length, 3);
  assert.equal(trendOf(ex.get('b'), seen).points.length, 2);
  assert.ok(suggestNext(ex.get('b'), [seen[0]]));
  assert.equal(resolveWorkouts(ws, mapOf(user('a'), user('b'))), ws);
});

test('merge: chains, loops and missing targets', () => {
  assert.equal(targetIdOf('a', mapOf(user('a', { mergedInto: 'b' }), user('b', { mergedInto: 'c' }), user('c'))), 'c');
  assert.equal(targetIdOf('a', mapOf(user('a', { mergedInto: 'b' }), user('b', { mergedInto: 'a' }))), 'a');
  assert.equal(targetIdOf('a', mapOf(user('a', { mergedInto: 'zz' }))), 'a');
  const overlay = mapOf({ id: 'lib-db-curl', source: 'library', archived: true, mergedInto: 'lib-hammer-curl' });
  assert.equal(overlay.get('lib-db-curl').mergedInto, 'lib-hammer-curl');
});

test('merge: only exercises that are logged the same way', () => {
  const ok = (a, b) => mergeProblem(user('a', a), user('b', b)) === '';
  assert.ok(ok({}, {}));
  assert.ok(!ok({ measure: 'time' }, {}) && !ok({ assisted: true }, {}) && !ok({ perSide: false }, {}) && !ok({}, { archived: true }));
  assert.ok(ok({ measure: 'reps' }, {})); // written by the form when "timed" is switched off again
  assert.notEqual(mergeProblem(user('a'), user('a')), '');
});

test('merge in a plan and back', () => {
  const plan = planOf({ A: [item('a', 4), item('db-curl')], B: [item('b', 3), item('a', 3)], C: [item('db-curl')] });
  plan.cycles[0].items = { C: [item('a', 2)] };
  const m = mergeInPlan(plan, 'a', 'b');
  assert.deepEqual(m.sessions.map((s) => list(s.items)), ['b:4 db-curl:3', 'b:6', 'db-curl:3']);
  assert.equal(list(m.cycles[0].items.C), 'b:2');
  assert.deepEqual(unmergeInPlan(m, 'a'), plan);
  // Changed after the merge: the change stays.
  m.sessions[0].items[0].sets = 5;
  assert.equal(list(unmergeInPlan(m, 'a').sessions[0].items), 'a:5 db-curl:3');
});

test('merge twice, undo in any order', () => {
  const plan = planOf({ A: [item('a', 3), item('b', 4)] });
  const both = mergeInPlan(mergeInPlan(plan, 'a', 'c'), 'b', 'c');
  assert.equal(list(both.sessions[0].items), 'c:7');
  const noA = unmergeInPlan(both, 'a');
  assert.equal(list(noA.sessions[0].items), 'a:3 c:4');
  assert.deepEqual(unmergeInPlan(noA, 'b'), plan);
  const chain = mergeInPlan(mergeInPlan(planOf({ A: [item('a', 3)] }), 'a', 'b'), 'b', 'c');
  assert.equal(list(unmergeInPlan(unmergeInPlan(chain, 'b'), 'a').sessions[0].items), 'a:3');
});

/* ---------- Done early ---------- */

const ex = mapOf();
const four = () => planOf({
  A: [item('seated-cable-row'), item('lat-pulldown')], B: [item('leg-press'), item('cable-crunch')],
  C: [item('triceps-pushdown'), item('cable-crunch'), item('db-curl')], D: [item('leg-extension')],
});

test('done early: extras of today come off the latest session that has them', () => {
  const plan = four();
  const ws = [workout(1, { 'seated-cable-row': 3, 'lat-pulldown': 4, 'triceps-pushdown': 4, 'cable-crunch': 4 }, inPlan('A'), ['seated-cable-row', 'lat-pulldown'])];
  const changes = doneEarly(plan, ws, ex);
  assert.deepEqual(changes.map((c) => [c.type, c.sessionId, c.exerciseId, c.done]), [['remove', 'C', 'lib-triceps-pushdown', 4], ['remove', 'C', 'lib-cable-crunch', 4]]);
  const after = withoutEarly(plan, changes, ws, ex);
  assert.equal(itemsNow(after, ws, 'C'), 'db-curl:3');
  assert.equal(itemsNow(after, ws, 'B'), 'leg-press:3 cable-crunch:3');
  assert.deepEqual(doneEarly(after, ws, ex), []); // not twice
  assert.equal(list(after.sessions[2].items), list(plan.sessions[2].items)); // the plan itself stays
});

test('done early: planned work, workouts linked by hand and running workouts are no extras', () => {
  const plan = four();
  assert.deepEqual(doneEarly(plan, [workout(1, { 'leg-press': 3, 'cable-crunch': 5 }, inPlan('B'))], ex), []);
  assert.deepEqual(doneEarly(plan, [workout(1, { 'db-curl': 3 }, { end: null, ...inPlan('A') })], ex), []);
  assert.deepEqual(doneEarly(plan, [workout(-2, { 'db-curl': 3 })], ex), []); // before the cycle
  const free = [workout(1, { 'db-curl': 3 })];
  assert.equal(doneEarly(plan, free, ex).length, 1);
});

test('done early: fewer sets, and a session with nothing left is skipped', () => {
  const plan = planOf({ A: [item('leg-press')], B: [item('db-curl', 5)], C: [item('leg-extension', 3)] });
  const ws = [workout(1, { 'db-curl': 3, 'leg-extension': 3 })];
  const changes = doneEarly(plan, ws, ex);
  assert.deepEqual(changes.map((c) => [c.type, c.sessionId, c.sets]), [['remove', 'C', 0], ['sets', 'B', 2]]);
  const after = withoutEarly(plan, changes, ws, ex);
  assert.equal(states(after, ws), 'tts');
  assert.deepEqual(doneEarly(after, ws, ex), []);
  assert.deepEqual(doneEarly(plan, [workout(1, { 'db-curl': 1 })], ex), []); // one set is not worth a message
});

/* ---------- Fewer sessions ---------- */

const ctx = { exMap: ex, stats: timingStats([], ex) };
const five = (more) => planOf({
  A: [item('seated-cable-row'), item('lat-pulldown'), item('db-curl')], B: [item('romanian-deadlift'), item('leg-press')],
  C: [item('barbell-bench-press'), item('lateral-raise')], D: [item('leg-extension'), item('lying-leg-curl')], E: [item('rear-delt-fly'), item('triceps-pushdown')],
}, more);
const total = (plan, ws) => cycleStatus(plan, ws).rows.filter((r) => r.state !== 'skipped').flatMap((r) => r.session.items).reduce((t, i) => t + i.sets, 0);

test('refit without a goal: the last session goes, its work moves', () => {
  const plan = five();
  const ws = [workout(1, { 'seated-cable-row': 3, 'lat-pulldown': 3, 'db-curl': 3 }, inPlan('A'), ['seated-cable-row', 'lat-pulldown', 'db-curl'])];
  assert.deepEqual(refitRange(plan, ws), { min: 1, max: 4, now: 4 });
  const res = refit(plan, 3, ws, ctx);
  assert.deepEqual([res.dropped, res.left, res.goal], [['E'], [], false]);
  const after = withRefit(plan, res, ws);
  assert.equal(states(after, ws), 'dttts');
  assert.equal(total(after, ws), total(plan, ws)); // nothing lost, nothing doubled
  assert.deepEqual(after.sessions, plan.sessions);
  // Back to all sessions: exactly as before.
  assert.deepEqual(withRefit(after, refit(after, 4, ws, ctx), ws), plan);
  // From 3 on to 2 is the same as going to 2 directly.
  assert.deepEqual(withRefit(after, refit(after, 2, ws, ctx), ws), withRefit(plan, refit(plan, 2, ws, ctx), ws));
});

test('refit: what does not fit in the time is left out, main goal muscles stay', () => {
  const plan = five({ goal: 'posture', maxMinutes: 60 });
  const res = refit(plan, 1, [], ctx);
  assert.equal(res.sessions.length, 1);
  for (const s of res.sessions) assert.ok(s.minutes <= Math.max(60, s.before) + 5.01, `${s.minutes}`);
  assert.ok(res.left.length);
  const kept = res.sessions.flatMap((s) => s.items.map((i) => i.exerciseId));
  for (const x of ['seated-cable-row', 'romanian-deadlift', 'rear-delt-fly']) assert.ok(kept.includes(id(x)), x);
  const sets = (l) => l.reduce((t, i) => t + i.sets, 0);
  assert.equal(sets(res.left) + sets(res.sessions.flatMap((s) => s.items)), sets(plan.sessions.flatMap((s) => s.items)));
});

test('refit: work done in a merged session does not come back', () => {
  const plan = five();
  const small = withRefit(plan, refit(plan, 4, [], ctx), []);
  assert.equal(states(small, []), 'tttts');
  const host = cycleStatus(small, []).rows.find((r) => r.state === 'todo' && r.session.items.some((i) => i.exerciseId === id('rear-delt-fly'))).session;
  const names = host.items.map((i) => i.exerciseId.slice(4));
  const ws = [workout(1, Object.fromEntries(names.map((x) => [x, 3])), inPlan(host.id), names)];
  const back = withRefit(small, refit(small, 4, ws, ctx), ws);
  assert.equal(states(back, ws), [...'ABCDE'].map((s) => (s === host.id ? 'd' : s === 'E' ? 's' : 't')).join('')); // everything in E is done
  assert.deepEqual(currentCycle(back).fit.dropped, ['E']);
});

test('refit: sessions the user skipped stay skipped unless they ask for more', () => {
  const plan = withSkipped(five(), 'B', true);
  assert.deepEqual(refitRange(plan, []), { min: 1, max: 5, now: 4 });
  const less = withRefit(plan, refit(plan, 3, [], ctx), []);
  assert.equal(states(less, []), 'tstts');
  assert.ok(!cycleStatus(less, []).rows.filter((r) => r.state === 'todo').some((r) => list(r.session.items).includes('leg-press')));
  assert.equal(states(withRefit(plan, refit(plan, 5, [], ctx), []), []), 'ttttt');
  assert.equal(refitRange(plan, [workout(1, { 'db-curl': 1 }, { end: null, ...inPlan('A') })]), null);
});

test('refit takes work done early into account', () => {
  const plan = five();
  const ws = [workout(1, { 'triceps-pushdown': 3 })];
  const res = refit(plan, 4, ws, ctx);
  assert.equal(res.early.length, 1);
  const after = withRefit(plan, res, ws);
  assert.ok(!list(cycleStatus(after, ws).rows.filter((r) => r.state === 'todo').flatMap((r) => r.session.items)).includes('triceps-pushdown'));
  assert.deepEqual(doneEarly(after, ws, ex), []);
});

/* ---------- Felt ---------- */

const felt = (day, regions, more = {}) => ({ id: `f${n++}`, start: at(day), end: at(day, 60), sets: [], exercises: [{ exerciseId: id('seated-cable-row'), felt: { regions, ...more } }] });
const row = ex.get(id('seated-cable-row')); // mid back and lats main, forearms ¼

test('felt: suggests other muscle weights only when it keeps happening', () => {
  const strong = [1, 2, 3].map((d) => felt(d, { forearms: 2, lats: 1, mid_back: 2 }));
  assert.equal(feltSuggestion(row, strong.slice(1)), null);
  const s = feltSuggestion(row, strong);
  assert.deepEqual(s.changes, [{ region: 'forearms', from: 0.25, to: 0.5, times: 3, of: 3 }]);
  assert.equal(s.weights.forearms, 0.5);
  assert.equal(feltSuggestion({ ...row, muscleWeights: s.weights }, strong), null); // accepted: quiet
  assert.equal(feltSuggestion(row, [...strong, felt(4, { lats: 2, mid_back: 1 }), felt(5, { lats: 2, mid_back: 1 })]), null); // only the last 4 count
  const noLats = [1, 2, 3].map((d) => felt(d, { mid_back: 2, forearms: 1 }));
  assert.deepEqual(feltSuggestion(row, noLats).changes.map((c) => [c.region, c.to]), [['lats', 0.5]]);
  const none = [1, 2, 3].map((d) => felt(d, { quads: 1 }));
  const mains = Object.values(feltSuggestion(row, none).weights).filter((w) => w === 1);
  assert.equal(mains.length, 1); // never without a main muscle
});

test('felt: words and tap order', () => {
  assert.equal(feltText({ regions: { lats: 1, forearms: 2 }, limiter: 'grip', note: 'straps?' }), 'Forearms (strong) · Lats (some) · stopped by: grip · straps?');
  assert.deepEqual([undefined, 2, 1].map(nextFelt), [2, 1, 0]);
});

/* ---------- Workout map, cardio search ---------- */

test('workout progress per muscle, with added exercises', () => {
  const p = workoutProgress([{ exerciseId: id('leg-extension'), target: 3 }, { exerciseId: id('db-curl'), target: 3 }, { exerciseId: id('triceps-pushdown'), target: 2 }],
    [...Array(3).fill({ exerciseId: id('triceps-pushdown') }), { exerciseId: id('db-curl') }, { exerciseId: id('leg-extension'), warmup: true }], ex);
  assert.deepEqual([p.quads.state, p.biceps.state, p.triceps.state, p.chest.state], ['left', 'part', 'done', '']);
  assert.deepEqual([p.triceps.done, p.triceps.planned], [3, 3]);
});

test('cardio as a filter in the exercise list', () => {
  const found = searchExercises(ex, { muscle: 'cardio' });
  assert.ok(found.length >= 4 && found.every((e) => e.measure === 'cardio'));
  assert.ok(searchExercises(ex, { query: 'cardio' }).length >= 4);
});

/* ---------- Muscles on Today ---------- */

test('muscle list: most missing first, per cycle and per week', () => {
  const none = Object.fromEntries(REGION_IDS.map((r) => [r, { sets: 0, by: [] }]));
  const cov = { done: { ...none, lats: { sets: 7 }, quads: { sets: 9 } }, planned: { ...none, lats: { sets: 8 }, quads: { sets: 8 }, glutes: { sets: 5.5 }, abs: { sets: 0.5 } } };
  const rows = cycleRows(cov, {});
  assert.deepEqual(rows.filter(isMissing).map((r) => [r.id, r.missing]), [['glutes', 5.5], ['lats', 1]]);
  assert.equal(rows.length, 19);
  const now = new Date('2026-12-29T12:00:00Z');
  const totals = Object.fromEntries(MUSCLES.map((m) => [m, m === 'chest' ? 8 : m === 'lats' ? 3 : 0]));
  const last = Object.fromEntries(MUSCLES.map((m) => [m, m === 'lats' ? now - 3600000 : null]));
  const week = weekRows(totals, last, () => 8, now);
  assert.deepEqual([week.at(-1).id, week.at(-1).status, week.at(-2).id, week.at(-2).status], ['chest', 'met', 'lats', 'recent']);
});

test('muscle list: which exercises, and when last trained as a main muscle', () => {
  const at = (d) => `2026-12-${d}T10:00:00Z`;
  const sets = [{ exerciseId: id('triceps-pushdown'), at: at(20) }, { exerciseId: id('triceps-pushdown'), at: at(22), warmup: true }, { exerciseId: id('db-curl'), at: at(21) }];
  const last = lastPerRegion([{ id: 'a', sets }, { id: 'b', deleted: true, sets: [{ exerciseId: id('db-curl'), at: at(25) }] }], ex, { now: new Date(at(28)) });
  assert.deepEqual([last.triceps, last.biceps, last.quads], [Date.parse(at(20)), Date.parse(at(21)), null]);
  assert.deepEqual(groupBy(sets, ex, 'triceps'), [{ exerciseId: id('triceps-pushdown'), sets: 1 }]);
  const count = (from) => weeklyMuscleSets([{ id: 'a', sets }], ex, { now: new Date(at(28)), from: Date.parse(from) });
  assert.deepEqual([count(at(21)).triceps, count(at(21)).biceps, count(at(19)).triceps], [0, 1, 1]);
});
