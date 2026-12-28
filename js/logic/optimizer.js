// Suggests the smallest set of changes that brings a cycle closer to its targets. Pure and deterministic; nothing here is stored.
// Hill climbing: try every single step (± a set, add, remove, replace), keep the best one, repeat. Every change against the
// current plan has a cost, so few changes win and a good plan gets no suggestions.
import { REGION_IDS, hasWeights, muscleWeightsOf, regionLabel } from './muscles.js';
import { isCardio } from './cardio.js';
import { estimateMs } from './timing.js';
import { itemFor, similarity, liveSessions, plannedCoverage, cycleStatus, cycleWorkouts } from './plans.js';
import { regionCoverage } from './coverage.js';
import { targetsOf } from './goals.js';
import { tidy } from './supersets.js';

export const NEW_SETS = 3; // a new exercise starts here
const SETS = { min: 2, max: 5 };
const TIME_TOLERANCE = 5; // minutes over the limit that don't matter
const TRAINED = 1.5; // sets in a session from which a muscle counts as trained in it (a little help, ¼, doesn't count)
const HEAVY = 6; // sets in a session from which the next session should leave the muscle alone
const SESSION_CAP = 10; // more sets than this for one muscle in one session add little
const SIMILAR = 0.9; // same movement and at least this similar = doing the same thing twice
const REPLACES = 0.6; // less similar than this is not a replacement but one exercise less and another one more
const COST = {
  over: 0.07, once: 3, cap: 0.4, backToBack: 1.5, minute: 1.5, similar: 2, // problems in the plan
  sets: 0.9, perSet: 0.3, add: 2.5, remove: 3, removeCompound: 2, lessFocus: 4, swap: 3, different: 3, never: 1.5, misfit: 3, oneSide: 0.3, // changes to it
};

const sum = (list) => list.reduce((a, b) => a + b, 0);

/* ---------- Changes: { type: 'sets'|'add'|'remove'|'swap', sessionId, exerciseId, sets, from?, item? } ---------- */
// sets: exerciseId goes from `from` to `sets` sets.  swap: exerciseId is replaced by `item`.  add: exerciseId = item.exerciseId.

export const changeKey = (c) => [c.type, c.sessionId, c.exerciseId, c.item?.exerciseId || c.sets].join('|');

// Compound exercises go after the last compound one, the rest at the end.
function insertItem(items, item, exMap) {
  const compound = (i) => exMap.get(i.exerciseId)?.mechanic === 'compound';
  const at = compound(item) ? items.findLastIndex(compound) + 1 : items.length;
  return [...items.slice(0, at), item, ...items.slice(at)];
}

// The items of one session after some changes. Changes that no longer fit (exercise gone, already there) do nothing.
export function applyChanges(sessionId, items, changes, exMap) {
  let out = [...(items || [])];
  const has = (id) => out.some((i) => i.exerciseId === id);
  for (const c of changes.filter((x) => x.sessionId === sessionId)) {
    if (c.type === 'sets') out = out.map((i) => (i.exerciseId === c.exerciseId ? { ...i, sets: c.sets } : i));
    if (c.type === 'remove') out = out.filter((i) => i.exerciseId !== c.exerciseId);
    if (c.type === 'swap' && !has(c.item.exerciseId)) out = out.map((i) => (i.exerciseId === c.exerciseId ? { ...c.item } : i));
    if (c.type === 'add' && !has(c.exerciseId)) out = insertItem(out, { ...c.item }, exMap);
  }
  return tidy(out);
}

/* ---------- The search ---------- */

