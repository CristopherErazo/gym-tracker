// Suggests muscle weights and movement type from an exercise's name, so nobody has to tag by hand.
// A suggestion is never stored by itself: the user accepts or changes it first.
import { hasWeights, weightsFromGroups } from './muscles.js';
import { isCardio } from './cardio.js';

export const PATTERNS = {
  horizontal_push: 'Horizontal push', vertical_push: 'Vertical push', chest_fly: 'Chest fly',
  horizontal_pull: 'Horizontal pull', vertical_pull: 'Vertical pull', rear_delt: 'Rear delt',
  shoulder_raise: 'Shoulder raise', shrug: 'Shrug', elbow_flexion: 'Curl', elbow_extension: 'Triceps extension',
  wrist: 'Wrist / grip', squat: 'Squat / leg press', lunge: 'Lunge / split squat', hinge: 'Hinge',
  hip_thrust: 'Hip thrust / bridge', hip_extension: 'Glute kickback', hip_abduction: 'Hip abduction',
  hip_adduction: 'Hip adduction', knee_extension: 'Leg extension', knee_flexion: 'Leg curl', calf: 'Calf raise',
  back_extension: 'Back extension', core_flexion: 'Core: crunch', core_stability: 'Core: hold', core_rotation: 'Core: rotation',
};
export const MECHANICS = { compound: 'Compound (several joints)', isolation: 'Isolation (one joint)' };

const C = 'compound';
const I = 'isolation';
const press = { chest: 1, front_delts: 0.5, triceps: 0.5 };
const row = { mid_back: 1, lats: 1, rear_delts: 0.5, biceps: 0.5, upper_traps: 0.25, forearms: 0.25 };
const pull = { lats: 1, mid_back: 0.5, biceps: 0.5, rear_delts: 0.25, forearms: 0.25 };
const squat = { quads: 1, glutes: 1, adductors: 0.5, hamstrings: 0.25 };

// [name test, muscle weights, movement pattern, mechanic, unilateral]. First match wins: specific names go first.
const RULES = [
  // Legs and glutes (before the arm "curl", "extension" and "press" rules)
  [/\b(calf|calves)\b/, { calves: 1 }, 'calf', I],
  [/\babduct/, { abductors: 1, glutes: 0.5 }, 'hip_abduction', I],
  [/\b(clam|clamshell|fire hydrant|side leg raise|lateral band walk)/, { abductors: 1, glutes: 0.5 }, 'hip_abduction', I],
  [/\badduct/, { adductors: 1 }, 'hip_adduction', I],
  [/\b(leg|hamstring|nordic) curl|\bglute ham/, { hamstrings: 1, calves: 0.25 }, 'knee_flexion', I],
  [/\b(leg|knee|quad) extension/, { quads: 1 }, 'knee_extension', I],
  [/\bhip thrust|glute bridge|hip bridge/, { glutes: 1, hamstrings: 0.5, quads: 0.25 }, 'hip_thrust', C],
  [/\btricep\w* kickback|dumbbell kickback/, { triceps: 1 }, 'elbow_extension', I],
  [/\bkickback|donkey kick|\bhip extension/, { glutes: 1, hamstrings: 0.5 }, 'hip_extension', I, true],
  [/\bpull ?through/, { glutes: 1, hamstrings: 1, lower_back: 0.5 }, 'hinge', C],
  [/\b(split squat|bulgarian|lunge|lunges|step ups?)\b/, { ...squat, abductors: 0.25 }, 'lunge', C, true],
  [/\bhack squat/, { quads: 1, glutes: 0.5, adductors: 0.25 }, 'squat', C],
  [/\bleg press/, { ...squat, calves: 0.25 }, 'squat', C],
  [/\bsumo squat/, { ...squat, adductors: 1 }, 'squat', C],
  [/\bsquat/, { ...squat, lower_back: 0.25, abs: 0.25 }, 'squat', C],
  [/\b(romanian|rdl|stiff leg\w*|straight leg\w* deadlift|good morning)/, { hamstrings: 1, glutes: 1, lower_back: 0.5, adductors: 0.25, forearms: 0.25 }, 'hinge', C],
  [/\bdeadlift/, { glutes: 1, hamstrings: 1, lower_back: 1, quads: 0.5, upper_traps: 0.5, forearms: 0.5, lats: 0.25 }, 'hinge', C],
  [/\bswing/, { glutes: 1, hamstrings: 1, lower_back: 0.5 }, 'hinge', C],
  [/\b(back|lumbar|hyper) ?extension|hyperextension|\bsuperman|\bbird dog/, { lower_back: 1, glutes: 0.5, hamstrings: 0.5 }, 'back_extension', I],

  // Core
  [/\bside plank/, { obliques: 1, abs: 0.5, abductors: 0.25 }, 'core_stability', I, true],
  [/\b(plank|dead bug|hollow|ab wheel|roll ?outs?)\b/, { abs: 1, obliques: 0.5, lower_back: 0.25 }, 'core_stability', I],
  [/\bpallof/, { obliques: 1, abs: 0.5 }, 'core_rotation', I, true],
  [/\b(russian twist|wood ?chop\w*|torso rotation|rotary torso|side bend|oblique)/, { obliques: 1, abs: 0.5 }, 'core_rotation', I],
  [/\b(leg|knee) raise|\btoes to bar/, { abs: 1, obliques: 0.5, forearms: 0.25 }, 'core_flexion', I],
  [/\b(crunch|crunches|sit ?ups?|abdominal\w*|abs)\b/, { abs: 1, obliques: 0.25 }, 'core_flexion', I],

  // Shoulders and upper back
  [/\bface ?pull/, { rear_delts: 1, mid_back: 0.5, side_delts: 0.25, upper_traps: 0.25 }, 'rear_delt', I],
  [/\brear delt|\breverse (\w+ )?(fly|flye|flies|flyes|flys|pec deck|butterfly)\b|\bbent over raise|\bband pull ?apart/, { rear_delts: 1, mid_back: 0.5 }, 'rear_delt', I],
  [/\by raise|\bprone y\b/, { mid_back: 1, rear_delts: 0.5, side_delts: 0.25 }, 'rear_delt', I],
  [/\b(lateral|side) raise|\bside delt/, { side_delts: 1, front_delts: 0.25, upper_traps: 0.25 }, 'shoulder_raise', I],
  [/\bfront raise/, { front_delts: 1, side_delts: 0.25 }, 'shoulder_raise', I],
  [/\bupright row/, { side_delts: 1, upper_traps: 1, biceps: 0.25 }, 'shoulder_raise', C],
  [/\bshrug/, { upper_traps: 1, forearms: 0.25 }, 'shrug', I],
  [/\bfarmer|\bcarry\b/, { forearms: 1, upper_traps: 0.5, abs: 0.5, obliques: 0.5 }, 'wrist', C],

  // Back
  [/\bstraight arm|\bstiff arm|\blat push ?down/, { lats: 1, triceps: 0.25, abs: 0.25 }, 'vertical_pull', I],
  [/\bpull ?overs?\b/, { lats: 1, chest: 0.5, triceps: 0.25 }, 'vertical_pull', I],
  [/\b(pull ?downs?|pull ?ups?|chin ?ups?)\b/, pull, 'vertical_pull', C],
  [/\b(one|single) arm (\w+ )?row/, row, 'horizontal_pull', C, true],
  [/\b(bent over|barbell|pendlay|t ?bar) row/, { ...row, lower_back: 0.25 }, 'horizontal_pull', C],
  [/\b(row|rows)\b/, row, 'horizontal_pull', C],

  // Arms
  [/\bwrist|\bgripper|\bforearm/, { forearms: 1 }, 'wrist', I],
  [/\b(hammer|reverse|rope|zottman) (\w+ )?curl/, { biceps: 1, forearms: 1 }, 'elbow_flexion', I],
  [/\bcurls?\b|\bbiceps?\b/, { biceps: 1, forearms: 0.5 }, 'elbow_flexion', I],
  [/\bclose grip (\w+ )?(bench|press)/, { triceps: 1, chest: 0.5, front_delts: 0.5 }, 'horizontal_push', C],
  [/\bdips?\b/, { chest: 1, triceps: 1, front_delts: 0.5 }, 'vertical_push', C],
  [/\bpush ?downs?\b|\btriceps?\b|\bskull ?crusher|\bfrench press/, { triceps: 1 }, 'elbow_extension', I],

  // Chest and presses
  [/\b(shoulder|overhead|military|arnold) press/, { front_delts: 1, side_delts: 0.5, triceps: 0.5, upper_traps: 0.25 }, 'vertical_push', C],
  [/\bpush ?ups?\b/, { ...press, abs: 0.25 }, 'horizontal_push', C],
  [/\b(chest|bench|incline|decline|floor) (\w+ )?press|\bbench\b/, press, 'horizontal_push', C],
  [/\b(fly|flye|flies|flyes|flys|pec deck|crossovers?|cross over|butterfly)\b/, { chest: 1, front_delts: 0.25 }, 'chest_fly', I],
];

