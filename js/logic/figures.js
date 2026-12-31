// Execution figures: a simple person doing one rep. Pure geometry, no DOM (drawing: js/ui/figure.js).
//
// Units: about 1 cm for a person of 1.50 m. x = the way the figure faces, y = up, floor at y = 0.
// Angles in degrees: 0 = forward, 90 = up, -90 = down.
//
// A figure has two poses, start and end; one rep goes there and back. A pose holds:
//   hip [x, y], torso (angle), head (angle, default: in line with the torso)
//   legs:  foot [x, y] (ankle stays on that point, the knee is calculated)  or  leg [thigh, shin] angles
//   arms:  hand [x, y] (hand is on that point, the elbow is calculated)     or  arm [upper arm, forearm] angles
//          or  handX (straight arm, hand on that vertical line)             or  handOn [up, back] (held against the torso)
//   optional: farLeg / farFoot / farArm (the other side does something else), footAngle (foot tilted),
//   armScale / legScale [upper, lower] (a limb coming towards the viewer looks shorter), wrist (angle of the grip)
// Views: side, front, back (front and back are mirrored; the pose is the right-hand side).
// Both poses of a figure use the same keys. Points that stay put or move in a straight line are given as points,
// joints that turn as angles, so nothing slides in between.
import { clean } from './knowledge.js';
import { isCardio } from './cardio.js';

export const LIMB = { torso: 44, head: 20, upperArm: 27, forearm: 26, thigh: 37, shin: 37 };
export const FRONT = { shoulder: 16, hip: 8 }; // half widths, front view