// sessions: [{ id, items, maxMinutes?, tolerance?, minuteCost?, moves? }], in order. moves: 'less', 'more' or 'none' limits what may change.
// only: exercises that may be added (default: any).
//  targets: { region: { min, max, weight } }.  base: { region: sets } already done.
// spread: ask for each muscle in two sessions, and no hard work for the same muscle in neighbouring sessions.
// Returns { changes: [{ …change, reasons }], sessions, before, after } with before/after = { region: sets }.
export function optimize({
  sessions, targets, exMap, stats, settings = {}, doneIds = new Set(), maxMinutes = 0, base = {}, spread = true, maxChanges = 8, only = null,
}) {
  const regions = REGION_IDS.filter((r) => targets[r]);
  const cached = (fn) => { const m = new Map(); return (k) => { if (!m.has(k)) m.set(k, fn(k)); return m.get(k); }; };
  const time = { ...stats, gapOf: cached(stats.gapOf), cardioMs: cached(stats.cardioMs) };
  const weights = cached((id) => { const ex = exMap.get(id); return !ex || isCardio(ex) ? {} : muscleWeightsOf(ex); });
  const alike = cached((pair) => similarity(...pair.split('|').map(weights)));
  const sameMove = (a, b) => alike(`${a}|${b}`) > SIMILAR && exMap.get(a).pattern === exMap.get(b).pattern;
  // Exercises for a main goal muscle are the last ones to go.
  const focus = cached((id) => Math.max(0, ...regions.filter((r) => targets[r].priority === 'focus').map((r) => weights(id)[r] || 0)));
  const equipment = settings.availableEquipment;
  const used = new Map(sessions.flatMap((s) => (s.items || []).map((i) => [i.exerciseId, i])));
  const pool = [...exMap.values()].filter((e) => !e.archived && !e.deleted && (only ? only.has(e.id) : !e.noSuggest) && !isCardio(e)
    && (e.source === 'library' || hasWeights(e)) && regions.some((r) => weights(e.id)[r])
    && (!equipment || equipment.includes(e.type))).map((e) => e.id).sort();
  const newItem = (id) => {
    const { repMin, repMax } = used.get(id) || {};
    return { ...itemFor(exMap.get(id), settings), ...(repMin ? { repMin, repMax } : {}), sets: NEW_SETS };
  };
  const vectorOf = (items) => {
    const v = Object.fromEntries(REGION_IDS.map((r) => [r, 0]));
    for (const i of items) for (const [r, w] of Object.entries(weights(i.exerciseId))) if (r in v) v[r] += w * i.sets;
    return v;
  };
  const start = sessions.map((s) => {
    const items = s.items || [];
    const v = vectorOf(items);
    // How well a new exercise fits what the session already trains (legs stay with legs).
    return { ...s, items, limit: s.maxMinutes ?? maxMinutes, late: s.minuteCost ?? COST.minute, fit: cached((id) => (items.length ? similarity(v, weights(id)) : 1)) };
  });

  // Changes of one session against the original. Something that left and something that came make a replacement.
  const diff = (s, items) => {
    const now = new Map(items.map((i) => [i.exerciseId, i]));
    const old = new Map(s.items.map((i) => [i.exerciseId, i]));
    const out = [];
    const gone = s.items.filter((i) => !now.has(i.exerciseId));
    for (const i of items) {
      const was = old.get(i.exerciseId);
      if (was && was.sets !== i.sets) out.push({ type: 'sets', sessionId: s.id, exerciseId: i.exerciseId, from: was.sets, sets: i.sets });
      if (was) continue;
      const match = gone.map((g) => alike(`${g.exerciseId}|${i.exerciseId}`));
      const k = match.indexOf(Math.max(...match));
      if (!(match[k] >= REPLACES)) { out.push({ type: 'add', sessionId: s.id, exerciseId: i.exerciseId, sets: i.sets, item: i }); continue; }
      const [g] = gone.splice(k, 1);
      out.push({ type: 'swap', sessionId: s.id, exerciseId: g.exerciseId, from: g.sets, sets: i.sets, item: i });
    }
    return [...out, ...gone.map((g) => ({ type: 'remove', sessionId: s.id, exerciseId: g.exerciseId, from: g.sets, sets: 0 }))];
  };
  const costOf = (s, c) => {
    // Less of an exercise for a main goal muscle costs more, in proportion to the sets that go.
    const loss = COST.lessFocus * focus(c.exerciseId);
    if (c.type === 'sets') return COST.sets + COST.perSet * Math.abs(c.sets - c.from) + loss * Math.max(0, 1 - c.sets / c.from);
    if (c.type === 'remove') return COST.remove + (exMap.get(c.exerciseId)?.mechanic === 'compound' ? COST.removeCompound : 0) + loss;
    return (doneIds.has(c.item.exerciseId) ? 0 : COST.never) + (exMap.get(c.item.exerciseId).unilateral ? COST.oneSide : 0) // one side at a time takes longer
      + (c.type === 'add' ? COST.add + COST.misfit * (1 - s.fit(c.item.exerciseId))
      : COST.swap + COST.different * (1 - alike(`${c.exerciseId}|${c.item.exerciseId}`)) + Math.max(0, loss - COST.lessFocus * focus(c.item.exerciseId)));
  };

  // Everything about one session that doesn't depend on the others. Problems are kept apart, to explain the changes.
  const part = (n, items) => {
    const s = start[n];
    const v = vectorOf(items);
    const minutes = estimateMs(items, time, exMap) / 60000;
    const ids = items.map((i) => i.exerciseId).filter((id) => Object.keys(weights(id)).length);
    let similar = 0;
    for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) if (sameMove(ids[a], ids[b])) similar++;
    const changes = diff(s, items);
    return {
      items, v, minutes, changes, similar, cost: sum(changes.map((c) => costOf(s, c))),
      main: Object.fromEntries(regions.map((r) => [r, sum(items.map((i) => (weights(i.exerciseId)[r] >= 0.5 ? weights(i.exerciseId)[r] * i.sets : 0)))])),
      late: s.limit ? s.late * Math.max(0, minutes - s.limit - (s.tolerance ?? TIME_TOLERANCE)) : 0,
      cap: sum(regions.map((r) => Math.max(0, v[r] - SESSION_CAP) ** 2)),
    };
  };

  const totalsOf = (parts) => Object.fromEntries(REGION_IDS.map((r) => [r, (base[r] || 0) + sum(parts.map((p) => p.v[r]))]));
  const neighbours = neighbourPairs(sessions.length);
  const problems = (parts) => {
    const total = totalsOf(parts);
    const out = { short: {}, over: {}, once: {}, heavy: {} };
    for (const r of regions) {
      const { min, max, weight } = targets[r];
      out.short[r] = weight * Math.max(0, min - total[r]) ** 2;
      out.over[r] = COST.over * Math.max(0, total[r] - max) ** 2;
      if (!spread) continue;
      const times = parts.filter((p) => p.main[r] >= TRAINED).length;
      out.once[r] = parts.length > 1 && total[r] > 0 && times < 2 ? COST.once * weight : 0;
      out.heavy[r] = COST.backToBack * neighbours.filter(([a, b]) => parts[a].v[r] >= HEAVY && parts[b].v[r] >= HEAVY).length;
    }
    return out;
  };
  const score = (parts) => {
    const p = problems(parts);
    return sum(Object.values(p).flatMap((x) => Object.values(x)))
      + sum(parts.map((x) => x.cost + x.late + COST.cap * x.cap + COST.similar * x.similar));
  };

  // Every single step from here, as [session number, new items].
  const steps = function* steps(parts) {
    for (let n = 0; n < parts.length; n++) {
      const { items, changes } = parts[n];
      const s = start[n];
      if (s.moves === 'none') continue;
      const old = new Map(s.items.map((i) => [i.exerciseId, i]));
      const inside = new Set(items.map((i) => i.exerciseId));
      for (const c of changes) yield [n, applyChanges(s.id, s.items, changes.filter((x) => x !== c), exMap)]; // undo one change
      for (let k = 0; k < items.length; k++) {
        const i = items[k];
        const ex = exMap.get(i.exerciseId);
        if (!ex || isCardio(ex) || !old.has(i.exerciseId)) continue;
        for (const d of [1, -1, 2, -2]) {
          const sets = i.sets + d;
          if (s.moves === (d > 0 ? 'less' : 'more')) continue;
          if (d > 0 ? sets <= SETS.max : sets >= SETS.min) yield [n, items.with(k, { ...i, sets })];
        }
        if (s.moves !== 'more') yield [n, items.filter((_, x) => x !== k)];
        if (s.moves) continue;
        for (const id of pool) if (!inside.has(id) && !old.has(id) && alike(`${i.exerciseId}|${id}`) >= REPLACES) yield [n, items.with(k, newItem(id))];
      }
      if (s.moves === 'less') continue;
      for (const id of pool) if (!inside.has(id) && !old.has(id)) yield [n, [...items, newItem(id)]];
    }
  };

  let parts = start.map((s, n) => part(n, s.items));
  let best = score(parts);
  for (let round = 0; round < maxChanges * 4; round++) {
    let next = null;
    for (const [n, items] of steps(parts)) {
      const tried = parts.with(n, part(n, items));
      if (sum(tried.map((p) => p.changes.length)) > maxChanges) continue;
      const value = score(tried);
      if (value < best - 1e-6) { best = value; next = tried; }
    }
    if (!next) break;
    parts = next;
  }

  // Why: what gets worse when this one change is left out.
  const before = start.map((s, n) => part(n, s.items));
  const now = totalsOf(before);
  const reasonsFor = (n, c) => {
    const without = parts.with(n, part(n, applyChanges(c.sessionId, start[n].items, parts[n].changes.filter((x) => x !== c), exMap)));
    const [a, b] = [problems(without), problems(parts)];
    const [ta, tb] = [totalsOf(without), totalsOf(parts)];
    const out = [];
    const push = (gain, reason) => { if (gain > 0.1) out.push({ gain, ...reason }); };
    for (const r of regions) {
      const row = { region: r, now: now[r], min: targets[r].min, max: targets[r].max };
      push(a.short[r] - b.short[r], { type: 'short', ...row, by: tb[r] - ta[r] });
      push(a.over[r] - b.over[r], { type: 'over', ...row, by: ta[r] - tb[r] });
      push((a.once[r] || 0) - (b.once[r] || 0), { type: 'once', region: r });
      push((a.heavy[r] || 0) - (b.heavy[r] || 0), { type: 'heavy', region: r });
    }
    const [pa, pb] = [without[n], parts[n]];
    push(pa.late - pb.late, { type: 'time', by: Math.round(pa.minutes - pb.minutes), max: start[n].limit });
    push(COST.cap * (pa.cap - pb.cap), { type: 'cap' });
    push(COST.similar * (pa.similar - pb.similar), { type: 'similar' });
    out.sort((x, y) => y.gain - x.gain);
    return out.filter((x) => x.gain > out[0].gain / 5).slice(0, 3); // side effects are not reasons
  };
  const changes = parts.flatMap((p, n) => p.changes.map((c) => ({ ...c, reasons: reasonsFor(n, c) })));
  return { changes, before: now, after: totalsOf(parts), sessions: start.map((s) => ({ id: s.id, items: applyChanges(s.id, s.items, changes, exMap) })) };
}

