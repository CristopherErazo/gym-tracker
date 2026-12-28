// Training goals: how many sets each muscle should get in one cycle.
//   plan  { …, goal?: id, priorities?: { region: level }, maxMinutes?: number }
// `priorities` holds only what the user changed; everything else comes from the goal. No goal = no targets, no suggestions.
import { REGION_IDS } from './muscles.js';

// Sets per cycle, counted like the muscle map (main 1, ½, ¼). `weight`: how much a missing set hurts.
export const PRIORITIES = {
  focus: { label: 'Main goal', min: 10, max: 16, weight: 1.5 },
  normal: { label: 'Normal', min: 6, max: 10, weight: 1 },
  light: { label: 'Light', min: 4, max: 6, weight: 0.7 },
  off: { label: 'No target', min: 0, max: Infinity, weight: 0 },
};

// Muscles that aren't listed are normal.
export const GOALS = {
  posture: {
    label: 'Posture + glutes', about: 'Mid back, rear delts and glutes first; everything else moderate.',
    focus: ['mid_back', 'rear_delts', 'glutes'],
    off: ['front_delts', 'upper_traps', 'forearms', 'obliques', 'adductors'],
  },
  muscle: {
    label: 'Muscle gain', about: 'More sets for the big muscles and the side delts.',
    focus: ['chest', 'mid_back', 'lats', 'side_delts', 'glutes', 'quads', 'hamstrings'],
    off: ['front_delts', 'upper_traps', 'forearms', 'obliques', 'adductors', 'abductors'],
  },
  fat_loss: {
    label: 'Fat loss', about: 'Enough sets to keep your muscle. Losing fat itself depends mostly on food and daily movement.',
    focus: [],
    light: ['side_delts', 'rear_delts', 'lower_back', 'biceps', 'triceps', 'abs', 'calves'],
    off: ['front_delts', 'upper_traps', 'forearms', 'obliques', 'adductors', 'abductors'],
  },
  fitness: {
    label: 'General fitness', about: 'A balanced amount for every muscle.',
    focus: [],
    light: ['lower_back', 'abductors', 'calves', 'obliques'],
    off: ['front_delts', 'upper_traps', 'forearms', 'adductors'],
  },
};

export const TIME_OPTIONS = [60, 75, 90, 105, 120];

export const goalPriority = (goal, region) => {
  const g = GOALS[goal];
  return g?.focus?.includes(region) ? 'focus' : g?.light?.includes(region) ? 'light' : g?.off?.includes(region) ? 'off' : 'normal';
};

export const priorityOf = (plan, region) => (PRIORITIES[plan?.priorities?.[region]] ? plan.priorities[region] : goalPriority(plan?.goal, region));

// { region: { min, max, weight, priority } } for the muscles that have a target, or null without a goal.
export function targetsOf(plan) {
  if (!GOALS[plan?.goal]) return null;
  const out = {};
  for (const r of REGION_IDS) {
    const priority = priorityOf(plan, r);
    if (priority === 'off') continue;
    const { min, max, weight } = PRIORITIES[priority];
    out[r] = { min, max, weight, priority };
  }
  return out;
}

// The plan with one muscle's priority changed. Going back to the goal's own value removes the change.
export function withPriority(plan, region, priority) {
  const { [region]: _, ...rest } = plan.priorities || {};
  return { ...plan, priorities: priority === goalPriority(plan.goal, region) ? rest : { ...rest, [region]: priority } };
}