// `held`: what can be in the hands, the first one is the default; `lowersFirst`: start → end is the lowering part.
// Figure ids never change once released: exercises store them.
export const FIGURES = {
  'bench-press': {
    label: 'Bench press (lying)', view: 'side', box: [-86, 0, 160, 122], pattern: 'horizontal_push', lowersFirst: true,
    held: ['barbell', 'dumbbell'],
    props: [{ type: 'bench', x: -76, w: 82, y: 35 }],
    poses: [
      { hip: [0, 44], torso: 180, foot: [38, 5], hand: [-42, 96] },
      { hip: [0, 44], torso: 180, foot: [38, 5], hand: [-22, 57] },
    ],
    tips: ['Feet flat, shoulder blades pulled together', 'Lower to the chest in 2–3 seconds', 'Elbows a little tucked, not straight out to the sides'],
  },
  'lat-pulldown': {
    label: 'Lat pulldown', view: 'side', box: [-60, 0, 150, 172], pattern: 'vertical_pull',
    held: ['bar'],
    props: [{ type: 'seat', x: -13, w: 30, y: 33 }, { type: 'kneepad', x: 25, y: 56 }, { type: 'cable', x: 14, y: 160, post: 62 }],
    poses: [
      { hip: [0, 42], torso: 88, foot: [37, 5], hand: [14, 137] },
      { hip: [0, 42], torso: 105, foot: [37, 5], hand: [6, 86] },
    ],
    tips: ['Thighs snug under the pad', 'Pull the elbows down, hands to the upper chest', 'Let it rise slowly until your arms are long'],
  },
  squat: {
    label: 'Squat (barbell)', view: 'side', box: [-70, 0, 140, 160], pattern: 'squat', lowersFirst: true,
    held: ['barbell'],
    props: [],
    poses: [
      { hip: [4, 78.2], torso: 79, foot: [0, 5], handOn: [1, 7] },
      { hip: [-19, 36], torso: 51, head: 66, foot: [0, 5], handOn: [1, 7] },
    ],
    tips: ['Feet flat, knees in line with the toes', 'Back flat, chest up', 'Go only as deep as your back stays flat'],
  },
  'romanian-deadlift': {
    label: 'Romanian deadlift', view: 'side', box: [-70, 0, 140, 160], pattern: 'hinge', lowersFirst: true,
    held: ['barbell', 'dumbbell'],
    props: [],
    poses: [
      { hip: [1, 78.2], torso: 88, foot: [0, 5], handX: 12 },
      { hip: [-24, 71], torso: 18, head: 30, foot: [0, 5], handX: 12 },
    ],
    tips: ['Push the hips back, knees only slightly bent', 'Back flat, weight close to the legs', 'Stop when the back of your thighs feels stretched'],
  },
  curl: {
    label: 'Biceps curl (standing)', view: 'side', box: [-70, 0, 140, 160], pattern: 'elbow_flexion',
    held: ['dumbbell', 'barbell'],
    props: [],
    poses: [
      { hip: [0, 78.4], torso: 90, foot: [0, 5], arm: [-92, -80] },
      { hip: [0, 78.4], torso: 90, foot: [0, 5], arm: [-86, 52] },
    ],
    tips: ['Elbows stay next to the body', 'Palms up, body still', 'Lower in 2–3 seconds'],
  },
  'lateral-raise': {
    label: 'Lateral raise (standing)', view: 'front', box: [-80, 0, 160, 160], pattern: 'shoulder_raise',
    held: ['dumbbell'],
    props: [],
    poses: [
      { hip: [0, 78.6], torso: 90, leg: [-86, -88], arm: [-80, -84] },
      { hip: [0, 78.6], torso: 90, leg: [-86, -88], arm: [-6, 2] },
    ],
    tips: ['Elbows slightly bent', 'Lift to shoulder height, not higher', 'Lower slowly, without swinging'],
  },
  'decline-crunch': {
    label: 'Decline crunch', view: 'side', pattern: 'core_flexion',
    held: ['none', 'dumbbell'],
    props: [{ type: 'pad', line: [[-52, 20], [4, 34]] }, { type: 'pad', line: [[4, 34], [24, 52]] }, { type: 'frame', d: 'M-44 22V2M4 34V2M24 52L36 30' }, { type: 'roller', at: [44, 39] }],
    poses: [
      { hip: [0, 46], torso: 194, foot: [44, 32], handOn: [-12, -9] },
      { hip: [0, 46], torso: 128, foot: [44, 32], handOn: [-12, -9] },
    ],
    tips: ['Hook your feet, lower back on the bench', 'Curl the ribs towards the hips', 'Lower slowly, do not pull on the neck'],
  },
  'seated-calf': {
    label: 'Seated calf raise', view: 'side', pattern: 'calf',
    held: ['dumbbell', 'grip'],
    props: [{ type: 'seat', x: -33, w: 28, y: 38 }, { type: 'block', x: 25, y: 0, w: 16, h: 8 }, { type: 'roller', follow: 'knee', limb: 'thigh', out: 8, at: [-3, 0], front: true }],
    poses: [
      { hip: [-20, 46], torso: 92, foot: [15, 9.6], footAngle: 12, arm: [-72, -22] },
      { hip: [-20, 46], torso: 92, foot: [20, 20], footAngle: -28, arm: [-64, -20] },
    ],
    tips: ['Balls of the feet on the block', 'Let the heels sink, then push up high', 'Pause a moment at the top and bottom'],
  },
  'standing-calf': {
    label: 'Standing calf raise', view: 'side', pattern: 'calf',
    held: ['dumbbell', 'grip'],
    props: [{ type: 'block', x: 6, y: 0, w: 18, h: 10 }],
    poses: [
      { hip: [-4, 84.5], torso: 90, foot: [-4.7, 11], footAngle: 14, arm: [-93, -89] },
      { hip: [1, 95.8], torso: 90, foot: [0.6, 22.3], footAngle: -30, arm: [-93, -89] },
    ],
    tips: ['Balls of the feet on the block, knees soft', 'Let the heels sink, then rise high', 'Slow, no bouncing'],
  },
  'hip-thrust': {
    label: 'Hip thrust', view: 'side', pattern: 'hip_thrust',
    held: ['barbell', 'dumbbell', 'grip'],
    props: [{ type: 'bench', x: -62, w: 34, y: 36 }],
    poses: [
      { hip: [0, 19], torso: 145, head: 120, foot: [38, 5], hand: [7, 30] },
      { hip: [8, 44], torso: 180, head: 160, foot: [38, 5], hand: [9, 55] },
    ],
    tips: ['Upper back on the bench, chin tucked', 'Push through the heels until hips are level', 'Squeeze the glutes, do not arch the back'],
  },
  'hammer-curl': {
    label: 'Hammer curl', view: 'side', pattern: 'elbow_flexion',
    held: ['hammer'],
    props: [],
    poses: [
      { hip: [0, 78.4], torso: 90, foot: [0, 5], arm: [-92, -80] },
      { hip: [0, 78.4], torso: 90, foot: [0, 5], arm: [-86, 52] },
    ],
    tips: ['Palms face each other all the way', 'Elbows stay next to the body', 'Lower in 2–3 seconds'],
  },
  'reverse-curl': {
    label: 'Reverse curl', view: 'side', pattern: 'elbow_flexion',
    held: ['dumbbell', 'barbell'],
    props: [],
    poses: [
      { hip: [0, 78.4], torso: 90, foot: [0, 5], arm: [-92, -80] },
      { hip: [0, 78.4], torso: 90, foot: [0, 5], arm: [-86, 52] },
    ],
    tips: ['Palms face down', 'Wrists straight, elbows by your side', 'Use less weight than for a normal curl'],
  },
  'back-extension': {
    label: 'Back extension', view: 'side', pattern: 'back_extension',
    held: ['none', 'dumbbell'],
    props: [{ type: 'pad', line: [[1, 43], [14, 56]] }, { type: 'frame', d: 'M7 49V2M-46 2L7 30' }, { type: 'roller', at: [-55, 21] }, { type: 'pad', line: [[-55, 3], [-40, 3]] }],
    poses: [
      { hip: [0, 60], torso: -20, foot: [-48, 13], handOn: [-12, -9] },
      { hip: [0, 60], torso: 44, foot: [-48, 13], handOn: [-12, -9] },
    ],
    tips: ['Pad just below the hips', 'Back straight, hinge at the hips', 'Come up until the body is in one line'],
  },
  'leg-press': {
    label: 'Leg press', view: 'side', pattern: 'squat', lowersFirst: true, moves: 'feet',
    held: ['grip'],
    props: [{ type: 'pad', line: [[-30, 20], [-68, 58]] }, { type: 'pad', line: [[-30, 20], [-10, 20]] }, { type: 'frame', d: 'M-52 32V2M-20 20V2M-20 8L62 62' }, { type: 'pad', follow: 'ankle', line: [[17, -4], [-3, 27]], front: true }],
    poses: [
      { hip: [-20, 30], torso: 135, head: 115, foot: [17, 50], footAngle: 123, arm: [-75, -20] },
      { hip: [-20, 30], torso: 135, head: 115, foot: [36, 66], footAngle: 123, arm: [-75, -20] },
    ],
    tips: ['Feet shoulder-wide on the plate', 'Lower until just before the lower back lifts', 'Do not lock the knees at the top'],
  },
  'seated-row': {
    label: 'Seated cable row', view: 'side', pattern: 'horizontal_pull',
    held: ['grip'],
    props: [{ type: 'seat', x: -28, w: 34, y: 31 }, { type: 'pad', line: [[54, 13], [47, 36]] }, { type: 'frame', d: 'M66 2V62H62M50 24L66 20' }, { type: 'pulley', x: 62, y: 62 }],
    poses: [
      { hip: [-12, 40], torso: 78, foot: [45, 22], footAngle: 62, hand: [40, 63] },
      { hip: [-12, 40], torso: 94, foot: [45, 22], footAngle: 62, hand: [2, 60] },
    ],
    tips: ['Knees soft, chest up', 'Pull to the belly, elbows close', 'Reach forward slowly without rounding'],
  },
  'seated-leg-curl': {
    label: 'Seated leg curl', view: 'side', pattern: 'knee_flexion', traceOf: 'ankle',
    held: ['grip'],
    props: [{ type: 'pad', line: [[-34, 44], [-44, 86]] }, { type: 'seat', x: -32, w: 38, y: 37 }, { type: 'roller', at: [10, 59], front: true }, { type: 'roller', follow: 'ankle', limb: 'shin', out: -8, at: [0, 0], front: true }],
    poses: [
      { hip: [-20, 45], torso: 100, leg: [2, -6], arm: [-78, -25] },
      { hip: [-20, 45], torso: 100, leg: [2, -105], arm: [-78, -25] },
    ],
    tips: ['Knee at the pivot of the machine', 'Pull the pad down under the seat', 'Let it come up slowly'],
  },
  'pushdown': {
    label: 'Triceps pushdown', view: 'side', pattern: 'elbow_extension',
    held: ['grip'],
    props: [{ type: 'frame', d: 'M54 2V168H30' }, { type: 'pulley', x: 30, y: 163 }],
    poses: [
      { hip: [0, 78.4], torso: 83, foot: [0, 5], arm: [-84, 20] },
      { hip: [0, 78.4], torso: 83, foot: [0, 5], arm: [-84, -82] },
    ],
    tips: ['Elbows fixed at your sides', 'Push down until the arms are straight', 'Come back up to chest height, slowly'],
  },
  'overhead-extension': {
    label: 'Overhead triceps extension', view: 'side', pattern: 'elbow_extension', lowersFirst: true,
    held: ['dumbbell', 'grip'],
    props: [],
    poses: [
      { hip: [0, 78.4], torso: 90, foot: [0, 5], arm: [98, 232] },
      { hip: [0, 78.4], torso: 90, foot: [0, 5], arm: [94, 94] },
    ],
    tips: ['Upper arms stay up, close to the head', 'Stretch behind the head, then straighten', 'Ribs down, do not arch the back'],
  },
  'incline-reverse-fly': {
    label: 'Incline rear delt fly', view: 'side', pattern: 'rear_delt',
    held: ['dumbbell'],
    props: [{ type: 'pad', line: [[-4, 46], [22, 66]] }, { type: 'frame', d: 'M0 48V2M20 63L34 2' }],
    poses: [
      { hip: [-14, 52], torso: 38, head: 42, foot: [-34, 5], arm: [-90, -84], armScale: [1, 1] },
      { hip: [-14, 52], torso: 38, head: 42, foot: [-34, 5], arm: [-112, -96], armScale: [0.3, 0.3] },
    ],
    tips: ['Chest stays on the bench', 'Arms out to the sides, elbows soft', 'Squeeze the shoulder blades, lower slowly'],
  },
  'pullover': {
    label: 'Lying pullover', view: 'side', pattern: 'vertical_pull', lowersFirst: true,
    held: ['dumbbell', 'barbell'],
    props: [{ type: 'bench', x: -76, w: 82, y: 35 }],
    poses: [
      { hip: [0, 44], torso: 180, foot: [38, 5], arm: [92, 100] },
      { hip: [0, 44], torso: 180, foot: [38, 5], arm: [168, 182] },
    ],
    tips: ['Arms nearly straight', 'Reach back until you feel a stretch', 'Lower back stays on the bench'],
  },
  'lever-row': {
    label: 'Incline lever row', view: 'side', pattern: 'horizontal_pull',
    held: ['grip'],
    props: [{ type: 'seat', x: -26, w: 26, y: 37 }, { type: 'pad', line: [[7, 56], [22, 78]] }, { type: 'frame', d: 'M14 66L26 2M48 2V14' }, { type: 'lever', x: 48, y: 12 }],
    poses: [
      { hip: [-12, 46], torso: 56, foot: [14, 5], hand: [40, 52] },
      { hip: [-12, 46], torso: 56, foot: [14, 5], hand: [8, 60] },
    ],
    tips: ['Chest stays on the pad', 'Drive the elbows back past the body', 'Stretch forward slowly'],
  },
  'machine-crunch': {
    label: 'Machine crunch', view: 'side', pattern: 'core_flexion',
    held: ['grip'],
    props: [{ type: 'seat', x: -28, w: 32, y: 31 }, { type: 'pad', line: [[-26, 36], [-31, 66]] }, { type: 'frame', d: 'M-32 40V92' }, { type: 'roller', follow: 'shoulder', limb: 'upperArm', out: 0, at: [6, -8], front: true }],
    poses: [
      { hip: [-12, 40], torso: 100, foot: [24, 5], handOn: [-4, -14] },
      { hip: [-12, 40], torso: 52, foot: [24, 5], handOn: [-4, -14] },
    ],
    tips: ['Hips stay on the seat', 'Curl the ribs towards the hips', 'Return slowly without resting the weight'],
  },
  'incline-shoulder-press': {
    label: 'Incline shoulder press', view: 'side', pattern: 'vertical_push',
    held: ['dumbbell', 'barbell', 'grip'],
    props: [{ type: 'seat', x: -24, w: 32, y: 31 }, { type: 'pad', line: [[-23, 37], [-36, 80]] }, { type: 'frame', d: 'M-30 60L-38 2' }],
    poses: [
      { hip: [-10, 40], torso: 106, foot: [24, 5], hand: [-2, 94] },
      { hip: [-10, 40], torso: 106, foot: [24, 5], hand: [-6, 130] },
    ],
    tips: ['Back against the pad', 'Press up without locking hard', 'Lower to about ear height'],
  },
  'hack-squat': {
    label: 'Hack squat', view: 'side', pattern: 'squat', lowersFirst: true, traceOf: 'hip',
    held: ['grip'],
    props: [{ type: 'pad', line: [[4, 2], [36, 15]] }, { type: 'frame', d: 'M-48 130L-4 20M-4 20V2' }, { type: 'pad', follow: 'hip', line: [[-12, -4], [-28, 36]], front: false }, { type: 'pad', follow: 'shoulder', line: [[-6, 8], [6, 12]], front: true }],
    poses: [
      { hip: [-6, 78], torso: 112, head: 100, foot: [20, 13], footAngle: 22, handOn: [-9, -11] },
      { hip: [-16, 48], torso: 112, head: 100, foot: [20, 13], footAngle: 22, handOn: [-9, -11] },
    ],
    tips: ['Back flat on the pad', 'Lower until thighs are about level', 'Push through the whole foot'],
  },
  'assisted-pullup': {
    label: 'Assisted pull-up', view: 'side', pattern: 'vertical_pull', traceOf: 'shoulder',
    held: ['grip'],
    props: [{ type: 'frame', d: 'M48 2V172H8V167' }, { type: 'pad', follow: 'knee', line: [[-24, -9], [6, -9]], front: true }],
    poses: [
      { hip: [1, 69], torso: 91, leg: [-84, -172], hand: [8, 165] },
      { hip: [-2, 104], torso: 93, leg: [-84, -172], hand: [8, 165] },
    ],
    tips: ['More assistance weight makes it easier', 'Pull the elbows down to the ribs', 'Go all the way down, slowly'],
  },
  'one-arm-row': {
    label: 'One-arm row', view: 'side', pattern: 'horizontal_pull',
    held: ['dumbbell'],
    props: [{ type: 'bench', x: -48, w: 92, y: 36 }],
    poses: [
      { hip: [-18, 76], torso: 10, head: 16, foot: [-30, 5], farLeg: [-92, -178], farArm: [-100, -72], arm: [-90, -86] },
      { hip: [-18, 76], torso: 10, head: 16, foot: [-30, 5], farLeg: [-92, -178], farArm: [-100, -72], arm: [170, -88] },
    ],
    tips: ['Knee and hand on the bench, back flat', 'Pull the elbow to the hip', 'Do not twist the body'],
  },
  'kickback': {
    label: 'Glute kickback', view: 'side', pattern: 'hip_extension', traceOf: 'ankle',
    held: ['grip'],
    props: [{ type: 'frame', d: 'M48 2V104M40 100H52' }, { type: 'roller', follow: 'ankle', limb: 'shin', out: -7, at: [0, 0], front: true }],
    poses: [
      { hip: [0, 75], torso: 56, leg: [-70, -112], farFoot: [2, 5], hand: [42, 100] },
      { hip: [0, 75], torso: 56, leg: [-138, -150], farFoot: [2, 5], hand: [42, 100] },
    ],
    tips: ['Lean on the support, back still', 'Push the foot back and up from the hip', 'Stop before the lower back arches'],
  },
  'leg-extension': {
    label: 'Leg extension', view: 'side', pattern: 'knee_extension', traceOf: 'ankle',
    held: ['grip'],
    props: [{ type: 'pad', line: [[-34, 44], [-43, 86]] }, { type: 'seat', x: -32, w: 42, y: 37 }, { type: 'frame', d: 'M17 46V2' }, { type: 'roller', follow: 'ankle', limb: 'shin', out: 8, at: [0, 0], front: true }],
    poses: [
      { hip: [-20, 46], torso: 100, leg: [0, -98], arm: [-84, -60] },
      { hip: [-20, 46], torso: 100, leg: [0, -8], arm: [-84, -60] },
    ],
    tips: ['Knee at the pivot of the machine', 'Straighten fully, squeeze the thighs', 'Lower slowly'],
  },
  'lying-leg-curl': {
    label: 'Lying leg curl', view: 'side', pattern: 'knee_flexion', traceOf: 'ankle',
    held: ['grip'],
    props: [{ type: 'bench', x: -34, w: 86, y: 37 }, { type: 'roller', follow: 'ankle', limb: 'shin', out: -7, at: [0, 0], front: true }],
    poses: [
      { hip: [-4, 48], torso: 2, head: 12, leg: [181, 178], arm: [-80, -12] },
      { hip: [-4, 48], torso: 2, head: 12, leg: [181, 66], arm: [-80, -12] },
    ],
    tips: ['Hips stay on the bench', 'Curl the pad towards the glutes', 'Lower slowly, legs almost straight'],
  },
  'wrist-curl': {
    label: 'Wrist curl', view: 'side', pattern: 'wrist', traceOf: 'grip',
    held: ['dumbbell', 'barbell'],
    props: [{ type: 'seat', x: -32, w: 30, y: 31 }],
    poses: [
      { hip: [-16, 40], torso: 62, foot: [22, 5], arm: [-74, 0], wrist: -55 },
      { hip: [-16, 40], torso: 62, foot: [22, 5], arm: [-74, 0], wrist: 55 },
    ],
    tips: ['Forearms rest on the thighs', 'Only the wrists move', 'Lower slowly, full range'],
  },
  'pec-deck': {
    label: 'Pec deck', view: 'front', pattern: 'chest_fly',
    held: ['grip'],
    props: [{ type: 'seat', x: -22, w: 44, y: 52 }],
    poses: [
      { hip: [0, 61], torso: 90, leg: [-68, -90], legScale: [0.55, 1], arm: [2, 86], armScale: [1, 1] },
      { hip: [0, 61], torso: 90, leg: [-68, -90], legScale: [0.55, 1], arm: [-6, 112], armScale: [0.2, 1] },
    ],
    tips: ['Back against the pad, chest up', 'Bring the arms together in front', 'Open slowly to a comfortable stretch'],
  },
  'reverse-pec-deck': {
    label: 'Rear delt fly (machine)', view: 'back', pattern: 'rear_delt',
    held: ['grip'],
    props: [{ type: 'seat', x: -22, w: 44, y: 52 }],
    poses: [
      { hip: [0, 61], torso: 90, leg: [-68, -90], legScale: [0.55, 1], arm: [0, 0], armScale: [0.15, 0.15] },
      { hip: [0, 61], torso: 90, leg: [-68, -90], legScale: [0.55, 1], arm: [0, 6], armScale: [1, 1] },
    ],
    tips: ['Chest against the pad', 'Open the arms wide, elbows soft', 'Do not shrug the shoulders'],
  },
  'high-low-fly': {
    label: 'Cable fly, high to low', view: 'front', pattern: 'chest_fly',
    held: ['grip'],
    props: [{ type: 'frame', d: 'M76 2V176H70' }, { type: 'pulley', x: 70, y: 172 }],
    poses: [
      { hip: [0, 78.6], torso: 90, leg: [-86, -88], arm: [30, 28], armScale: [1, 1] },
      { hip: [0, 78.6], torso: 90, leg: [-86, -88], arm: [-82, -140], armScale: [0.7, 0.6] },
    ],
    tips: ['Small step forward, chest up', 'Sweep down and together, elbows soft', 'Return slowly until the chest stretches'],
  },
  'low-high-fly': {
    label: 'Cable fly, low to high', view: 'front', pattern: 'chest_fly',
    held: ['grip'],
    props: [{ type: 'frame', d: 'M76 2V30H70' }, { type: 'pulley', x: 70, y: 26 }],
    poses: [
      { hip: [0, 78.6], torso: 90, leg: [-86, -88], arm: [-40, -34], armScale: [1, 1] },
      { hip: [0, 78.6], torso: 90, leg: [-86, -88], arm: [-120, 168], armScale: [0.55, 0.4] },
    ],
    tips: ['Elbows slightly bent', 'Sweep up and together to chest height', 'Lower slowly, do not shrug'],
  },
  'hip-abduction': {
    label: 'Hip abduction', view: 'front', pattern: 'hip_abduction', traceOf: 'knee',
    held: ['none'],
    props: [{ type: 'seat', x: -22, w: 44, y: 54 }, { type: 'roller', follow: 'knee', limb: 'shin', out: 8, at: [0, 0], front: true }],
    poses: [
      { hip: [0, 62], torso: 90, leg: [-74, -90], legScale: [0.55, 1], arm: [-80, -92] },
      { hip: [0, 62], torso: 90, leg: [-12, -90], legScale: [0.55, 1], arm: [-80, -92] },
    ],
    tips: ['Sit tall, pads outside the knees', 'Push the knees apart', 'Come back slowly without letting it drop'],
  },
};

