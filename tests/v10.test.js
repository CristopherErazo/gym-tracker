import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pairsOf, partnerOf, tidy, pairUp, unpair, canPair, afterSet, moveItem } from '../js/logic/supersets.js';
import { pairIdeas, withPairs, planStyle } from '../js/logic/styles.js';
import { timingStats, estimateMs, remainingMs, supersetSaving } from '../js/logic/timing.js';
import { entriesFor, itemsFromWorkout, withNewCycle, withSkipped } from '../js/logic/plans.js';
import { applyChanges, suggestForCycle } from '../js/logic/optimizer.js';
import { combineExercises } from '../js/logic/exercises.js';

const exMap = combineExercises(JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url))).exercises, []);
const stats = timingStats([], exMap);
const ctx = { exMap, stats, settings: { availableEquipment: ['machine', 'dumbbell', 'barbell', 'cable', 'bodyweight'] }, doneIds: new Set() };
const id = (x) => `lib-${x}`;
const item = (x, sets = 3, g) => ({ exerciseId: id(x), sets, repMin: 8, repMax: 12, ...(g ? { supersetGroup: g } : {}) });
const ids = (items) => items.map((i) => i.exerciseId.slice(4)).join(' ');
let n = 0;
const newId = () => `g${n++}`;
const MIN = 60000;

test('pairs: partners, order, and leftovers without a partner', () => {
  const items = pairUp([item('leg-press'), item('db-curl'), item('leg-extension')], id('leg-press'), id('leg-extension'), 'g');
  assert.equal(ids(items), 'leg-press leg-extension db-curl');
  assert.equal(partnerOf(items, id('leg-press')).exerciseId, id('leg-extension'));
  assert.equal(partnerOf(items, id('db-curl')), null);
  assert.equal(pairsOf(unpair(items, id('leg-extension'))).length, 0);
  const alone = tidy(items.slice(1));
  assert.ok(alone.every((i) => !('supersetGroup' in i)));
  // Pairing with someone else frees the old partner.
  const again = pairUp(items, id('leg-press'), id('db-curl'), 'h');
  assert.deepEqual([ids(again), pairsOf(again).length, partnerOf(again, id('leg-extension'))], ['leg-press db-curl leg-extension', 1, null]);
  assert.deepEqual(tidy(undefined), []);
});

test('a superset moves as one', () => {
  const items = [item('leg-press'), item('leg-extension', 3, 'g'), item('db-curl', 3, 'g'), item('plank')];
  assert.equal(ids(moveItem(items, id('db-curl'), -1)), 'leg-extension db-curl leg-press plank');
  assert.equal(ids(moveItem(items, id('plank'), -1)), 'leg-press plank leg-extension db-curl');
  assert.equal(ids(moveItem(items, id('leg-press'), -1)), ids(items));
});

test('only exercises for different muscles can be paired', () => {
  const can = (a, b) => canPair(exMap.get(id(a)), exMap.get(id(b)));
  assert.ok(can('barbell-bench-press', 'db-curl') && can('leg-extension', 'lying-leg-curl') && can('seated-cable-row', 'cable-crunch'));
  assert.ok(!can('barbell-bench-press', 'triceps-pushdown') && !can('leg-press', 'leg-extension') && !can('db-curl', 'treadmill') && !can('plank', 'plank'));
});

test('after a set: over to the partner, rest when both did the round', () => {
  const s = (a, b, ta = 3, tb = 3) => { const r = afterSet({ done: a, target: ta }, { done: b, target: tb }); return `${r.go ? 'go' : 'stay'} ${r.rest ? 'rest' : 'no rest'}`; };
  assert.equal(s(1, 0), 'go no rest');
  assert.equal(s(1, 1), 'go rest');
  assert.equal(s(3, 2), 'go no rest');
  assert.equal(s(3, 3), 'stay no rest');
  assert.equal(s(3, 2, 4, 2), 'stay rest'); // partner had fewer sets
  assert.equal(s(2, 2, 2, 4), 'go rest');
});

test('time: a superset saves rests, and logged supersets are measured as such', () => {
  const [a, b] = [item('leg-extension', 3), item('db-curl', 3)];
  const paired = pairUp([a, b], a.exerciseId, b.exerciseId, 'g');
  const saved = estimateMs([a, b], stats, exMap) - estimateMs(paired, stats, exMap);
  assert.equal(saved, supersetSaving(a, b, stats));
  assert.ok(saved > MIN && saved < 6 * MIN);
  const rows = paired.map((i) => ({ exerciseId: i.exerciseId, target: 3, done: 0, supersetGroup: i.supersetGroup }));
  const plain = rows.map(({ supersetGroup, ...r }) => r);
  assert.equal(remainingMs(plain, stats, exMap) - remainingMs(rows, stats, exMap), saved);
  assert.equal(remainingMs(rows.map((r) => ({ ...r, done: 3 })), stats, exMap), 0);

  const T0 = Date.parse('2026-12-01T10:00:00Z');
  const sets = Array.from({ length: 10 }, (_, k) => ({ exerciseId: [a, b][k % 2].exerciseId, reps: 10, at: new Date(T0 + (5 + Math.floor(k / 2) * 4 + (k % 2) * 1.5) * MIN).toISOString() }));
  const w = { start: new Date(T0).toISOString(), end: new Date(T0 + 40 * MIN).toISOString(), exercises: paired, sets };
  const t = timingStats([w], exMap);
  assert.deepEqual([t.hop, t.gapOf(a.exerciseId), t.move], [1.5 * MIN, 2.5 * MIN, stats.move]); // no change of exercise is counted
});

