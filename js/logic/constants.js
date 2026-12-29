// Fixed list of muscle groups. Changing it requires a migration (see CLAUDE.md). Finer regions: muscles.js.
export const MUSCLES = [
  'chest', 'upper_back', 'lats', 'lower_back', 'shoulders', 'biceps', 'triceps',
  'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'core',
];

export const MUSCLE_LABELS = {
  chest: 'Chest', upper_back: 'Upper back', lats: 'Lats', lower_back: 'Lower back',
  shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
  quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', core: 'Core',
};

export const EXERCISE_TYPES = ['machine', 'dumbbell', 'barbell', 'cable', 'bodyweight', 'other'];

export const TYPE_LABELS = {
  machine: 'Machine', dumbbell: 'Dumbbell', barbell: 'Barbell', cable: 'Cable',
  bodyweight: 'Bodyweight', other: 'Other',
};

export const SCHEMA_VERSION = 1;

export const SETTINGS_ID = 'settings';

export const RECENT_HOURS = 48;

export function defaultSettings(now) {
  return {
    id: SETTINGS_ID,
    updatedAt: now,
    availableEquipment: [...EXERCISE_TYPES],
    restTimerSec: 90,
    restBeep: true,
    restNotify: false,
    keepScreenOn: true,
    units: 'kg',
    weekStartsOn: 1, // Monday
    weeklyTargetDefault: 8,
    weeklyTargets: {}, // per-muscle overrides: { chest: 10 }
    textSize: 'large', // normal | large | xl (old xxl is shown as xl)
    restVolume: 60, // rest-over beep volume, 0–200 (above 100 = boosted)
    devMode: false, // shows the 💡 notes button
    askRir: true, // after a set, ask how many more reps were possible
    askReadiness: true, // ask for sleep, energy and soreness before the first set
    suggestLoads: true, // fill in weight and reps from past workouts (progress.js); off = last time's values
    activePlanId: null, // the cycle in use (plans store)
    defaultTargetSets: 4, // planned working sets per exercise unless the exercise has its own targetSets
  };
}