// ---------- Geometry ----------

const rad = (deg) => (deg * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const from = ([x, y], angle, length) => [x + length * Math.cos(rad(angle)), y + length * Math.sin(rad(angle))];
const mix = (a, b, t) => a + (b - a) * t;
// The short way round: 350 → 10 goes over 0.
export const mixAngle = (a, b, t) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;

// Two limbs of length a and b from `start` to `end`: their angles. bend 1 = elbow, -1 = knee.
export function reach(start, end, a, b, bend) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const d = Math.min(a + b, Math.max(Math.abs(a - b), Math.hypot(dx, dy)));
  const turn = Math.acos(Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))));
  const upper = deg(Math.atan2(dy, dx)) - bend * deg(turn);
  const joint = from(start, upper, a);
  return [upper, deg(Math.atan2(end[1] - joint[1], end[0] - joint[0]))];
}

// The part of the plane a figure needs: every joint through the rep, the props, and room for head and weights.
function boxOf(figure) {
  const xs = [];
  const ys = [];
  const add = (x, y, r = 0) => { xs.push(x - r, x + r); ys.push(y - r, y + r); };
  for (let i = 0; i <= 10; i++) {
    const { points, limbs, grip } = pointsOf(poseAt(figure, i / 10), figure.view);
    for (const p of Object.values(points)) add(...p, 9);
    add(...grip, figure.held.includes('barbell') ? 18 : 11);
    add(...from(points.neck, limbs.head.angle, LIMB.head), 14);
  }
  for (const p of figure.props) {
    if (p.follow) continue;
    if (p.line) p.line.forEach((q) => add(...q, 5));
    else if (p.d) { // M x y, H x, V y, L x y
      let [x, y] = [0, 0];
      for (const [, c, a, b] of p.d.matchAll(/([MLHV])(-?[\d.]+) ?(-?[\d.]+)?/g)) { x = c === 'V' ? x : +a; y = c === 'V' ? +a : c === 'H' ? y : +b; add(x, y, 3); }
    } else if (p.type === 'pulley') add(p.x, p.y, 7);
    else if (p.at) add(...p.at, 7);
    else if (p.w) { add(p.x, p.y); add(p.x + p.w, p.y); }
  }
  const half = Math.max(70, ...xs.map(Math.abs));
  const [left, right] = figure.view === 'side' ? [Math.min(...xs) - 4, Math.max(...xs) + 4] : [-half - 4, half + 4];
  const width = Math.max(130, right - left);
  return [Math.floor((left + right - width) / 2), 0, Math.ceil(width), Math.ceil(Math.max(130, ...ys) + 4)];
}