// Pairs of sessions that follow each other; the last one is followed by the first of the next cycle.
function neighbourPairs(n) {
  if (n < 2) return [];
  return Array.from({ length: n === 2 ? 1 : n }, (_, i) => [i, (i + 1) % n]);
}

/* ---------- Two uses ---------- */

const setsOf = (coverage) => Object.fromEntries(Object.entries(coverage).map(([r, c]) => [r, c.sets]));

// (a) Improve the cycle for good.
export function suggestForPlan(plan, ctx) {
  const targets = targetsOf(plan);
  if (!targets) return null;
  return optimize({ ...ctx, sessions: liveSessions(plan), targets, maxMinutes: plan.maxMinutes });
}

// The current cycle: sessions still to do, and sets per muscle that are planned, done and ahead in those sessions.
// main: muscles that some planned exercise is really for (not just helping).
export function cycleState(plan, workouts, exMap) {
  const status = cycleStatus(plan, workouts);
  const todo = status.rows.filter((r) => r.state === 'todo' && r.session.items?.length).map((r) => r.session);
  const sessions = liveSessions(plan);
  const main = new Set(sessions.flatMap((s) => s.items || []).flatMap((i) => Object.entries(muscleWeightsOf(exMap.get(i.exerciseId))).filter(([, w]) => w === 1).map(([r]) => r)));
  return {
    status, todo, main,
    planned: setsOf(plannedCoverage(sessions, exMap)),
    done: setsOf(regionCoverage(cycleWorkouts(plan, workouts).flatMap((w) => w.sets || []), exMap)),
    ahead: setsOf(plannedCoverage(todo, exMap)),
  };
}

