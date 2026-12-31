// Draws the execution figures (js/logic/figures.js) as SVG and opens them in a sheet.
// Every limb is one fixed shape that is only moved and turned, so its length can't change.
import { isCardio } from '../logic/cardio.js';
import { FIGURES, LIMB, figureFor, heldBy, poseAt, pointsOf, repAt, phaseAt } from '../logic/figures.js';
import { REGION_IDS, muscleWeightsOf } from '../logic/muscles.js';
import { stepForLevel } from '../logic/coverage.js';
import { exerciseMap } from './bodymap.js';
import { muscleTags } from './muscle-picker.js';
import { esc, openSheet, closeSheet, $ } from './common.js';

const r1 = (n) => Math.round(n * 100) / 100;

// Every part is drawn along the x axis, from its joint (0,0) to the next one. In the side view +y is the back of the
// torso and the front of arms and legs (the figure faces +x). Muscles are drawn generously and clipped to the outline.
const T = LIMB.torso;
const SHAPES = {
  side: {
    torso: { d: 'M-7 -2C-8 5 -4 10.5 3 10.5C9 10.5 11 6.8 18 6.8C26 7.2 32 11.6 40 10C47 8.6 51 5 52 1L52 -4C49 -6 46 -6.2 43 -7.6C39 -12.4 31 -13 26 -10C20 -7.6 12 -7.2 5 -8.4C-1 -9.4 -6 -7 -7 -2Z',
      muscles: {
        chest: 'M27 -16C34 -16 43 -13 45 -7C40 -4 33 -3 28 -5C25 -8 25 -12 27 -16Z',
        abs: 'M3 -14L24.5 -14C24 -10 24 -6 25 -3.5C18 -3 10 -3 3 -4Z',
        obliques: 'M5 -2.5C11 -2 19 -2 27 -3.5C25 0 20 2 14 2C10 2 7 0 5 -2.5Z',
        lats: 'M14 3C22 0 33 -1 39 1C38 6 34 13 26 13C20 12 16 8 14 3Z',
        mid_back: 'M30 7C36 3 42 3 47 4L47 13C41 14 34 12 30 7Z',
        lower_back: 'M2 4C8 3 14 4 20 8L18 13L2 13Z',
        upper_traps: 'M41 1C45 -1 50 -1 54 0L54 12L46 10C44 8 42 5 41 1Z',
      } },
    head: { d: 'M0 5L0 -3.5L9 -4.2C10 -6 9.5 -8 11.5 -9.6C13 -11 15 -10 16.5 -11C18 -11.5 19 -14 21 -13C22 -11 23 -10.8 25 -10.2C31 -9 33.5 -4 33 1.5C32.5 8 27 11.5 21 11C15 10.5 12 7.5 9 5Z', muscles: {},
      extra: '<path class="hair" d="M25 -10.2C31 -9 34.5 -4 34 1.5C33.5 8.5 27 12.5 20 11.5C16 10.5 14 9 13.5 6C18 6.5 19 4 19.5 1.5C24 1 26 -4 25 -10.2Z"/><ellipse class="line" cx="19" cy="1" rx="2.6" ry="1.8"/>' },
    thigh: { d: 'M-4 -8.5C4 -10.5 12 -8.8 22 -7C28 -6 33 -5 37 -5C41 -4 41 4 37 5C33 5.5 30 7.5 24 9C15 11 4 10.5 -3 8C-8 5 -9 -6 -4 -8.5Z',
      muscles: {
        quads: 'M3 1C12 -1 24 0 33 2.5C34 6 30 10 24 12L3 12Z',
        hamstrings: 'M6 -2C16 -1 26 -1.5 35 -3L35 -12L6 -12Z',
        glutes: 'M-10 -12L6 -12C9 -7 8 -2 3 0C-2 1 -7 -1 -10 -3Z',
        adductors: 'M5 -0.8C14 -0.6 22 -0.4 30 0.4C22 1.4 12 0.6 5 -0.8Z',
      } },
    shin: { d: 'M0 -5.2C5 -8 12 -8.6 18 -6.4C25 -4.4 31 -3 37 -3C40 -2 40 2.5 37 3C28 3.4 18 4.4 8 5C3 5.8 -2 5 -3.5 2C-4.5 -1 -3 -4 0 -5.2Z',
      muscles: { calves: 'M2 -1C8 -0.5 15 -1.5 23 -4L23 -11L2 -11Z' } },
    foot: { d: 'M-5 -5L16 -5C19 -5 19 -1.6 16 -0.6L5 3C2 5 -3 4.6 -4.6 2C-6 0 -6.2 -3 -5 -5Z', muscles: {}, shoe: true,
      extra: '<path class="sole" d="M-5.4 -5H17.4"/>' },
    upperArm: { d: 'M-4 -5.6C0 -8 8 -6.6 13 -5.4C19 -5.6 23 -4.2 27 -3.8C30 -2.5 30 2.5 27 3.8C22 4.6 19 6 13 5.6C9 5.2 6 7.6 0 7.2C-6 6 -7 -3 -4 -5.6Z',
      muscles: {
        front_delts: 'M-8 9L9 9C11 5 8 2.6 4 2.4C0 2.2 -4 2.6 -8 3Z',
        side_delts: 'M-8 3C-4 2.6 1 2.2 5 2.4C9 1.6 12 0 13 -0.8C9 -1.8 2 -2.4 -8 -2.6Z',
        rear_delts: 'M-8 -2.6C-3 -2.4 3 -2 8 -1.8C10 -4 9 -7 7 -9L-8 -9Z',
        biceps: 'M9 2.5C14 1 21 0.5 26 1L26 8L9 8Z',
        triceps: 'M8 -1.5C14 -1 20 -0.6 26 -1.2L26 -8L8 -8Z',
      } },
    forearm: { d: 'M-1 -3.8C4 -5.6 9 -5 15 -3.6L26 -2.4C28 -1.8 28 1.8 26 2.4L14 3.8C9 5 4 5 -1 3.8C-4 2 -4 -2 -1 -3.8Z',
      muscles: { forearms: 'M1 -6C8 -5 14 -2 20 0C14 2 8 5 1 6Z' }, extra: '<circle class="hand" cx="26.6" cy="0" r="3.7"/>' },
  },
  front: {
    torso: { d: 'M-9 0C-8 4 -3 10 3 11.5C8 12 10 10 17 10.5C26 12 32 16 38 18.5C43 20 47.5 17 48 11C49 7 52 5 53 3L53 -3C52 -5 49 -7 48 -11C47.5 -17 43 -20 38 -18.5C32 -16 26 -12 17 -10.5C10 -10 8 -12 3 -11.5C-3 -10 -8 -4 -9 0Z',
      muscles: {
        chest: 'M28 0.6C36 0.6 41 1 44 3C45 9 44 14 40 17C34 17 29 12 28 7ZM28 -0.6C36 -0.6 41 -1 44 -3C45 -9 44 -14 40 -17C34 -17 29 -12 28 -7Z',
        abs: 'M3 0.5H26.5V6C18 7 10 6 3 4ZM3 -0.5H26.5V-6C18 -7 10 -6 3 -4Z',
        obliques: 'M5 6C11 7 18 7.5 27 8L31 17L5 15ZM5 -6C11 -7 18 -7.5 27 -8L31 -17L5 -15Z',
        lats: 'M28 11.5C32 12.5 36 15 40 18L28 20ZM28 -11.5C32 -12.5 36 -15 40 -18L28 -20Z',
        upper_traps: 'M45 3C48 4 50 4 54 2L54 8L47 15C45 11 44 7 45 3ZM45 -3C48 -4 50 -4 54 -2L54 -8L47 -15C45 -11 44 -7 45 -3Z',
      } },
    head: { d: 'M0 4L0 -4L9 -4.4C11 -8 15 -10 21 -10C29 -10 33.5 -5.5 33.5 0C33.5 5.5 29 10 21 10C15 10 11 8 9 4.4Z', muscles: {},
      extra: '<path class="hair" d="M24 -10C30 -9 34.5 -5.5 34.5 0C34.5 5.5 30 9 24 10C27 5 28 2 27.5 0C28 -2 27 -5 24 -10Z"/>' },
    thigh: { d: 'M-3 -7.5C6 -9 14 -8 24 -6.5C30 -6 34 -5 37 -4.8C41 -3.5 41 3.5 37 4.8C30 6 22 8.6 13 9.6C5 10.5 -3 9 -5 4C-6 -1 -5.5 -6 -3 -7.5Z',
      muscles: {
        quads: 'M3 -1C12 -2.6 24 -2 33 -0.5C32 6 24 11 12 12L3 12Z',
        adductors: 'M0 -2.4C8 -3.6 16 -3.4 23 -2L23 -11L0 -11Z',
        abductors: 'M-6 6C0 6.6 8 8.2 14 12L-6 12Z',
      } },
    shin: { d: 'M0 -5C6 -7 13 -7.4 19 -5.4C26 -3.6 31 -3 37 -3C40 -2 40 2 37 3C31 3 26 3.6 19 5.4C13 7.4 6 7 0 5C-3 3 -3 -3 0 -5Z',
      muscles: { calves: 'M3 1.5C10 2.5 16 2.5 23 1L23 9L3 9ZM3 -1.5C10 -2.5 16 -2.5 23 -1L23 -9L3 -9Z' } },
    foot: { d: 'M-4 3C-4 6 4 6 4 3L8.5 -2C10.500 -5 8 -5.500 6 -5.5L-3 -5.5C-6 -5.500 -5.5 -3 -5 -1Z', muscles: {}, shoe: true,
      extra: '<path class="sole" d="M-4.5 -5.5H8"/>' },
    upperArm: { d: 'M-4 -5C1 -7 8 -5.6 14 -5C19 -5 23 -4 27 -3.6C30 -2.5 30 2.5 27 3.600C22 4.4 19 5.6 13 5.6C9 6 5 8.6 -1 7.6C-6 5.5 -7 -2.5 -4 -5Z',
      muscles: {
        side_delts: 'M-8 -0.6C0 0.4 8 1 13 0.6C11 6 6 10 -8 10Z',
        front_delts: 'M-8 -0.6C0 0.4 6 0.8 11 0.4C8 -2 4 -7 -8 -8Z',
        biceps: 'M11 -1C16 -2.4 22 -1.8 26 -0.6C22 3 16 3.4 11 2Z',
        triceps: 'M10 3.2C16 4.2 22 3 27 1.6L27 8L10 8Z',
      } },
    forearm: { d: 'M-1 -3.8C4 -5.6 9 -5 15 -3.600L26 -2.400C28 -1.800 28 1.800 26 2.400L14 3.800C9 5 4 5 -1 3.800C-4 2 -4 -2 -1 -3.800Z',
      muscles: { forearms: 'M1 -6C8 -5 14 -2 20 0C14 2 8 5 1 6Z' }, extra: '<circle class="hand" cx="26.6" cy="0" r="3.7"/>' },
  },
};