const POINTS = new Set(['hip', 'foot', 'hand', 'handOn', 'farFoot', 'armScale', 'legScale']);

// The pose at t: 0 = start, 1 = end.
export function poseAt(figure, t) {
  const [a, b] = figure.poses;
  const head = { head: a.head ?? a.torso };
  const end = { ...b, head: b.head ?? b.torso };
  return Object.fromEntries(Object.entries({ ...a, ...head }).map(([k, v]) => {
    const step = POINTS.has(k) || k === 'handX' ? mix : mixAngle;
    return [k, Array.isArray(v) ? v.map((n, i) => step(n, end[k][i], t)) : step(v, end[k], t)];
  }));
}

// Joints and limb angles of a pose. Every limb is { at: [x, y], angle, scale } and has its length from LIMB.
export function pointsOf(pose, view = 'side') {
  const front = view !== 'side';
  const neck = from(pose.hip, pose.torso, LIMB.torso);
  const shoulder = front ? [neck[0] + FRONT.shoulder, neck[1]] : neck;
  const hip = front ? [pose.hip[0] + FRONT.hip, pose.hip[1]] : pose.hip;
  const [upper = 1, fore = 1] = pose.armScale || [];
  const [thighK = 1, shinK = 1] = pose.legScale || [];

  const legOf = (angles, foot) => angles || reach(hip, foot, LIMB.thigh, LIMB.shin, -1);
  const leg = legOf(pose.leg, pose.foot);
  const knee = from(hip, leg[0], LIMB.thigh * thighK);
  const ankle = from(knee, leg[1], LIMB.shin * shinK);

  let arm = pose.arm;
  if (pose.handOn) {
    const [up, back] = pose.handOn;
    arm = reach(shoulder, from(from(neck, pose.torso, up), pose.torso + 90, back), LIMB.upperArm, LIMB.forearm, -1); // elbow down, behind the body
  } else if (pose.hand) {
    arm = reach(shoulder, pose.hand, LIMB.upperArm, LIMB.forearm, 1);
  } else if (pose.handX !== undefined) {
    const down = -90 + deg(Math.asin((pose.handX - shoulder[0]) / (LIMB.upperArm + LIMB.forearm)));
    arm = [down, down];
  }
  const elbow = from(shoulder, arm[0], LIMB.upperArm * upper);
  const hand = from(elbow, arm[1], LIMB.forearm * fore);
  const footAngle = pose.footAngle ?? 0;

  const limbs = {
    torso: { at: pose.hip, angle: pose.torso },
    head: { at: neck, angle: pose.head ?? pose.torso },
    thigh: { at: hip, angle: leg[0], scale: thighK },
    shin: { at: knee, angle: leg[1], scale: shinK },
    foot: { at: ankle, angle: footAngle },
    upperArm: { at: shoulder, angle: arm[0], scale: upper },
    forearm: { at: elbow, angle: arm[1], scale: fore },
  };
  // The other side, where it differs.
  if (pose.farLeg || pose.farFoot) {
    const other = legOf(pose.farLeg, pose.farFoot);
    const k = from(hip, other[0], LIMB.thigh);
    Object.assign(limbs, { farThigh: { at: hip, angle: other[0] }, farShin: { at: k, angle: other[1] }, farFoot: { at: from(k, other[1], LIMB.shin), angle: 0 } });
  }
  if (pose.farArm) {
    const e = from(shoulder, pose.farArm[0], LIMB.upperArm);
    Object.assign(limbs, { farUpperArm: { at: shoulder, angle: pose.farArm[0] }, farForearm: { at: e, angle: pose.farArm[1] } });
  }
  const grip = pose.wrist === undefined ? hand : from(hand, pose.wrist, 7);
  return { points: { hip, neck, shoulder, elbow, hand, knee, ankle }, limbs, grip };
}

