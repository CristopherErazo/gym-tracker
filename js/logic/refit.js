// The rest of the current cycle in fewer sessions (or back in more), this cycle only.
// What matters most for the goal gets a place first; what doesn't fit in the time is left out and shown.
// Without a goal the order of the plan decides.
//   cycles[].fit = { items: the one-off adjustments before this, dropped: [sessionId] }   so it can be changed or undone at any time
import { REGION_IDS, muscleWeightsOf } from './muscles.js';
import { isCardio } from './cardio.js';
import { regionCoverage } from './coverage.js';
import { currentCycle, cycleStatus, cycleWorkouts, plannedCoverage } from './plans.js';
import { targetsOf } from './goals.js';
import { estimateMs } from './timing.js';
import { applyChanges } from './optimizer.js';
import { doneEarly, withoutEarly } from './early.js';
import { tidy } from './supersets.js';
import { LONG } from './styles.js';

const MIN = 60000;
const TOLERANCE = 5; // minutes over the limit that don't matter
const MAX_SETS = 5; // of one exercise in a session
const MIN_SETS = 2;
const CAP = 10; // sets for one muscle in a session, if there is another place

const sum = (list) => list.reduce((a, b) => a + b, 0);
const without = (list, ids) => (list || []).filter((x) => !ids.includes(x));

const withCycle = (plan, change) => ({ ...plan, cycles: plan.cycles.map((c, i) => (i < plan.cycles.length - 1 ? c : change(c))) });

// The plan as it would be without an earlier refit.
const beforeFit = (plan) => withCycle(plan, ({ fit, ...c }) => {
  if (!fit) return c;
  const { items, ...rest } = c;
  return { ...rest, skipped: without(c.skipped, fit.dropped), ...(Object.keys(fit.items || {}).length ? { items: fit.items } : {}) };
});

// { min, max } sessions to choose from and `now`, the number left at the moment; null when there is nothing to choose.
export function refitRange(plan, workouts) {
  if (!currentCycle(plan)) return null;
  const st = cycleStatus(plan, workouts);
  if (st.complete || st.rows.some((r) => r.state === 'active')) return null;
  const open = st.rows.filter((r) => r.state === 'todo' || r.state === 'skipped').length;
  const now = st.rows.filter((r) => r.state === 'todo').length;
  return open > 1 ? { min: 1, max: open, now } : null;
}