// The other arm and leg: a little further away in the side view, mirrored in the front view.
const FAR = [5, 3];
SHAPES.back = {
  ...SHAPES.front,
  torso: { d: SHAPES.front.torso.d, muscles: {
    upper_traps: 'M36 0L44 3L47 12L54 4V-4L47 -12L44 -3Z',
    mid_back: 'M27 0L36 0.5L43 3L40 12L32 9ZM27 0L36 -0.5L43 -3L40 -12L32 -9Z',
    lats: 'M12 2L27 1L33 10L36 20L22 16ZM12 -2L27 -1L33 -10L36 -20L22 -16Z',
    lower_back: 'M5 0.5L18 0.5L14 7L5 6ZM5 -0.5L18 -0.5L14 -7L5 -6Z',
    glutes: 'M4 0.5C8 5 6 12 -12 14L-12 0.5ZM4 -0.5C8 -5 6 -12 -12 -14L-12 -0.5Z',
  } },
  head: { d: SHAPES.front.head.d, muscles: {}, extra: '<path class="hair" d="M10 -7C14 -11 33.5 -12 33.5 0C33.5 12 14 11 10 7C15 4 15 -4 10 -7Z"/>' },
  thigh: { d: SHAPES.front.thigh.d, muscles: { hamstrings: 'M4 -2C14 -3 26 -2 35 -0.5C32 6 24 10 12 11L4 12Z', glutes: 'M-8 -11L6 -11C8 -2 6 6 2 11L-8 11Z', adductors: 'M0 -3C8 -4 16 -3.4 23 -2L23 -11L0 -11Z' } },
  upperArm: { d: SHAPES.front.upperArm.d, muscles: { side_delts: 'M-8 -0.6C0 0.4 8 1 13 0.6C11 6 6 10 -8 10Z', rear_delts: 'M-8 -0.6C0 0.4 6 0.8 11 0.4C8 -2 4 -7 -8 -8Z', triceps: 'M10 -1C16 -2.4 22 -1.8 26 -0.6C22 4 16 4.4 10 2Z' } },
};