export const clean = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\b(db|dumbell)\b/g, 'dumbbell').replace(/\bbb\b/g, 'barbell')
  .replace(/\bcalve\b/g, 'calf').replace(/\bthrush\b/g, 'thrust').replace(/\bsquads?\b/g, 'squat') // common typos
  .replace(/[^a-z0-9]+/g, ' ').trim();

// { muscleWeights, pattern, mechanic, unilateral? } from the name, or null when the name says nothing.
export function suggestFromName(name, type = '') {
  const n = clean(name);
  const hit = n && RULES.find(([re]) => re.test(n));
  if (!hit) return null;
  const [, weights, pattern, mechanic, unilateral] = hit;
  const muscleWeights = { ...weights };
  // A dumbbell pullover loads the chest as much as the lats; machine and cable versions are mostly lats.
  if (/\bpull ?over/.test(n) && type === 'dumbbell') muscleWeights.chest = 1;
  // Chest-supported rows take the load off the lower back.
  if (/\b(chest supported|incline|seal)\b/.test(n) && pattern === 'horizontal_pull') delete muscleWeights.lower_back;
  const out = { muscleWeights, pattern, mechanic };
  if (unilateral || /\b(one|single) (arm|leg)\b/.test(n)) out.unilateral = true;
  return out;
}

// What to propose for an existing exercise: by name, else its current groups read as regions.
export function suggestFor(ex) {
  const byName = suggestFromName(ex?.name, ex?.type);
  return byName ? { ...byName, from: 'name' } : { muscleWeights: weightsFromGroups(ex?.primaryMuscles, ex?.secondaryMuscles), from: 'groups' };
}

// The user's own exercises that still have no approved muscle weights.
export const needsTagReview = (exMap) => [...exMap.values()]
  .filter((e) => e.source !== 'library' && !e.archived && !isCardio(e) && !hasWeights(e))
  .sort((a, b) => a.name.localeCompare(b.name));
