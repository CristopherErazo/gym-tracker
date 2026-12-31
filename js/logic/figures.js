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

const POINTS = new Set(['hip', 'foot', 'hand', 'handOn']);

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

// Joints and limb angles of a pose. Every limb is { at: [x, y], angle } and has its length from LIMB.
export function pointsOf(pose, view = 'side') {
  const front = view === 'front';
  const neck = from(pose.hip, pose.torso, LIMB.torso);
  const shoulder = front ? [neck[0] + FRONT.shoulder, neck[1]] : neck;
  const hip = front ? [pose.hip[0] + FRONT.hip, pose.hip[1]] : pose.hip;

  const leg = pose.leg || reach(hip, pose.foot, LIMB.thigh, LIMB.shin, -1);
  const knee = from(hip, leg[0], LIMB.thigh);
  const ankle = from(knee, leg[1], LIMB.shin);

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
  const elbow = from(shoulder, arm[0], LIMB.upperArm);
  const hand = from(elbow, arm[1], LIMB.forearm);

  return {
    points: { hip, neck, shoulder, elbow, hand, knee, ankle },
    limbs: {
      torso: { at: pose.hip, angle: pose.torso },
      head: { at: neck, angle: pose.head ?? pose.torso },
      thigh: { at: hip, angle: leg[0] },
      shin: { at: knee, angle: leg[1] },
      foot: { at: ankle, angle: 0 },
      upperArm: { at: shoulder, angle: arm[0] },
      forearm: { at: elbow, angle: arm[1] },
    },
  };
}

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
