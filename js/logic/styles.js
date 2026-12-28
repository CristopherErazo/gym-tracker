// A session in less or more time than planned, this time only. Pure; nothing here is stored.
import { canPair, pairUp, pairsOf, partnerOf, tidy } from './supersets.js';
import { estimateMs, supersetSaving } from './timing.js';
import { cycleState, optimize } from './optimizer.js';
import { targetsOf } from './goals.js';

export const SHORT = 75; // minutes, from the user's own habits
export const LONG = 105;
export const TODAY_OPTIONS = [45, 60, SHORT, 90, LONG];
const MIN = 60000;
const CLOSE = 5; // this close to the planned time there is nothing to change
const MAX_CHANGES = 14; // today and the later sessions together

// Possible supersets of a session, biggest saving first: [{ a, b, ms }] with exercise ids, a before b.
export function pairIdeas(items, stats, exMap) {
  const out = [];
  items.forEach((a, i) => items.slice(i + 1).forEach((b, k) => {
    const [x, y] = [exMap.get(a.exerciseId), exMap.get(b.exerciseId)];
    if (!canPair(x, y) || partnerOf(items, a.exerciseId) || partnerOf(items, b.exerciseId)) return;
    if (x.mechanic === 'compound' && y.mechanic === 'compound') return; // two heavy ones in a row: possible by hand, not proposed
    const ms = supersetSaving(a, b, stats);
    // Two machines are hard to keep free in a busy gym, and neighbours in the list are likely to stay as they were.
    const rank = ms - (x.type === 'machine' && y.type === 'machine' ? 1.5 * MIN : 0) - k * 0.2 * MIN;
    if (ms >= MIN) out.push({ a: a.exerciseId, b: b.exerciseId, ms, rank });
  }));
  return out.sort((p, q) => q.rank - p.rank);
}

// Adds supersets until the session fits (or nothing is left to pair).
export function withPairs(items, stats, exMap, maxMs, newId) {
  let out = items;
  while (estimateMs(out, stats, exMap) > maxMs) {
    const [best] = pairIdeas(out, stats, exMap);
    if (!best) break;
    out = pairUp(out, best.a, best.b, newId());
  }
  return out;
}

// The session in `minutes` (0 = as planned): shorter → supersets first, then fewer sets; what goes moves to the later sessions of the cycle.
// Longer → adds what the cycle is still short of. `plan` must have a cycle that isn't complete.
// Returns { items, minutes, planned, changes, later, pairs, bySession, lost: [{ region, sets }] }.
export function planStyle(plan, sessionId, minutes, workouts, ctx, { supersets = true, newId } = {}) {
  const { exMap, stats } = ctx;
  const st = cycleState(plan, workouts, exMap);
  const session = st.todo.find((s) => s.id === sessionId);
  if (!session) return null;
  const minutesOf = (items) => estimateMs(items, stats, exMap) / MIN;
  const planned = minutesOf(session.items);
  const shorter = minutes < planned;
  const same = { items: session.items, minutes: planned, planned, changes: [], later: [], pairs: [], bySession: {}, lost: [] };
  if (!minutes || Math.abs(minutes - planned) <= CLOSE) return same;

  const targets = targetsOf(plan);
  const need = {};
  for (const [r, sets] of Object.entries(st.planned)) {
    const t = targets ? targets[r] : st.main.has(r) && { min: sets, max: sets, weight: 1 };
    if (!t) continue;
    const end = st.done[r] + st.ahead[r];
    // Shorter: keep what the cycle was going to reach. Longer: also what it was never going to reach.
    need[r] = { ...t, min: shorter ? Math.min(end, targets ? Math.min(sets, t.max) : sets) : t.min, max: Math.max(t.max, end) };
  }

  const start = shorter && supersets ? withPairs(session.items, stats, exMap, minutes * MIN, newId) : session.items;
  const limit = plan.maxMinutes || LONG;
  const res = optimize({
    ...ctx,
    sessions: st.todo.map((s) => (s.id === sessionId
      ? { ...s, items: start, maxMinutes: minutes, tolerance: 2, minuteCost: 4, moves: shorter ? 'less' : 'more' }
      : { ...s, maxMinutes: Math.max(limit, minutesOf(s.items)), moves: shorter ? 'more' : 'none' })),
    targets: need, base: st.done, spread: false, maxChanges: shorter ? MAX_CHANGES : 4,
    only: shorter ? new Set(session.items.map((i) => i.exerciseId)) : null, // later sessions get what was dropped, nothing new
  });
  const itemsOf = (id) => res.sessions.find((s) => s.id === id).items;
  const later = res.changes.filter((c) => c.sessionId !== sessionId);
  const changes = res.changes.filter((c) => c.sessionId === sessionId);
  // Back in the planned order: a dropped exercise may have pulled its partner forward.
  const place = (i) => { const k = session.items.findIndex((x) => x.exerciseId === i.exerciseId); return k < 0 ? Infinity : k; };
  const items = shorter ? tidy([...itemsOf(sessionId)].sort((a, b) => place(a) - place(b))) : itemsOf(sessionId);
  const had = new Set(pairsOf(session.items).map(([a]) => a.supersetGroup));
  const pairs = pairsOf(items).filter(([a]) => !had.has(a.supersetGroup));
  const bySession = Object.fromEntries([...new Set(later.map((c) => c.sessionId))].map((id) => [id, itemsOf(id)]));
  return {
    items, planned, minutes: minutesOf(items),
    changes, later, pairs,
    bySession: changes.length || pairs.length ? { [sessionId]: items, ...bySession } : bySession,
    lost: shorter ? Object.entries(need).map(([region, t]) => ({ region, sets: t.min - res.after[region] })).filter((x) => x.sets >= 1.5) : [],
  };
}