const ARM = ['upperArm', 'forearm'];
const LEG = ['foot', 'shin', 'thigh'];
const BODY = ['torso', 'head'];

const place = ({ at, angle, scale = 1 }) => `translate(${r1(at[0])} ${r1(at[1])}) rotate(${r1(angle)})${scale === 1 ? '' : ` scale(${r1(scale)} 1)`}`;
const placeFar = ({ at, angle, scale }, front) => (front
  ? `scale(-1 1) ${place({ at, angle, scale })}`
  : place({ at: [at[0] + FAR[0], at[1] + FAR[1]], angle, scale }));

const HELD = {
  barbell: { near: [-1.5, -1], far: [FAR[0] * 1.7, FAR[1] * 1.7], html: '<circle class="plate" r="15"/><circle class="ring" r="11.5"/><circle class="iron" r="5"/><circle class="steel" r="2.4"/>' },
  grip: { near: [0, 0], far: FAR, html: '<circle class="plate" r="3.8"/><circle class="steel" r="1.4"/>' },
  // Seen from the side, turned with the forearm.
  hammer: { near: [0, 0], far: FAR, html: '<path class="bar" d="M-9 0H9"/><rect class="plate" x="-12" y="-6" width="5.5" height="12" rx="1.5"/><rect class="plate" x="6.5" y="-6" width="5.5" height="12" rx="1.5"/>' },
  dumbbell: { near: [0, 0], far: FAR, html: '<path class="plate" d="M7.5 0L3.75 6.5H-3.75L-7.5 0L-3.75 -6.5H3.75Z"/><circle class="ring" r="4.2"/><circle class="steel" r="2"/>' },
};