test('supersets go from the plan into the workout and back', () => {
  const session = { id: 's', items: pairUp([item('leg-extension'), item('db-curl')], id('leg-extension'), id('db-curl'), 'g') };
  const entries = entriesFor(session, exMap);
  assert.equal(partnerOf(entries, id('db-curl')).exerciseId, id('leg-extension'));
  assert.ok(entriesFor({ items: [{ ...session.items[0] }, { exerciseId: 'gone', sets: 3, supersetGroup: 'g' }] }, exMap).every((e) => !e.supersetGroup));
  const w = { exercises: entries, sets: [id('leg-extension'), id('db-curl')].map((exerciseId, i) => ({ exerciseId, reps: 10, at: new Date(1e12 + i * MIN).toISOString() })) };
  assert.equal(pairsOf(itemsFromWorkout(w, exMap)).length, 1);
  // Removing one of them ends the superset.
  assert.deepEqual(applyChanges('s', session.items, [{ type: 'remove', sessionId: 's', exerciseId: id('db-curl') }], exMap), [item('leg-extension')]);
});

const plan = withNewCycle({
  id: 'p', name: 'P', goal: 'posture', maxMinutes: 90, cycles: [],
  sessions: [
    { id: 'push', name: 'Push', items: [item('barbell-bench-press', 4), item('machine-row', 4), item('lateral-raise'), item('rear-delt-fly'), item('triceps-pushdown'), item('cable-crunch')] },
    { id: 'legs', name: 'Legs', items: [item('hip-thrust', 4), item('leg-press'), item('seated-leg-curl'), item('calf-raise-machine')] },
    { id: 'arms', name: 'Arms', items: [item('db-curl'), item('triceps-pushdown')] },
  ],
}, '2026-12-01T10:00:00Z');
const push = plan.sessions[0];
const planned = estimateMs(push.items, stats, exMap) / MIN;

test('ideas for supersets: valid, biggest saving first, none twice', () => {
  const ideas = pairIdeas(push.items, stats, exMap);
  assert.ok(ideas.length && ideas.every((p) => canPair(exMap.get(p.a), exMap.get(p.b))));
  const all = withPairs(push.items, stats, exMap, 0, newId);
  assert.equal(all.length, push.items.length);
  assert.ok(pairsOf(all).length >= 2);
  assert.deepEqual(withPairs(push.items, stats, exMap, 1e9, newId), push.items);
});

test('shorter: less today, moved to later sessions, nothing else changes', () => {
  const copy = structuredClone(plan);
  const target = Math.round(planned) - 25;
  const r = planStyle(plan, 'push', target, [], ctx, { supersets: false, newId });
  assert.deepEqual(plan, copy);
  assert.ok(r.minutes <= target + 5, `${r.minutes} > ${target}`);
  assert.ok(r.changes.every((c) => c.type === 'remove' || c.sets < c.from));
  assert.ok(r.later.length && r.later.every((c) => c.type === 'add' || c.sets > c.from));
  const mine = new Set(push.items.map((i) => i.exerciseId));
  assert.ok(r.later.every((c) => c.type !== 'add' || mine.has(c.exerciseId))); // moved, not invented
  assert.deepEqual(r.bySession.push, r.items);
  assert.ok(Object.keys(r.bySession).every((s) => plan.sessions.some((x) => x.id === s)));
  assert.equal(r.pairs.length, 0);
  const order = push.items.map((i) => i.exerciseId);
  const short = planStyle(plan, 'push', 45, [], ctx, { newId }).items.filter((i) => !i.supersetGroup).map((i) => order.indexOf(i.exerciseId));
  assert.deepEqual(short, [...short].sort((a, b) => a - b)); // still in the planned order
});

test('shorter with supersets: keeps more work', () => {
  const target = Math.round(planned) - 7;
  const r = planStyle(plan, 'push', target, [], ctx, { newId });
  const sets = (items) => items.reduce((t, i) => t + i.sets, 0);
  assert.ok(r.pairs.length > 0 && r.minutes <= target + 5);
  assert.ok(sets(r.items) >= sets(planStyle(plan, 'push', target, [], ctx, { supersets: false, newId }).items));
});

test('longer adds what is missing today only; as planned changes nothing; works without a goal', () => {
  const r = planStyle(plan, 'arms', 105, [], ctx, { newId });
  assert.ok(r.changes.length > 0 && r.later.length === 0 && r.minutes <= 107);
  assert.deepEqual(Object.keys(r.bySession), ['arms']);
  for (const m of [0, Math.round(planned)]) {
    const same = planStyle(plan, 'push', m, [], ctx, { newId });
    assert.deepEqual([same.items, same.bySession, same.changes], [push.items, {}, []]);
  }
  const free = { ...plan, goal: undefined, maxMinutes: undefined };
  assert.ok(planStyle(free, 'push', Math.round(planned) - 25, [], ctx, { newId }).minutes < planned - 15);
  assert.deepEqual(planStyle(free, 'arms', 105, [], ctx, { newId }).bySession, {}); // nothing is missing from the plan
  assert.equal(planStyle(withSkipped(plan, 'push', true), 'push', 60, [], ctx, { newId }), null);
});

test('making up for a skipped session never shortens sessions that were already long', () => {
  const tight = withSkipped({ ...plan, maxMinutes: 60 }, 'arms', true);
  const res = suggestForCycle(tight, [], ctx);
  assert.ok((res?.changes || []).every((c) => c.type !== 'remove' && !(c.type === 'sets' && c.sets < c.from)));
});
