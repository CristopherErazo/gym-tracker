import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIGURES, LIMB, REP_MS, TEMPO, figureFor, heldBy, mixAngle, pointsOf, poseAt, repAt } from '../js/logic/figures.js';
import { PATTERNS } from '../js/logic/knowledge.js';
import { combineExercises } from '../js/logic/exercises.js';

const library = JSON.parse(readFileSync(new URL('../data/exercises.json', import.meta.url))).exercises;
const all = Object.entries(FIGURES);
const TS = Array.from({ length: 21 }, (_, i) => i / 20);
const near = (a, b, tolerance, message) => assert.ok(Math.abs(a - b) <= tolerance, `${message}: ${a} is not ${b} ± ${tolerance}`);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const eachFrame = (fn) => all.forEach(([id, f]) => TS.forEach((t) => {
  const pose = poseAt(f, t);
  fn(f, pointsOf(pose, f.view), pose, `${id} at ${t}`);
}));
const turn = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

test('every figure is complete: poses with the same keys, 2–3 tips, a known movement', () => {
  for (const [id, f] of all) {
    assert.match(id, /^[a-z][a-z-]*$/);
    assert.ok(f.label && ['side', 'front', 'back'].includes(f.view) && f.box.length === 4 && f.held.length, id);
    assert.ok(f.tips.length >= 2 && f.tips.length <= 3, `${id}: tips`);
    assert.ok(f.tips.every((x) => x.length <= 60), `${id}: short tips`);
    assert.ok(PATTERNS[f.pattern], `${id}: pattern`);
    assert.equal(f.poses.length, 2);
    const keys = f.poses.map((p) => Object.keys(p).filter((k) => k !== 'head').sort());
    assert.deepEqual(keys[0], keys[1], id);
  }
});

test('limbs keep their length and everything stays inside the picture and above the floor', () => {
  eachFrame((f, { points: p }, pose, at) => {
    const [upper = 1, fore = 1] = pose.armScale || [];
    const [thigh = 1, shin = 1] = pose.legScale || [];
    near(dist(p.shoulder, p.elbow), LIMB.upperArm * upper, 0.01, `${at} upper arm`);
    near(dist(p.elbow, p.hand), LIMB.forearm * fore, 0.01, `${at} forearm`);
    near(dist(p.hip, p.knee), LIMB.thigh * thigh, 0.01, `${at} thigh`);
    near(dist(p.knee, p.ankle), LIMB.shin * shin, 0.01, `${at} shin`);
    const [x, y, w, h] = f.box;
    for (const [name, [px, py]] of Object.entries(p)) {
      assert.ok(Number.isFinite(px) && px > x && px < x + w && py >= 4.5 && py < y + h, `${at}: ${name} ${px} ${py}`);
    }
  });
});

test('feet on the floor and hands on their path, at every moment', () => {
  eachFrame((f, { points: p }, pose, at) => {
    if (pose.foot) near(dist(p.ankle, pose.foot), 0, 0.01, `${at} foot`);
    if (f.poses[0].foot && f.moves !== 'feet' && f.pattern !== 'calf') assert.deepEqual(pose.foot, f.poses[0].foot, `${at} foot moves`);
    if (pose.hand) near(dist(p.hand, pose.hand), 0, 0.01, `${at} hand`);
    if (pose.handX !== undefined) near(p.hand[0], pose.handX, 0.01, `${at} hand line`);
  });
});

test('knees and elbows bend the right way, never backwards', () => {
  eachFrame((f, { limbs: l }, pose, at) => {
    if (f.view !== 'side') return;
    const knee = turn(l.thigh.angle, l.shin.angle);
    assert.ok(knee <= 0.01 && knee > -150, `${at}: knee ${knee}`);
    if (pose.handOn) return; // bar on the back: the elbows point down and out, towards the viewer
    const elbow = turn(l.upperArm.angle, l.forearm.angle);
    assert.ok(elbow >= -0.01 && elbow < 160, `${at}: elbow ${elbow}`);
  });
});

test('form: the bar stays over the feet, and close to the legs in the Romanian deadlift', () => {
  for (const t of TS) {
    const [barX] = pointsOf(poseAt(FIGURES.squat, t)).points.hand;
    assert.ok(barX > 0 && barX < 11, `squat at ${t}: bar at ${barX}`);
    const { hand, hip, knee, ankle } = pointsOf(poseAt(FIGURES['romanian-deadlift'], t)).points;
    // The leg at the height of the bar.
    const [a, b] = hand[1] > knee[1] ? [knee, hip] : [ankle, knee];
    const leg = a[0] + ((b[0] - a[0]) * (hand[1] - a[1])) / (b[1] - a[1]);
    assert.ok(hand[0] - leg > 5 && hand[0] - leg < 20, `deadlift at ${t}: ${hand[0] - leg} in front of the leg`);
  }
});

test('angles go the short way round', () => {
  assert.equal(mixAngle(350, 10, 0.5), 360);
  assert.equal(mixAngle(10, 350, 0.5), 0);
  assert.equal(mixAngle(-80, 60, 0.5), -10);
});

test('one rep: start, end, back again; lowering takes longer than lifting', () => {
  for (const [id, f] of all) {
    assert.equal(repAt(f, 0), 0, id);
    assert.equal(repAt(f, REP_MS), 0, id);
    const there = f.lowersFirst ? TEMPO.lower : TEMPO.lift;
    assert.equal(repAt(f, TEMPO.hold + there + 1), 1, id);
    near(repAt(f, TEMPO.hold + there / 2), 0.5, 0.001, id);
    for (let ms = 0; ms < 2 * REP_MS; ms += 16) near(repAt(f, ms), repAt(f, ms + 16), 0.03, `${id} jumps at ${ms}`);
  }
  assert.ok(TEMPO.lower > TEMPO.lift);
});

