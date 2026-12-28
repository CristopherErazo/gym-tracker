import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cycleStatus, withNewCycle, withSkipped, withAdjusted, copyOfPlan, liveSessions, plannedCoverage } from '../js/logic/plans.js';
import { targetsOf, priorityOf, withPriority, GOALS, goalPriority } from '../js/logic/goals.js';
import { optimize, suggestForPlan, suggestForCycle, cycleForecast, applyChanges, reasonText, changeKey, isShort } from '../js/logic/optimizer.js';
import { timingStats, estimateMs } from '../js/logic/timing.js';
import { combineExercises } from '../js/logic/exercises.js';
import { REGION_IDS } from '../js/logic/muscles.js';
import { suggestFromName } from '../js/logic/knowledge.js';

const library = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url))).exercises;
const exMap = combineExercises(library, []);
const stats = timingStats([], exMap);
const ctx = { exMap, stats, settings: { availableEquipment: ['machine', 'dumbbell', 'barbell', 'cable', 'bodyweight'] } };
const item = (id, sets = 3) => ({ exerciseId: `lib-${id}`, sets, repMin: 8, repMax: 12 });
const session = (id, ...items) => ({ id, name: id, items });
const T0 = '2026-12-01T10:00:00.000+01:00';
const plan = {
  id: 'p', name: 'P', goal: 'posture', maxMinutes: 90, cycles: [{ n: 1, start: T0, skipped: [] }],
  sessions: [
    session('pull', item('seated-cable-row', 4), item('lat-pulldown'), item('rear-delt-fly', 4), item('db-curl')),
    session('legs', item('hip-thrust', 4), item('db-rdl'), item('leg-press'), item('calf-raise-machine')),
    session('push', item('chest-press-machine'), item('machine-row', 4), item('lateral-raise'), item('triceps-pushdown')),
    session('mixed', item('leg-extension'), item('seated-leg-curl'), item('glute-machine'), item('cable-crunch')),
  ],
};
const itemIds = (s) => s.items.map((i) => i.exerciseId);
const shortOf = (sets, targets) => Object.entries(targets).filter(([r, t]) => isShort(sets[r], t)).length;

test('new library exercises: valid, tags agree with the name rules', () => {
  for (const id of ['hip-abduction-machine', 'cable-hip-abduction', 'cable-glute-kickback', 'face-pull', 'chest-supported-row']) {
    const e = exMap.get(`lib-${id}`);
    assert.ok(e, id);
    assert.deepEqual(e.muscleWeights, suggestFromName(e.name, e.type).muscleWeights);
  }
});

test('goals: only known muscles, targets from the goal and the user', () => {
  for (const g of Object.values(GOALS)) for (const r of [...g.focus, ...(g.light || []), ...g.off]) assert.ok(REGION_IDS.includes(r), r);
  assert.equal(targetsOf({ sessions: [] }), null);
  assert.equal(targetsOf({ goal: '' }), null);
  const t = targetsOf(plan);
  assert.deepEqual([t.glutes.min, t.glutes.max, t.chest.min, t.chest.max, t.forearms], [10, 16, 6, 10, undefined]);
  const own = withPriority(plan, 'chest', 'off');
  assert.deepEqual(own.priorities, { chest: 'off' });
  assert.equal(targetsOf(own).chest, undefined);
  assert.deepEqual(withPriority(own, 'chest', goalPriority('posture', 'chest')).priorities, {});
  assert.equal(priorityOf({ goal: 'posture', priorities: { chest: 'from-the-future' } }, 'chest'), 'normal');
});

test('suggestions: closer to the targets, few changes, each with a reason, stable', () => {
  const copy = structuredClone(plan);
  const res = suggestForPlan(plan, ctx);
  assert.deepEqual(plan, copy); // nothing is changed in place
  const targets = targetsOf(plan);
  assert.ok(res.changes.length > 0 && res.changes.length <= 8);
  assert.ok(shortOf(res.after, targets) < shortOf(res.before, targets));
  assert.ok(res.after.abductors > 0);
  for (const c of res.changes) {
    assert.ok(c.reasons.length > 0, changeKey(c));
    for (const r of c.reasons) assert.ok(reasonText(r) && !/undefined|NaN|Infinity/.test(reasonText(r)), reasonText(r));
    if (c.type === 'add' || c.type === 'swap') assert.equal(c.item.sets, 3);
  }
  assert.equal(new Set(res.changes.map(changeKey)).size, res.changes.length);
  assert.deepEqual(suggestForPlan(plan, ctx).changes, res.changes);
  // The result it promises is the one you get by applying the changes; applied, it has (almost) nothing left to say.
  const better = { ...plan, sessions: plan.sessions.map((s) => ({ ...s, items: applyChanges(s.id, s.items, res.changes, exMap) })) };
  const cov = plannedCoverage(better.sessions, exMap);
  for (const r of REGION_IDS) assert.ok(Math.abs(cov[r].sets - res.after[r]) < 1e-9, r);
  assert.ok(suggestForPlan(better, ctx).changes.length <= 1);
});

