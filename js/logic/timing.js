// How long sessions take, measured from the user's own workouts. Calculated, never stored.
// Averages, not medians: a session is a sum of many steps, and medians leave out the occasional long one, so the sum comes out short.
// A set's `at` is the moment it was saved, so the time up to the first set already includes doing that set.
import { isCardio } from './cardio.js';
import { pairsOf } from './supersets.js';
import { toMs } from './time.js';

const MIN = 60000;
const MAX = { gap: 15 * MIN, move: 30 * MIN, lead: 45 * MIN, tail: 30 * MIN }; // longer = a pause or a forgotten timer
const NEEDED = { gap: 6, own: 3, move: 4, ends: 2, hop: 4 }; // samples before a measured value replaces the default
const CARDIO_SEC = 600;
const HOP = 75000; // superset: over to the partner and do its set, without a rest
const ADDED_LATER = MIN; // sets added to a past workout get exactly one minute (see logSet): not a real gap

export const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

// All in ms: gapOf(exId) between two sets, move = from one exercise to the next, lead = start → first set, tail = last set → end,
// hop = from the first exercise of a superset to the second.
export function timingStats(workouts, exMap, { restSec = 90 } = {}) {
  const gaps = []; const own = new Map(); const moves = []; const hops = []; const leads = []; const tails = []; const cardio = new Map();
  const push = (map, k, v) => map.set(k, [...(map.get(k) || []), v]);
  for (const w of workouts) {
    if (w.deleted || !w.end) continue;
    const work = (w.sets || []).filter((s) => !s.warmup && Number.isFinite(toMs(s.at))).sort((a, b) => toMs(a.at) - toMs(b.at));
    const pairs = pairsOf(w.exercises).map((p) => p.map((e) => e.exerciseId));
    const isC = (s) => isCardio(exMap.get(s.exerciseId));
    for (const s of work) if (isC(s) && s.sec > 0) push(cardio, s.exerciseId, s.sec);
    const lifts = work.filter((s) => !isC(s));
    if (!lifts.length) continue;
    const cardioMs = (from, to) => work.filter((s) => isC(s) && toMs(s.at) >= from && toMs(s.at) <= to).reduce((t, s) => t + (s.sec || 0) * 1000, 0);
    for (let i = 1; i < lifts.length; i++) {
      const [a, b] = [toMs(lifts[i - 1].at), toMs(lifts[i].at)];
      const ms = b - a;
      if (ms <= 0 || ms === ADDED_LATER || cardioMs(a, b)) continue;
      const pair = pairs.find((p) => p.includes(lifts[i].exerciseId) && p.includes(lifts[i - 1].exerciseId));
      if (pair && lifts[i].exerciseId !== lifts[i - 1].exerciseId) {
        // In a superset: over to the second one, then a rest and back to the first. Neither is a change of exercise.
        if (ms > MAX.gap) continue;
        if (lifts[i].exerciseId === pair[1]) hops.push(ms); else { gaps.push(ms); push(own, lifts[i].exerciseId, ms); }
      } else if (lifts[i].exerciseId === lifts[i - 1].exerciseId) {
        if (ms <= MAX.gap) { gaps.push(ms); push(own, lifts[i].exerciseId, ms); }
      } else if (ms <= MAX.move) moves.push(ms);
    }
    const [start, first, last, end] = [toMs(w.start), toMs(lifts[0].at), toMs(lifts[lifts.length - 1].at), toMs(w.end)];
    const lead = first - start - cardioMs(start, first);
    const tail = end - last - cardioMs(last, end);
    if (lead >= 0 && lead <= MAX.lead) leads.push(lead);
    if (tail >= 0 && tail <= MAX.tail) tails.push(tail);
  }
  const pick = (list, need, fallback) => (list.length >= need ? average(list) : fallback);
  const gap = pick(gaps, NEEDED.gap, restSec * 1000 + 45000);
  return {
    gap,
    gapOf: (exId) => pick(own.get(exId) || [], NEEDED.own, gap),
    move: pick(moves, NEEDED.move, restSec * 1000 + 2 * MIN),
    hop: pick(hops, NEEDED.hop, HOP),
    lead: pick(leads, NEEDED.ends, 8 * MIN),
    tail: pick(tails, NEEDED.ends, 3 * MIN),
    cardioMs: (exId) => (average(cardio.get(exId) || []) ?? CARDIO_SEC) * 1000,
    measured: gaps.length >= NEEDED.gap && moves.length >= NEEDED.move, // false = mostly defaults
  };
}

// A superset saves the rests of the second exercise. Setting it up still takes its time, so that isn't counted as saved.
export const supersetSaving = (a, b, stats) => Math.max(0, Math.min(a.sets, b.sets) - 1) * Math.max(0, stats.gapOf(b.exerciseId) - stats.hop);

// Whole session in ms, for items { exerciseId, sets }.
export function estimateMs(items, stats, exMap) {
  const known = (items || []).filter((i) => exMap.has(i.exerciseId) && i.sets > 0);
  if (!known.length) return 0;
  const lifts = known.filter((i) => !isCardio(exMap.get(i.exerciseId)));
  const cardio = known.filter((i) => isCardio(exMap.get(i.exerciseId)));
  return stats.lead + stats.tail
    + cardio.reduce((t, i) => t + stats.cardioMs(i.exerciseId), 0)
    + lifts.reduce((t, i) => t + (i.sets - 1) * stats.gapOf(i.exerciseId), 0)
    + Math.max(0, lifts.length - 1) * stats.move
    - pairsOf(lifts).reduce((t, [a, b]) => t + supersetSaving(a, b, stats), 0);
}

// Time left in a running workout, for rows { exerciseId, target, done, supersetGroup? }.
export function remainingMs(rows, stats, exMap, elapsedMs = 0) {
  let started = rows.some((r) => r.done > 0);
  let t = 0;
  for (const r of rows) {
    const left = r.target - r.done;
    if (left <= 0) continue;
    if (isCardio(exMap.get(r.exerciseId))) { t += stats.cardioMs(r.exerciseId); continue; }
    if (r.done) t += left * stats.gapOf(r.exerciseId);
    else {
      t += (started ? stats.move : Math.max(stats.gap, stats.lead - elapsedMs)) + (left - 1) * stats.gapOf(r.exerciseId);
      started = true;
    }
  }
  for (const [a, b] of pairsOf(rows)) {
    const rounds = Math.min(a.target - a.done, b.target - b.done) - (a.done || b.done ? 0 : 1);
    t -= Math.max(0, rounds) * Math.max(0, stats.gapOf(b.exerciseId) - stats.hop);
  }
  return t ? t + stats.tail : 0;
}

// "~65 min", "~1 h 20": rounded to 5 minutes, because it is an estimate.
export function estimateText(ms) {
  if (!(ms > 0)) return '';
  const min = Math.max(5, Math.round(ms / MIN / 5) * 5);
  return min < 100 ? `~${min} min` : `~${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}