test('library exercises with a figure point to one of the same movement', () => {
  const found = library.map((e) => [e, figureFor(e)]).filter(([, id]) => id);
  assert.equal(found.length, 24);
  for (const [e, id] of found) assert.ok(FIGURES[id], `${e.id}: ${id}`);
  for (const e of library.filter((x) => ['lib-goblet-squat', 'lib-incline-db-press', 'lib-cable-curl', 'lib-pull-up', 'lib-face-pull'].includes(x.id))) assert.equal(figureFor(e), null, e.id);
});

test('own exercises: by the whole name and the equipment; better none than a wrong one', () => {
  const own = (name, type, more) => figureFor({ id: 'x', source: 'user', name, type, ...more });
  for (const [name, type, id] of [
    ['Flat barbell bench press', 'barbell', 'bench-press'], ['DB bench press', 'dumbbell', 'bench-press'],
    ['Wide-grip lat pulldown', 'cable', 'lat-pulldown'], ['Lat pull-down', 'machine', 'lat-pulldown'],
    ['Back squat', 'barbell', 'squat'], ['High bar squat', 'barbell', 'squat'],
    ['RDL', 'barbell', 'romanian-deadlift'], ['Romanian Deadlift (dumbbells)', 'dumbbell', 'romanian-deadlift'],
    ['Standing bicep curl', 'dumbbell', 'curl'], ['Barbell curls', 'barbell', 'curl'],
    ['Side lateral raise', 'dumbbell', 'lateral-raise'], ['Side raises', 'dumbbell', 'lateral-raise'],
    ['Declined ab crunch', 'bodyweight', 'decline-crunch'], ['Seated calve raise', 'dumbbell', 'seated-calf'],
    ['Standing calf raise', 'dumbbell', 'standing-calf'], ['Hip thrush', 'machine', 'hip-thrust'], ['Hack squad', 'machine', 'hack-squat'],
    ['Hammer curl', 'dumbbell', 'hammer-curl'], ['Chest-supported incline reverse fly', 'dumbbell', 'incline-reverse-fly'],
    ['Lying overhead pullover', 'dumbbell', 'pullover'], ['High to low (cable fly)', 'cable', 'high-low-fly'],
    ['Low to high (cable fly)', 'cable', 'low-high-fly'], ['Incline lever row', 'machine', 'lever-row'],
    ['Abdominal crunch', 'machine', 'machine-crunch'], ['Overhead tricep extension', 'dumbbell', 'overhead-extension'],
    ['Inclined shoulder press', 'machine', 'incline-shoulder-press'], ['Reverse curl', 'dumbbell', 'reverse-curl'],
  ]) assert.equal(own(name, type), id, name);
  for (const [name, type] of [
    ['Incline bench press', 'barbell'], ['Close-grip bench press', 'barbell'], ['Bench press', 'machine'], ['Bench dips', 'bodyweight'],
    ['Straight-arm pulldown', 'cable'], ['One-arm lat pulldown', 'cable'], ['Triceps pulldown', 'cable'], ['Pull-up', 'bodyweight'],
    ['Front squat', 'barbell'], ['Goblet squat', 'dumbbell'], ['Bulgarian split squat', 'dumbbell'],
    ['Deadlift', 'barbell'], ['Single-leg RDL', 'dumbbell'], ['Good morning', 'barbell'],
    ['Seated curl', 'dumbbell'], ['Leg curl', 'machine'], ['Preacher curl', 'barbell'], ['Cable curl', 'cable'], 
    ['Leg raise', 'bodyweight'], ['Seated lateral raise', 'dumbbell'], ['Cable lateral raise', 'cable'], ['Front raise', 'dumbbell'],
    ['Zorgblatt', 'other'], ['', 'barbell'],
  ]) assert.equal(own(name, type), null, name);
  assert.equal(own('Curl', 'dumbbell', { pattern: 'knee_flexion' }), null, 'the movement says otherwise');
  assert.equal(own('Curl', 'dumbbell', { pattern: 'elbow_flexion' }), 'curl');
  assert.equal(figureFor(undefined), null);
});

test("the user's choice wins, also on library exercises", () => {
  const pick = (id, figure) => figureFor(combineExercises(library, [{ id, source: 'library', figure }]).get(id));
  assert.equal(pick('lib-lat-pulldown', 'none'), null);
  assert.equal(pick('lib-goblet-squat', 'squat'), 'squat');
  assert.equal(pick('lib-lat-pulldown', undefined), 'lat-pulldown');
  assert.equal(pick('lib-lat-pulldown', 'from-a-newer-version'), 'lat-pulldown');
  assert.equal(pick('lib-lat-pulldown', 'toString'), 'lat-pulldown');
  assert.equal(figureFor({ name: 'Anything', type: 'other', figure: 'curl' }), 'curl');
  assert.equal(figureFor({ name: 'Curl', type: 'dumbbell', measure: 'cardio', figure: 'curl' }), null);
});

test('it holds the exercise\'s own equipment when there is a drawing for it', () => {
  assert.equal(heldBy(FIGURES['bench-press'], { type: 'dumbbell' }), 'dumbbell');
  assert.equal(heldBy(FIGURES.curl, { type: 'barbell' }), 'barbell');
  assert.equal(heldBy(FIGURES.curl, { type: 'cable' }), 'dumbbell');
  assert.equal(heldBy(FIGURES['lat-pulldown'], { type: 'machine' }), 'bar');
});