test('suggestions respect equipment, archived, never suggest, time and exercises already done', () => {
  const added = (res) => res.changes.filter((c) => c.item).map((c) => c.item.exerciseId);
  const only = suggestForPlan(plan, { ...ctx, settings: { availableEquipment: ['dumbbell', 'cable'] } });
  for (const id of added(only)) assert.ok(['dumbbell', 'cable'].includes(exMap.get(id).type), id);

  const first = suggestForPlan(plan, ctx);
  const banned = added(first).find((id) => exMap.get(id).muscleWeights.abductors);
  const without = (patch) => suggestForPlan(plan, { ...ctx, exMap: combineExercises(library, [{ id: banned, source: 'library', ...patch }]) });
  assert.ok(!added(without({ noSuggest: true })).includes(banned));
  assert.ok(!added(without({ archived: true })).includes(banned));

  const prefers = suggestForPlan(plan, { ...ctx, doneIds: new Set(['lib-cable-hip-abduction']) });
  assert.ok(added(prefers).includes('lib-cable-hip-abduction'));

  const tight = { ...plan, maxMinutes: 60 };
  const res = suggestForPlan(tight, ctx);
  const late = (sessions) => Math.max(...sessions.map((s) => estimateMs(s.items, stats, exMap) / 60000));
  assert.ok(late(res.sessions) <= Math.max(65, late(plan.sessions)));
});

test('own exercises without checked muscles are never added', () => {
  const m = combineExercises(library, [{ id: 'mine', source: 'user', name: 'Odd machine', type: 'machine', primaryMuscles: ['glutes', 'chest', 'core'] }]);
  const res = suggestForPlan({ ...plan, sessions: [session('a')] }, { ...ctx, exMap: m, doneIds: new Set(['mine']) });
  assert.ok(res.changes.length > 0 && !res.changes.some((c) => c.item?.exerciseId === 'mine'));
});

test('a good plan is left alone', () => {
  const targets = { chest: { min: 6, max: 10, weight: 1, priority: 'normal' } };
  const sessions = [session('a', item('chest-press-machine')), session('b', item('chest-press-machine'))];
  assert.deepEqual(optimize({ ...ctx, sessions, targets }).changes, []);
});

test('applyChanges: compounds go before isolation, stale changes do nothing', () => {
  const items = [item('leg-press'), item('leg-extension')];
  const add = (id, sessionId = 's') => ({ type: 'add', sessionId, exerciseId: `lib-${id}`, item: item(id) });
  assert.deepEqual(applyChanges('s', items, [add('db-rdl'), add('calf-raise-machine'), add('plank', 'other')], exMap).map((i) => i.exerciseId),
    ['lib-leg-press', 'lib-db-rdl', 'lib-leg-extension', 'lib-calf-raise-machine']);
  assert.deepEqual(applyChanges('s', items, [add('leg-press'), { type: 'swap', sessionId: 's', exerciseId: 'lib-gone', item: item('plank') }], exMap), items);
  assert.deepEqual(applyChanges('s', items, [{ type: 'sets', sessionId: 's', exerciseId: 'lib-leg-press', sets: 5 }, { type: 'remove', sessionId: 's', exerciseId: 'lib-leg-extension' }], exMap), [item('leg-press', 5)]);
});

const at = (min) => new Date(Date.parse(T0) + min * 60000).toISOString();
const workout = (sessionId, start, x = {}) => ({
  id: sessionId, planId: 'p', sessionId, cycle: 1, start: at(start), end: at(start + 60), exercises: [],
  sets: plan.sessions.find((s) => s.id === sessionId).items.flatMap((i) => Array.from({ length: i.sets }, (_, k) => ({ exerciseId: i.exerciseId, reps: 10, at: at(start + 1 + k) }))), ...x,
});

test('rest of the cycle: quiet while on plan, speaks up after a skip', () => {
  assert.equal(cycleForecast(plan, [], exMap), null); // nothing done or skipped yet
  assert.deepEqual(cycleForecast(plan, [workout('pull', 10)], exMap).short, []);
  assert.equal(suggestForCycle(plan, [workout('pull', 10)], ctx), null);

  const skipped = withSkipped(plan, 'pull', true);
  const f = cycleForecast(skipped, [], exMap);
  assert.ok(f.short.some((s) => s.region === 'mid_back'));
  assert.equal(f.need.abductors.min, 0); // never planned, so not missing now
  const res = suggestForCycle(skipped, [], ctx);
  assert.ok(res.changes.length > 0 && res.changes.length <= 4);
  assert.ok(res.changes.every((c) => c.sessionId !== 'pull'));
  assert.ok(res.after.mid_back > res.before.mid_back);

  assert.equal(cycleForecast(skipped, [workout('legs', 10, { end: null })], exMap), null); // not during a workout
  assert.equal(cycleForecast({ ...skipped, goal: undefined }, [], exMap), null);
});

test('one-off adjustments count for this cycle only', () => {
  const items = [item('face-pull')];
  const adj = withAdjusted(plan, { push: items });
  const row = (p, w = []) => cycleStatus(p, w).rows[2];
  assert.deepEqual([row(adj).session.items, row(adj).adjusted, row(plan).adjusted], [items, true, false]);
  assert.deepEqual(itemIds(liveSessions(adj)[2]), itemIds(plan.sessions[2])); // the plan itself is unchanged
  assert.equal(row(withNewCycle(adj, at(5000))).adjusted, false);
  assert.deepEqual(withAdjusted(adj, { push: null }), plan);
  const all = plan.sessions.map((s, i) => workout(s.id, 10 + i * 100));
  assert.equal(cycleStatus(adj, all).complete, true);
  assert.equal(row(adj, all).adjusted, false); // the next start begins a new cycle, as planned
});

test('a copy keeps goal, priorities and time, but not the history', () => {
  let n = 0;
  const copy = copyOfPlan({ ...withAdjusted(plan, { push: [] }), priorities: { chest: 'light' } }, () => `new${n++}`);
  assert.deepEqual([copy.goal, copy.priorities, copy.maxMinutes, copy.cycles, copy.sessions.length], ['posture', { chest: 'light' }, 90, [], 4]);
  assert.ok(!plan.sessions.some((s) => copy.sessions.some((c) => c.id === s.id)));
  assert.ok(!('goal' in copyOfPlan({ name: 'x', sessions: [] }, () => 'y')));
});
