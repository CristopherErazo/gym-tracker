// Muscle list v2: finer regions, each with one of the 13 original groups as its parent.
// `exercise.muscleWeights` = { region: 1 | 0.5 | 0.25 } is optional; exercises without it fall back to their groups.
// `primaryMuscles` / `secondaryMuscles` keep their meaning (13 groups) and are derived from the weights when those are edited.
import { MUSCLES } from './constants.js';

export const REGIONS = [
  { id: 'chest', label: 'Chest', group: 'chest' },
  { id: 'front_delts', label: 'Front delts', group: 'shoulders' },
  { id: 'side_delts', label: 'Side delts', group: 'shoulders' },
  { id: 'rear_delts', label: 'Rear delts', group: 'shoulders' },
  { id: 'upper_traps', label: 'Upper traps', group: 'upper_back' },
  { id: 'mid_back', label: 'Mid back', group: 'upper_back' }, // rhomboids, middle and lower traps
  { id: 'lats', label: 'Lats', group: 'lats' },
  { id: 'lower_back', label: 'Lower back', group: 'lower_back' },
  { id: 'biceps', label: 'Biceps', group: 'biceps' },
  { id: 'triceps', label: 'Triceps', group: 'triceps' },
  { id: 'forearms', label: 'Forearms', group: 'forearms' },
  { id: 'abs', label: 'Abs', group: 'core' },
  { id: 'obliques', label: 'Obliques', group: 'core' },
  { id: 'glutes', label: 'Glutes', group: 'glutes' },
  { id: 'abductors', label: 'Abductors', group: 'glutes' }, // side of the hip (glute medius)
  { id: 'adductors', label: 'Adductors', group: 'quads' }, // same parent as the free-exercise-db mapping in DECISIONS.md
  { id: 'quads', label: 'Quads', group: 'quads' },
  { id: 'hamstrings', label: 'Hamstrings', group: 'hamstrings' },
  { id: 'calves', label: 'Calves', group: 'calves' },
];

export const REGION_IDS = REGIONS.map((r) => r.id);
const BY_ID = new Map(REGIONS.map((r) => [r.id, r]));
export const regionLabel = (id) => BY_ID.get(id)?.label || id;

// Fractional set counting: one set counts this much for the muscle.
export const LEVELS = [1, 0.5, 0.25];

// The region an old group tag is read as when nothing finer is known.
const GROUP_DEFAULT = {
  chest: 'chest', upper_back: 'mid_back', lats: 'lats', lower_back: 'lower_back', shoulders: 'side_delts',
  biceps: 'biceps', triceps: 'triceps', forearms: 'forearms', quads: 'quads', hamstrings: 'hamstrings',
  glutes: 'glutes', calves: 'calves', core: 'abs',
};

export function weightsFromGroups(primary = [], secondary = []) {
  const out = {};
  for (const g of secondary || []) if (GROUP_DEFAULT[g]) out[GROUP_DEFAULT[g]] = 0.5;
  for (const g of primary || []) if (GROUP_DEFAULT[g]) out[GROUP_DEFAULT[g]] = 1;
  return out;
}

export const hasWeights = (ex) => !!ex?.muscleWeights && Object.keys(ex.muscleWeights).length > 0;

export const muscleWeightsOf = (ex) =>
  (hasWeights(ex) ? ex.muscleWeights : weightsFromGroups(ex?.primaryMuscles, ex?.secondaryMuscles));

// Regions at one level, in the fixed list order.
export const regionsAt = (weights, level) => REGION_IDS.filter((id) => weights?.[id] === level);

// Weights → the 13 groups: any main region makes its group primary, any 0.5 region makes it secondary.
export function groupsFromWeights(weights) {
  const groupsAt = (level) => new Set(regionsAt(weights, level).map((id) => BY_ID.get(id).group));
  const main = groupsAt(1);
  const helps = groupsAt(0.5);
  return {
    primaryMuscles: MUSCLES.filter((g) => main.has(g)),
    secondaryMuscles: MUSCLES.filter((g) => helps.has(g) && !main.has(g)),
  };
}

export const sameWeights = (a = {}, b = {}) => REGION_IDS.every((id) => (a?.[id] || 0) === (b?.[id] || 0));

// Tap order in the editor: off → main → helps → a little → off.
export function nextLevel(level) {
  const i = LEVELS.indexOf(level);
  return i < 0 ? LEVELS[0] : LEVELS[i + 1] ?? 0;
}