// { sessions: [{ id, items, minutes, before (minutes as planned), moved: [exerciseId] }], dropped: [sessionId],
//   left: [{ exerciseId, sets }] most important first, regions: [{ region, sets, min, priority }] that end short because of this,
//   back: skipped sessions that return, emptied: sessions with nothing left to do, early (see early.js), limit, goal: boolean }
export function refit(plan, n, workouts, { exMap, stats }) {
  const range = refitRange(plan, workouts);
  if (!range || n < range.min || n > range.max) return null;
  const original = beforeFit(plan);
  const early = doneEarly(original, workouts, exMap);
  const base = early.length ? withoutEarly(original, early, workouts, exMap) : original;
  const cycle = currentCycle(plan);
  const st = cycleStatus(base, workouts);
  const emptied = without(currentCycle(base).skipped, currentCycle(original).skipped || []); // everything in them is done already

  // Work that an earlier refit moved into sessions that are done by now.
  const credit = new Map();
  for (const r of st.rows.filter((x) => x.state === 'done')) {
    for (const i of cycle.fit ? cycle.items?.[r.session.id] || [] : []) {
      const was = (r.session.items || []).find((x) => x.exerciseId === i.exerciseId)?.sets || 0;
      if (i.sets > was) credit.set(i.exerciseId, (credit.get(i.exerciseId) || 0) + i.sets - was);
    }
  }
  const todo = st.rows.filter((r) => r.state === 'todo').map((r) => r.session.id);
  const back = st.rows.filter((r) => r.state === 'skipped' && !emptied.includes(r.session.id)).map((r) => r.session.id).slice(0, Math.max(0, n - todo.length));
  const open = st.rows.filter((r) => todo.includes(r.session.id) || back.includes(r.session.id)).map((r) => ({ id: r.session.id, items: r.session.items || [] }));
  for (const s of [...open].reverse()) {
    s.items = tidy(s.items.flatMap((i) => {
      const off = Math.min(credit.get(i.exerciseId) || 0, i.sets);
      if (!off) return [i];
      credit.set(i.exerciseId, credit.get(i.exerciseId) - off);
      return i.sets - off >= MIN_SETS ? [{ ...i, sets: i.sets - off }] : [];
    }));
  }

  const targets = targetsOf(plan);
  const weights = (id) => { const ex = exMap.get(id); return !ex || isCardio(ex) ? {} : muscleWeightsOf(ex); };
  const done = regionCoverage(cycleWorkouts(plan, workouts).flatMap((w) => w.sets || []), exMap);
  const have = Object.fromEntries(REGION_IDS.map((r) => [r, done[r].sets]));
  // How much a set of this exercise still helps the goal: fully up to the target, a little up to its upper end.
  const worth = (i, now = have) => sum(Object.entries(weights(i.exerciseId)).map(([r, w]) => {
    const t = targets[r];
    if (!t) return 0;
    const need = Math.min(w * i.sets, Math.max(0, t.min - now[r]));
    const extra = Math.min(w * i.sets - need, Math.max(0, t.max - Math.max(t.min, now[r])));
    return t.weight * (need + extra / 4);
  })) / i.sets;

  // Which sessions go: the least useful ones for the goal, else the last ones.
  const cut = Math.max(0, open.length - n);
  const useful = (s) => (targets ? sum(s.items.map((i) => worth(i) * i.sets)) : 0);
  const dropped = open.map((s, at) => ({ id: s.id, at, value: s.items.length ? useful(s) : -1 }))
    .sort((a, b) => a.value - b.value || b.at - a.at).slice(0, cut).map((x) => x.id);

  const limit = plan.maxMinutes || LONG;
  const minutes = (items) => estimateMs(tidy(items), stats, exMap) / MIN;
  const hosts = open.filter((s) => !dropped.includes(s.id)).map((s) => ({ id: s.id, plan: s.items, items: [], before: minutes(s.items), limit: Math.max(limit, minutes(s.items)) + TOLERANCE }));
  const queue = open.flatMap((s) => s.items.map((item) => ({ item, home: s.id })));
  const left = [];
  const asPlanned = plannedCoverage(open, exMap); // where every muscle would end if nothing were dropped
  const start = { ...have };

  const put = (h, item, sets) => {
    const there = h.items.find((i) => i.exerciseId === item.exerciseId);
    return there ? h.items.map((i) => (i === there ? { ...i, sets: i.sets + sets } : i)) : [...h.items, { ...item, sets }];
  };
  // How full a session gets for the muscles of this exercise, beyond the cap.
  const crowd = (h, item, sets) => {
    const cov = plannedCoverage([h], exMap);
    return sum(Object.entries(weights(item.exerciseId)).map(([r, w]) => Math.max(0, (cov[r]?.sets || 0) + w * sets - CAP)));
  };
  while (queue.length) {
    let k = 0;
    if (targets) queue.forEach((q, i) => { if (worth(q.item) > worth(queue[k].item) + 1e-9) k = i; });
    const [{ item, home }] = queue.splice(k, 1);
    let place = null;
    for (let sets = item.sets; !place && sets >= Math.min(MIN_SETS, item.sets); sets--) {
      const own = hosts.find((h) => h.id === home);
      const fits = (h) => ((h.items.find((i) => i.exerciseId === item.exerciseId)?.sets || 0) + sets <= Math.max(MAX_SETS, h.id === home ? item.sets : 0)) && minutes(put(h, item, sets)) <= h.limit;
      const options = (own && fits(own) ? [own] : hosts.filter((h) => h !== own && fits(h)))
        .map((h) => ({ h, crowd: crowd(h, item, sets), min: minutes(h.items) })).sort((a, b) => a.crowd - b.crowd || a.min - b.min);
      if (options[0]) place = { h: options[0].h, sets };
    }
    const placed = place?.sets || 0;
    if (place) {
      place.h.items = put(place.h, item, placed);
      for (const [r, w] of Object.entries(weights(item.exerciseId))) have[r] += w * placed;
    }
    if (item.sets > placed) {
      const same = left.find((x) => x.exerciseId === item.exerciseId);
      if (same) same.sets += item.sets - placed; else left.push({ exerciseId: item.exerciseId, sets: item.sets - placed });
    }
  }

  const sessions = hosts.map((h) => {
    const at = (i) => h.plan.findIndex((x) => x.exerciseId === i.exerciseId);
    const own = h.items.filter((i) => at(i) >= 0).sort((a, b) => at(a) - at(b));
    const moved = h.items.filter((i) => at(i) < 0);
    const items = applyChanges(h.id, own, moved.map((item) => ({ type: 'add', sessionId: h.id, exerciseId: item.exerciseId, item })), exMap);
    const more = own.filter((i) => i.sets > h.plan[at(i)].sets).map((i) => i.exerciseId);
    return { id: h.id, items, before: h.before, minutes: minutes(items), moved: [...moved.map((i) => i.exerciseId), ...more] };
  }).filter((s) => s.items.length);
  const gone = [...dropped, ...without(open.map((s) => s.id), [...dropped, ...sessions.map((s) => s.id)])];

  const planned = plannedCoverage(plan.sessions.filter((s) => !s.deleted), exMap);
  const regions = REGION_IDS.map((r) => ({ region: r, sets: have[r], min: targets ? targets[r]?.min ?? 0 : planned[r].sets, priority: targets?.[r]?.priority }))
    .filter((x) => x.min - x.sets >= 1 && start[x.region] + asPlanned[x.region].sets - x.sets >= 1);
  return { sessions, dropped: gone, back, emptied, early, left, regions, limit, goal: !!targets };
}

// The plan with that result, for this cycle only.
export function withRefit(plan, res, workouts) {
  const original = currentCycle(beforeFit(plan));
  const done = cycleStatus(plan, workouts).rows.filter((r) => r.state === 'done').map((r) => r.session.id);
  return withCycle(plan, ({ fit, items: now = {}, ...c }) => {
    const items = { ...original.items };
    for (const id of done) if (now[id]) items[id] = now[id]; // what was in them when they were done
    for (const s of res.sessions) {
      if (JSON.stringify(s.items) === JSON.stringify(plan.sessions.find((x) => x.id === s.id).items)) delete items[s.id]; else items[s.id] = s.items;
    }
    const gone = [...new Set([...res.dropped, ...res.emptied])];
    return {
      ...c,
      skipped: [...without(original.skipped, [...res.back, ...gone]), ...gone],
      ...(Object.keys(items).length ? { items } : {}),
      ...(gone.length ? { fit: { items: original.items || {}, dropped: gone } } : {}),
    };
  });
}