// Where the current cycle will end, compared with what was planned (or the target, when the plan has more than needed).
// null when there is nothing to compare or to adjust: no goal, a workout in progress, no sessions left.
export const SLACK = 1; // sets that may be missing before it is worth a message
export function cycleForecast(plan, workouts, exMap) {
  const targets = targetsOf(plan);
  if (!targets) return null;
  const { status, todo, planned, done, ahead } = cycleState(plan, workouts, exMap);
  if (!todo.length || status.rows.some((r) => r.state === 'active') || !(status.done + status.skipped)) return null;
  const need = {};
  const short = [];
  for (const [r, t] of Object.entries(targets)) {
    const end = done[r] + ahead[r];
    need[r] = { ...t, min: Math.min(t.min, planned[r]), max: Math.max(t.max, end) }; // making up for lost sets, not trimming the rest
    const sets = need[r].min - end;
    if (sets > SLACK) short.push({ region: r, sets });
  }
  return { todo, done, need, short: short.sort((a, b) => b.sets - a.sets) };
}

// (b) Make up for skipped or changed work in the sessions that are left, this time only.
export function suggestForCycle(plan, workouts, ctx) {
  const f = cycleForecast(plan, workouts, ctx.exMap);
  if (!f?.short.length) return null;
  // Sessions that are already over the limit stay as they are.
  const sessions = f.todo.map((s) => ({ ...s, maxMinutes: plan.maxMinutes && Math.max(plan.maxMinutes, estimateMs(s.items, ctx.stats, ctx.exMap) / 60000) }));
  return optimize({ ...ctx, sessions, targets: f.need, base: f.done, spread: false, maxChanges: 4 });
}

/* ---------- Words ---------- */

// Less than one set below the target is close enough.
export const isShort = (sets, target) => target.min - sets >= 1;

export const setsText = (n) => `${Math.round(n * 10) / 10}`;

// once: about the current cycle only, where `now` is how it would end.
export function reasonText(r, { once = false } = {}) {
  const muscle = r.region && regionLabel(r.region);
  switch (r.type) {
    case 'short': return once ? `${muscle} +${setsText(r.by)} (would end at ${setsText(r.now)} of ${setsText(r.min)})` : `${muscle} +${setsText(r.by)} (now ${setsText(r.now)}, target ${r.min}–${r.max})`;
    case 'over': return `${muscle} −${setsText(r.by)} (now ${setsText(r.now)}, ${r.max} is enough)`;
    case 'once': return `${muscle} in two sessions instead of one`;
    case 'heavy': return `${muscle} gets more rest between sessions`;
    case 'time': return `Saves about ${r.by} min (your limit is ${r.max})`;
    case 'cap': return 'Not too many sets for one muscle in a session';
    case 'similar': return 'Two exercises here do almost the same';
    default: return '';
  }
}