for (const figure of Object.values(FIGURES)) figure.box ??= boxOf(figure);

// ---------- One rep in time ----------

export const TEMPO = { lift: 1200, lower: 2400, hold: 500 }; // ms: lowering is slower, so the tempo is visible
export const REP_MS = TEMPO.lift + TEMPO.lower + 2 * TEMPO.hold;

const ease = (t) => (1 - Math.cos(Math.PI * t)) / 2;

// Where the rep is after `ms`: 0 = start pose, 1 = end pose. Repeats.
export function repAt(figure, ms) {
  const there = figure.lowersFirst ? TEMPO.lower : TEMPO.lift;
  const back = figure.lowersFirst ? TEMPO.lift : TEMPO.lower;
  const at = ((ms % REP_MS) + REP_MS) % REP_MS;
  if (at < TEMPO.hold) return 0;
  if (at < TEMPO.hold + there) return ease((at - TEMPO.hold) / there);
  if (at < 2 * TEMPO.hold + there) return 1;
  return 1 - ease((at - 2 * TEMPO.hold - there) / back);
}

// What is happening after `ms`: 'lift', 'lower' or 'hold'.
export function phaseAt(figure, ms) {
  const there = figure.lowersFirst ? TEMPO.lower : TEMPO.lift;
  const at = ((ms % REP_MS) + REP_MS) % REP_MS;
  if (at < TEMPO.hold || (at >= TEMPO.hold + there && at < 2 * TEMPO.hold + there)) return 'hold';
  return (at < TEMPO.hold + there) === !!figure.lowersFirst ? 'lower' : 'lift';
}