const upholstery = (x, y, w) => `<rect class="pad" x="${x}" y="${y - 7}" width="${w}" height="7" rx="3.5"/><path class="shine" d="M${x + 4} ${y - 1.8}H${x + w - 4}"/>`;
const foot = (x) => `<path class="frame" d="M${x - 6} 1.5H${x + 6}"/>`;

const rollerHtml = (x, y) => `<circle class="pad" cx="${x}" cy="${y}" r="6"/><circle class="steel" cx="${x}" cy="${y}" r="1.8"/>`;
const padHtml = ([[x1, y1], [x2, y2]]) => `<path class="cushion" d="M${x1} ${y1}L${x2} ${y2}"/>`;

// Where a prop that moves with the body is: a joint, `out` to the side of its limb, plus `at`.
function followAt(p, { points, limbs }) {
  if (p.type === 'pad') return points[p.follow];
  const side = ((limbs[p.limb].angle + 90) * Math.PI) / 180;
  return [points[p.follow][0] + p.out * Math.cos(side) + p.at[0], points[p.follow][1] + p.out * Math.sin(side) + p.at[1]];
}

function propHtml(p, i) {
  if (p.follow) return `<g data-follow="${i}">${p.type === 'pad' ? padHtml(p.line) : rollerHtml(0, 0)}</g>`;
  if (p.type === 'bench') {
    const [a, b] = [p.x + 11, p.x + p.w - 14];
    return `<path class="frame" d="M${a} ${p.y - 6}V2M${b} ${p.y - 6}V2M${a} 12H${b}"/>${foot(a)}${foot(b)}${upholstery(p.x, p.y, p.w)}`;
  }
  if (p.type === 'seat') return `<path class="frame" d="M${p.x + p.w / 2} ${p.y - 6}V2"/>${foot(p.x + p.w / 2)}${upholstery(p.x, p.y, p.w)}`;
  if (p.type === 'kneepad') return rollerHtml(p.x, p.y);
  if (p.type === 'roller') return rollerHtml(...p.at);
  if (p.type === 'pad') return padHtml(p.line);
  if (p.type === 'frame') return `<path class="frame" d="${p.d}"/>`;
  if (p.type === 'block') return `<rect class="pad" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="2"/>`;
  if (p.type === 'lever') return `<path class="frame" data-lever="${p.x} ${p.y}"/>${rollerHtml(p.x, p.y)}`;
  if (p.type === 'cable') {
    const plates = (from, n) => Array.from({ length: n }, (_, k) => `<rect class="plate" x="${p.post - 9}" y="${from + k * 6}" width="18" height="5" rx="1.2"/>`).join('');
    // The top plates move with the handle, the rest stays.
    return `<path class="frame" d="M${p.post} 2V${p.y + 5}H${p.x}M${p.post} 56H27"/>${foot(p.post)}${plates(3, 3)}<g data-stack>${plates(21, 3)}</g>`;
  }
  return '';
}

