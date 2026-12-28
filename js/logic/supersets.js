// Supersets: two exercises done in turns, with the rest only after both.
// Session items and workout entries carry an optional `supersetGroup`; the two with the same value belong together.
// An exercise whose partner is gone counts as a normal one.
import { REGION_IDS, muscleWeightsOf } from './muscles.js';
import { isCardio } from './cardio.js';

// [[first, second], …] in list order.
export function pairsOf(items) {
  const groups = new Map();
  for (const i of items || []) if (i.supersetGroup) groups.set(i.supersetGroup, [...(groups.get(i.supersetGroup) || []), i]);
  return [...groups.values()].filter((g) => g.length === 2);
}

export const partnerOf = (items, exerciseId) => pairsOf(items).find((p) => p.some((i) => i.exerciseId === exerciseId))
  ?.find((i) => i.exerciseId !== exerciseId) || null;

const without = ({ supersetGroup, ...item }) => item;

// Partners stand next to each other (the second follows the first), and groups without a partner are dropped.
export function tidy(items) {
  if (!(items || []).some((i) => i.supersetGroup)) return items || [];
  const pairs = pairsOf(items);
  return items.flatMap((i) => {
    const p = pairs.find((x) => x.includes(i));
    return !p ? [without(i)] : p[0] === i ? p : [];
  });
}

export const pairUp = (items, a, b, group) => tidy(items.map((i) => ([a, b].includes(i.exerciseId) ? { ...i, supersetGroup: group } : i)));

export function unpair(items, exerciseId) {
  const group = items.find((i) => i.exerciseId === exerciseId)?.supersetGroup;
  return items.map((i) => (group && i.supersetGroup === group ? without(i) : i));
}

// Only exercises that don't share muscles, so one rests while the other works. A little help on both sides (½ × ¼) is fine.
export function canPair(a, b) {
  if (!a || !b || a.id === b.id || isCardio(a) || isCardio(b)) return false;
  const [x, y] = [muscleWeightsOf(a), muscleWeightsOf(b)];
  if (!Object.keys(x).length || !Object.keys(y).length) return false;
  return REGION_IDS.reduce((t, r) => t + (x[r] || 0) * (y[r] || 0), 0) <= 0.125;
}

// After a set: go to the partner? rest first?  own / partner = { done, target } working sets, the new set included.
export function afterSet(own, partner) {
  const [ownLeft, partnerLeft] = [own.done < own.target, partner.done < partner.target];
  if (partnerLeft) return { go: true, rest: partner.done >= own.done }; // rest once both have done the round
  return { go: false, rest: ownLeft };
}

// One place up (-1) or down (1). A superset moves as one.
export function moveItem(items, exerciseId, dir) {
  const units = [];
  for (const i of tidy(items)) {
    const last = units[units.length - 1];
    if (i.supersetGroup && last?.[0].supersetGroup === i.supersetGroup) last.push(i); else units.push([i]);
  }
  const at = units.findIndex((u) => u.some((i) => i.exerciseId === exerciseId));
  const to = at + dir;
  if (at < 0 || to < 0 || to >= units.length) return items;
  [units[at], units[to]] = [units[to], units[at]];
  return units.flat();
}