// ---------- Which figure belongs to an exercise ----------

const LIBRARY = {
  'lib-barbell-bench-press': 'bench-press', 'lib-db-bench-press': 'bench-press', 'lib-lat-pulldown': 'lat-pulldown',
  'lib-barbell-squat': 'squat', 'lib-db-rdl': 'romanian-deadlift', 'lib-db-curl': 'curl', 'lib-lateral-raise': 'lateral-raise',
  'lib-hip-thrust': 'hip-thrust', 'lib-calf-raise-machine': 'standing-calf', 'lib-back-extension': 'back-extension',
  'lib-leg-press': 'leg-press', 'lib-seated-cable-row': 'seated-row', 'lib-seated-leg-curl': 'seated-leg-curl',
  'lib-triceps-pushdown': 'pushdown', 'lib-overhead-triceps-ext': 'overhead-extension', 'lib-assisted-pull-up': 'assisted-pullup',
  'lib-db-row': 'one-arm-row', 'lib-glute-machine': 'kickback', 'lib-leg-extension': 'leg-extension',
  'lib-lying-leg-curl': 'lying-leg-curl', 'lib-pec-deck': 'pec-deck', 'lib-rear-delt-fly': 'reverse-pec-deck',
  'lib-wrist-curl': 'wrist-curl', 'lib-hip-abduction-machine': 'hip-abduction',
};