// The way the hands go, with an arrow head where the lifting ends.
function trace(figure) {
  const of = figure.traceOf || 'hand';
  const points = Array.from({ length: 21 }, (_, i) => { const at = pointsOf(poseAt(figure, i / 20), figure.view); return of === 'grip' ? at.grip : at.points[of]; });
  if (figure.lowersFirst) points.reverse();
  const [tip, before] = [points[20], points[18]];
  if (Math.hypot(tip[0] - points[0][0], tip[1] - points[0][1]) < 8) return '';
  const angle = (Math.atan2(tip[1] - before[1], tip[0] - before[0]) * 180) / Math.PI;
  const line = (list, flip) => `<path class="trace" d="M${list.map((q) => `${r1(flip * q[0])} ${r1(q[1])}`).join('L')}"/>`;
  const one = (flip) => `${line(points, flip)}<path class="arrow" transform="translate(${r1(flip * tip[0])} ${r1(tip[1])}) rotate(${r1(flip < 0 ? 180 - angle : angle)})" d="M3 0L-4 4L-4 -4Z"/>`;
  return figure.view === 'side' ? one(1) : one(1) + one(-1);
}

// Light from above on every part; the clip shapes keep the muscles inside the outline.
const defs = (view) => `<defs><linearGradient id="fig-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".75" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
  ${Object.entries(SHAPES[view]).map(([name, shape]) => `<clipPath id="fig-${view}-${name}"><path d="${shape.d}"/></clipPath>`).join('')}</defs>`;

// The drawing without positions: moveTo() sets them.
export function drawing(id, ex) {
  const figure = FIGURES[id];
  const shapes = SHAPES[figure.view];
  const front = figure.view !== 'side';
  const held = heldBy(figure, ex);
  // Limbs that belong together: first all outlines, then all fills, so the joints show no seams.
  const chain = (names, far) => {
    const g = (name, inner) => `<g data-limb="${far ? 'far-' : ''}${name}">${inner}</g>`;
    const faded = far && !front;
    const detail = (name) => {
      const { d, muscles, extra = '' } = shapes[name];
      const parts = faded ? '' : Object.entries(muscles).map(([region, m]) => `<path class="muscle" style="fill:var(--m-${region},var(--fig-muscle))" d="${m}"/>`).join('');
      return `${parts ? `<g clip-path="url(#fig-${figure.view}-${name})">${parts}</g>` : ''}<path fill="url(#fig-shade)" d="${d}"/>${extra}`;
    };
    return `<g class="chain${faded ? ' far' : ''}">${names.map((n) => g(n, `<path class="edge" d="${shapes[n].d}"/>`)).join('')}${
      names.map((n) => g(n, `<path class="${shapes[n].shoe ? 'shoe' : 'limb'}" d="${shapes[n].d}"/>`)).join('')}${names.map((n) => g(n, detail(n))).join('')}</g>`;
  };
  const disc = (which, more = '') => (HELD[held] ? `<g data-held="${which}" class="held ${held}${more}">${HELD[held].html}</g>` : '');
  const cable = figure.props.find((p) => p.type === 'cable');
  const pulleys = figure.props.filter((p) => p.type === 'pulley');
  const sides = front ? [1, -1] : [1];
  // Props in one layer; on front and back views the other side is the mirror image.
  const props = (inFront) => sides.map((k) => `<g${k < 0 ? ' transform="scale(-1 1)"' : ''}>${figure.props.map((p, i) => (!!p.front === inFront
    && (k > 0 || p.follow || p.type === 'frame' || p.type === 'pulley') ? propHtml(p, i) : '')).join('')}</g>`).join('');
  const lines = pulleys.flatMap((p) => sides.map((k) => `<path class="cable" data-pulley="${p.x} ${p.y} ${k}"/><circle class="pulley" cx="${k * p.x}" cy="${p.y}" r="5"/><circle class="steel" cx="${k * p.x}" cy="${p.y}" r="1.6"/>`)).join('');
  const [x, y, w, h] = figure.box;
  return `<svg class="figure" data-figure="${id}" viewBox="${x} ${-(y + h)} ${w} ${h + 6}" aria-hidden="true">${defs(figure.view)}<g transform="scale(1 -1)">
    <ellipse class="shadow" cx="${x + w / 2}" cy="0" rx="${w * 0.34}" ry="3"/>
    <path class="floor" d="M${x + 4} 0H${x + w - 4}"/>
    ${front ? '' : disc('far', ' far')}
    ${front ? '' : chain(ARM, true)}${chain(LEG, true)}
    ${props(false)}${lines}
    ${cable ? `<path class="cable" data-cable="${cable.x} ${cable.y}"/><circle class="pulley" cx="${cable.x}" cy="${cable.y}" r="5"/><circle class="steel" cx="${cable.x}" cy="${cable.y}" r="1.6"/>` : ''}
    ${front ? chain(LEG) + chain(BODY) : chain(BODY) + chain(LEG)}
    ${held === 'bar' ? '<path class="handle" data-handle/>' : ''}
    ${front ? chain(ARM, true) : ''}${chain(ARM)}
    ${props(true)}${disc('near')}${front ? disc('far') : ''}${trace(figure)}</g></svg>`;
}