// Better no figure than a wrong one, so the whole name must fit (after the words in FILLER), not just a part of it:
// an incline bench press or a seated curl looks different. The equipment must fit too.
const FILLER = /\b(barbell|dumbbells?|cable|machine|olympic|bar|with|flat|standing)\b/g;
const NAMES = [
  [/^(bench|chest|lying chest) press$|^bench$/, ['barbell', 'dumbbell'], 'bench-press'],
  [/^((wide|medium|close|neutral|narrow) grip )?(lat )?pull ?downs?( (wide|medium|close|neutral|narrow) grip)?$/, ['cable', 'machine'], 'lat-pulldown'],
  [/^((high|low) )?(back )?squats?$/, ['barbell'], 'squat'],
  [/^(romanian deadlifts?|romanian dead lifts?|rdls?)$/, ['barbell', 'dumbbell'], 'romanian-deadlift'],
  [/^(biceps? )?curls?$/, ['dumbbell', 'barbell'], 'curl'],
  [/^(side )?(lateral|side) raises?$/, ['dumbbell'], 'lateral-raise'],
  [/^decline[d]? (ab(dominal)? )?(crunch(es)?|sit ?ups?)$/, ['bodyweight'], 'decline-crunch'],
  [/^seated calf raises?$/, ['dumbbell', 'machine', 'barbell'], 'seated-calf'],
  [/^calf raises?$/, ['dumbbell', 'machine', 'bodyweight'], 'standing-calf'],
  [/^(hip thrusts?)$/, ['barbell', 'machine', 'dumbbell'], 'hip-thrust'],
  [/^hammer curls?$/, ['dumbbell'], 'hammer-curl'],
  [/^reverse curls?$/, ['dumbbell', 'barbell'], 'reverse-curl'],
  [/^back extensions?$/, ['bodyweight'], 'back-extension'],
  [/^leg press$/, ['machine'], 'leg-press'],
  [/^seated( cable)? rows?$/, ['cable', 'machine'], 'seated-row'],
  [/^seated (leg|hamstring) curls?$/, ['machine'], 'seated-leg-curl'],
  [/^lying (leg|hamstring) curls?$/, ['machine'], 'lying-leg-curl'],
  [/^leg extensions?$/, ['machine'], 'leg-extension'],
  [/^tri(ceps?)? push ?downs?$/, ['cable'], 'pushdown'],
  [/^overhead tri(ceps?)? extensions?$/, ['dumbbell', 'cable'], 'overhead-extension'],
  [/^(chest supported )?incline (chest supported )?(rear|reverse) (delt )?fly$/, ['dumbbell'], 'incline-reverse-fly'],
  [/^(lying )?(overhead )?pull ?over$/, ['dumbbell'], 'pullover'],
  [/^high to low( fly)?$|^high to low cable fly$/, ['cable'], 'high-low-fly'],
  [/^low to high( fly)?$|^low to high cable fly$/, ['cable'], 'low-high-fly'],
  [/^incline lever row$/, ['machine'], 'lever-row'],
  [/^(ab|abdominal|abs) crunch(es)?$/, ['machine'], 'machine-crunch'],
  [/^incline[d]? (shoulder|overhead) press$/, ['machine', 'dumbbell'], 'incline-shoulder-press'],
  [/^hack squat$/, ['machine'], 'hack-squat'],
  [/^assisted (pull|chin) ?ups?$/, ['machine'], 'assisted-pullup'],
  [/^(one|single) arm (row|bent over row)$/, ['dumbbell'], 'one-arm-row'],
  [/^glute kick ?backs?$/, ['machine'], 'kickback'],
  [/^(pec deck|pec deck fly|fly pec deck)$/, ['machine'], 'pec-deck'],
  [/^(rear delt|reverse) (fly|pec deck)$/, ['machine'], 'reverse-pec-deck'],
  [/^(seated )?wrist curls?$/, ['dumbbell', 'barbell'], 'wrist-curl'],
  [/^(seated )?hip abductions?$/, ['machine'], 'hip-abduction'],
];

// Figure id for an exercise, or null: the user's own choice, else by library id, else by name, equipment and movement.
export function figureFor(ex) {
  if (!ex || isCardio(ex) || ex.figure === 'none') return null;
  if (Object.hasOwn(FIGURES, ex.figure ?? '')) return ex.figure; // an unknown id (from a newer version) counts as automatic
  if (ex.source === 'library') return LIBRARY[ex.id] || null;
  const name = clean(ex.name).replace(FILLER, ' ').replace(/ +/g, ' ').trim();
  const id = NAMES.find(([re, types]) => re.test(name) && types.includes(ex.type))?.[2];
  return id && (!ex.pattern || ex.pattern === FIGURES[id].pattern) ? id : null;
}

// What the figure holds: the exercise's own equipment when the figure has it.
export const heldBy = (figure, ex) => (figure.held.includes(ex?.type) ? ex.type : figure.held[0]);