// Moves the figure to t (0 = start pose, 1 = end pose).
export function moveTo(svg, t) {
  const figure = FIGURES[svg.dataset.figure];
  const front = figure.view !== 'side';
  const at = pointsOf(poseAt(figure, t), figure.view);
  const { limbs, grip: hand } = at;
  for (const el of svg.querySelectorAll('[data-limb]')) {
    const far = el.dataset.limb.startsWith('far-');
    const name = far ? el.dataset.limb.slice(4) : el.dataset.limb;
    const own = far && limbs[`far${name[0].toUpperCase()}${name.slice(1)}`]; // the other side has its own pose
    el.setAttribute('transform', own ? place(own) : far ? placeFar(limbs[name], front) : place(limbs[name]));
  }
  for (const el of svg.querySelectorAll('[data-held]')) {
    const far = el.dataset.held === 'far';
    const kind = Object.keys(HELD).find((k) => el.classList.contains(k));
    const [dx, dy] = front ? [0, 0] : HELD[kind][el.dataset.held];
    const turn = kind === 'hammer' ? ` rotate(${r1(limbs.forearm.angle + 90)})` : '';
    // A one-sided exercise has nothing in the other hand.
    el.style.display = far && limbs.farForearm ? 'none' : '';
    el.setAttribute('transform', `translate(${r1((front && far ? -hand[0] : hand[0]) + dx)} ${r1(hand[1] + dy)})${turn}`);
  }
  for (const el of svg.querySelectorAll('[data-follow]')) {
    const [x, y] = followAt(figure.props[el.dataset.follow], at);
    el.setAttribute('transform', `translate(${r1(x)} ${r1(y)})`);
  }
  for (const el of svg.querySelectorAll('[data-lever]')) el.setAttribute('d', `M${el.dataset.lever}L${r1(hand[0])} ${r1(hand[1])}`);
  for (const el of svg.querySelectorAll('[data-pulley]')) {
    const [x, y, k] = el.dataset.pulley.split(' ').map(Number);
    el.setAttribute('d', `M${k * x} ${y}L${r1(k * hand[0])} ${r1(hand[1])}`);
  }
  const cable = svg.querySelector('[data-cable]');
  if (cable) {
    const mid = [hand[0] + FAR[0] / 2, hand[1] + FAR[1] / 2];
    cable.setAttribute('d', `M${cable.dataset.cable}L${r1(mid[0])} ${r1(mid[1])}`);
    svg.querySelector('[data-handle]').setAttribute('d', `M${r1(mid[0] - FAR[0] * 1.8)} ${r1(mid[1] - FAR[1] * 1.8)}L${r1(mid[0] + FAR[0] * 1.8)} ${r1(mid[1] + FAR[1] * 1.8)}`);
    const [px, py] = cable.dataset.cable.split(' ').map(Number);
    const rest = pointsOf(poseAt(figure, 0), figure.view).points.hand;
    const pulled = Math.hypot(mid[0] - px, mid[1] - py) - Math.hypot(rest[0] + FAR[0] / 2 - px, rest[1] + FAR[1] / 2 - py);
    svg.querySelector('[data-stack]')?.setAttribute('transform', `translate(0 ${r1(Math.max(0, pulled * 0.6))})`);
  }
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const PHASES = { lift: 'Lift', lower: 'Lower slowly', hold: 'Hold' };

// Runs until the drawing leaves the page (sheet closed or replaced). The browser gives no frames in the background,
// so nothing runs there; the cap on dt makes it go on where it was.
function play(svg, isPlaying, caption) {
  const figure = FIGURES[svg.dataset.figure];
  let ms = 0;
  let last = null;
  let next = 0;
  const frame = (now) => {
    if (!svg.isConnected || !isPlaying()) return;
    ms += Math.min(100, now - (last ?? now));
    last = now;
    moveTo(svg, repAt(figure, ms));
    const text = PHASES[phaseAt(figure, ms)];
    if (caption && caption.textContent !== text) caption.textContent = text;
    next = requestAnimationFrame(frame);
  };
  return () => { cancelAnimationFrame(next); last = null; next = requestAnimationFrame(frame); };
}

// A small still picture for lists: the figure halfway through a rep, else the muscle map. Tapping a figure plays it.
// Call paintThumbs() once the HTML is on the page.
export function thumb(ex) {
  if (!ex) return '';
  if (isCardio(ex)) return '<span class="thumb" aria-hidden="true">🏃</span>';
  const id = figureFor(ex);
  if (!id) return `<span class="thumb">${exerciseMap(muscleWeightsOf(ex))}</span>`;
  return `<button class="thumb" data-thumb="${esc(ex.id)}" style="${muscleColors(ex)}" aria-label="How to do ${esc(ex.name)}">${drawing(id, ex)}</button>`;
}

export const paintThumbs = (root) => root.querySelectorAll('.thumb .figure').forEach((svg) => moveTo(svg, 0.5));

// ▶ for an exercise that has a figure, else nothing.
export const figureButton = (ex, cls = '') => (figureFor(ex) ? `<button class="fig-btn ${cls}" data-act="figure">▶ How to do it</button>` : '');

// Colours for the muscles of an exercise, as on the body map.
export function muscleColors(ex) {
  const weights = muscleWeightsOf(ex);
  return REGION_IDS.filter((r) => stepForLevel(weights[r])).map((r) => `--m-${r}:var(--bm-${stepForLevel(weights[r])})`).join(';');
}

// The figure large, with tips and muscles.
export function openFigure(ex) {
  const id = figureFor(ex);
  if (!id) return;
  const { label, tips } = FIGURES[id];
  const weights = muscleWeightsOf(ex);
  const still = reducedMotion();
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${esc(ex.name)}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">
      <div class="figures${still ? ' two' : ''}" role="img" aria-label="Figure: ${esc(label)}" style="${muscleColors(ex)}">
        ${still ? `<div>${drawing(id, ex)}<span>Start</span></div><div>${drawing(id, ex)}<span>End</span></div>` : drawing(id, ex)}</div>
      ${still ? '' : '<div class="row"><b class="grow fig-phase" aria-hidden="true"></b><button data-x="play">⏸ Pause</button></div>'}
      <ul class="tips">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="fig-muscles">${exerciseMap(weights, { cls: 'mini' })}<div>${muscleTags(weights)}</div></div>
    </div>`);
  const drawings = sheet.querySelectorAll('.figure');
  drawings.forEach((svg, i) => moveTo(svg, i));
  let playing = !still;
  const resume = still ? null : play(drawings[0], () => playing, $('.fig-phase', sheet));
  resume?.();
  const toggle = () => {
    playing = !playing;
    $('[data-x="play"]', sheet).textContent = playing ? '⏸ Pause' : '▶ Play';
    if (playing) resume();
  };
  sheet.onclick = (e) => {
    if (e.target.closest('[data-x="close"]')) closeSheet();
    else if (!still && e.target.closest('[data-x="play"], .figures')) toggle();
  };
}
