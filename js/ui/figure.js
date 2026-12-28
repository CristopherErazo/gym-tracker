// Draws the execution figures (js/logic/figures.js) as SVG and opens them in a sheet.
// Every limb is one fixed shape that is only moved and turned, so its length can't change.
import { FIGURES, LIMB, figureFor, heldBy, poseAt, pointsOf, repAt } from '../logic/figures.js';
import { REGION_IDS, muscleWeightsOf } from '../logic/muscles.js';
import { stepForLevel } from '../logic/coverage.js';
import { exerciseMap } from './bodymap.js';
import { muscleTags } from './muscle-picker.js';
import { esc, openSheet, closeSheet, $ } from './common.js';

const r1 = (n) => Math.round(n * 100) / 100;

// Outline of a limb from (0,0) to (length,0), with radius a at the start and b at the end.
function limb(length, a, b) {
  const s = (a - b) / length;
  const c = Math.sqrt(1 - s * s);
  return `M${r1(a * s)} ${r1(a * c)}A${a} ${a} 0 1 1 ${r1(a * s)} ${r1(-a * c)}L${r1(length + b * s)} ${r1(-b * c)}A${b} ${b} 0 0 1 ${r1(length + b * s)} ${r1(b * c)}Z`;
}
// A muscle: a slim oval along the limb from x1 to x2, `y` to the side (side view: + is the back), h = half thickness.
const oval = (x1, x2, y, h) => `M${x1} ${y}C${r1(mix(x1, x2, 0.2))} ${y + h * 1.33} ${r1(mix(x1, x2, 0.8))} ${y + h * 1.33} ${x2} ${y}C${r1(mix(x1, x2, 0.8))} ${y - h * 1.33} ${r1(mix(x1, x2, 0.2))} ${y - h * 1.33} ${x1} ${y}Z`;
const mix = (a, b, t) => a + (b - a) * t;

const T = LIMB.torso;
// Shapes along the x axis of each limb, and the muscles visible on it (coloured like the body map).
const SHAPES = {
  side: {
    torso: { d: `M-6 -4C-7 4 -5 10 3 10C10 9.5 14 7 20 7.5C28 8.5 34 11 42 8.5C50 5 50 -4 45 -6.5C40 -10 34 -10.5 28 -9.5C20 -8 10 -8 2 -8C-3 -8 -6 -7 -6 -4Z`,
      muscles: { chest: oval(26, 43, -6, 3.6), abs: oval(5, 25, -5.4, 2.2), obliques: oval(6, 22, 0, 2.2), lats: oval(14, 38, 4.6, 3.4), mid_back: oval(27, 41, 7, 2), lower_back: oval(6, 20, 5, 2), upper_traps: oval(39, 49, 5.5, 2) } },
    head: { d: `M4 5L4 -4.5L12 -5C9 -9 12 -11.5 17 -11L19 -13L21 -11C29 -10.5 32 -5 31.500 1C31 8 26 11 20 10.500C14 10 11 7 10 5Z`, muscles: {} },
    thigh: { d: limb(LIMB.thigh, 9, 6), muscles: { quads: oval(5, 34, 4, 3), hamstrings: oval(7, 34, -4, 2.8), glutes: oval(-7, 8, -4.500, 3.6) } },
    shin: { d: limb(LIMB.shin, 5.8, 3.6), muscles: { calves: oval(2, 20, -2.6, 2.6) } },
    foot: { d: 'M-5.500 -5L15 -5C17.500 -5 17 -1.500 14 -1L4 3.500C1 4.500 -3 4 -4.500 1C-5.500 -1 -6 -3 -5.500 -5Z', muscles: {} },
    upperArm: { d: limb(LIMB.upperArm, 6.2, 4.4), muscles: { front_delts: oval(-5, 8, 2.8, 2.4), side_delts: oval(-5, 9, 0, 2.2), rear_delts: oval(-5, 8, -2.8, 2.4), biceps: oval(8, 25, 2.2, 2.3), triceps: oval(6, 25, -2.4, 2.3) } },
    forearm: { d: limb(LIMB.forearm, 4.4, 3.4), muscles: { forearms: oval(2, 18, 0, 2.4) } },
  },
  front: {
    torso: { d: `M-7 -14C-8 -8 -8 8 -7 14C2 16 10 11.500 18 12C26 13 32 15 36 19C42 21 47 17 48 9L50 4L50 -4L48 -9C47 -17 42 -21 36 -19C32 -15 26 -13 18 -12C10 -11.500 2 -16 -7 -14Z`,
      muscles: { chest: oval(28, 39, 7, 4) + oval(28, 39, -7, 4), abs: oval(4, 26, 0, 4), obliques: oval(6, 22, 9, 1.8) + oval(6, 22, -9, 1.8), upper_traps: oval(43, 49, 7, 1.8) + oval(43, 49, -7, 1.8) } },
    head: { d: 'M3 4.500L3 -4.500L11 -4.500C13 -8 17 -9 21 -9C28 -9 32 -5 32 0C32 5 28 9 21 9C17 9 13 8 11 4.500Z', muscles: {} },
    thigh: { d: limb(LIMB.thigh, 8.5, 6), muscles: { quads: oval(4, 33, 0, 4) } },
    shin: { d: limb(LIMB.shin, 5.8, 3.6), muscles: { calves: oval(3, 19, 3, 1.8) } },
    foot: { d: 'M-3.600 2C-3.600 5 3.600 5 3.600 2L8 -2.500C9.500 -5 8 -5 6 -5L-3 -5C-5.500 -5 -5 -3 -4.500 -1Z', muscles: {} },
    upperArm: { d: limb(LIMB.upperArm, 6.4, 4.4), muscles: { side_delts: oval(-5, 11, 2.4, 2.8), front_delts: oval(-4, 9, -2.6, 2), biceps: oval(10, 25, -0.5, 2.4) } },
    forearm: { d: limb(LIMB.forearm, 4.4, 3.4), muscles: { forearms: oval(2, 18, 0, 2.2) } },
  },
};

// The other arm and leg: a little further away in the side view, mirrored in the front view.
const FAR = [5, 3];
const ARM = ['upperArm', 'forearm'];
const LEG = ['foot', 'shin', 'thigh'];
const BODY = ['torso', 'head'];

const place = ({ at, angle }) => `translate(${r1(at[0])} ${r1(at[1])}) rotate(${r1(angle)})`;
const placeFar = ({ at, angle }, front) => (front
  ? `scale(-1 1) ${place({ at, angle })}`
  : place({ at: [at[0] + FAR[0], at[1] + FAR[1]], angle }));

const HELD = {
  barbell: { near: [-1.5, -1], far: [FAR[0] * 1.7, FAR[1] * 1.7], r: 15, hub: 2.6 },
  dumbbell: { near: [0, 0], far: FAR, r: 7, hub: 2.2 },
};

function propHtml(p) {
  if (p.type === 'bench') return `<g class="prop"><path d="M${p.x + 10} ${p.y - 6}V2M${p.x + p.w - 14} ${p.y - 6}V2"/><rect class="pad" x="${p.x}" y="${p.y - 7}" width="${p.w}" height="7" rx="3"/></g>`;
  if (p.type === 'seat') return `<g class="prop"><path d="M${p.x + p.w / 2} ${p.y - 6}V2"/><rect class="pad" x="${p.x}" y="${p.y - 7}" width="${p.w}" height="7" rx="3"/></g>`;
  if (p.type === 'kneepad') return `<circle class="pad" cx="${p.x}" cy="${p.y}" r="5.500"/>`;
  if (p.type === 'cable') return `<g class="prop"><path d="M${p.post} 2V${p.y + 5}H${p.x}"/><path d="M${p.post} 56H27"/></g>`;
  return '';
}

// The drawing without positions: moveTo() sets them.
export function drawing(id, ex) {
  const figure = FIGURES[id];
  const shapes = SHAPES[figure.view];
  const front = figure.view === 'front';
  const held = heldBy(figure, ex);
  // Limbs that belong together: first all outlines, then all fills, so the joints show no seams.
  const chain = (names, far) => {
    const g = (name, inner) => `<g data-limb="${far ? 'far-' : ''}${name}">${inner}</g>`;
    const muscles = (name) => (far && !front ? '' : Object.entries(shapes[name].muscles).map(([region, d]) => `<path style="fill:var(--m-${region},none)" d="${d}"/>`).join(''));
    return `<g class="chain${far && !front ? ' far' : ''}">${names.map((n) => g(n, `<path class="edge" d="${shapes[n].d}"/>`)).join('')}${
      names.map((n) => g(n, `<path class="limb" d="${shapes[n].d}"/>`)).join('')}${names.map((n) => g(n, muscles(n))).join('')}</g>`;
  };
  const disc = (which, more = '') => (HELD[held] ? `<g data-held="${which}" class="held ${held}${more}"><circle r="${HELD[held].r}"/><circle class="hub" r="${HELD[held].hub}"/></g>` : '');
  const cable = figure.props.find((p) => p.type === 'cable');
  const [x, y, w, h] = figure.box;
  return `<svg class="figure" data-figure="${id}" viewBox="${x} ${-(y + h)} ${w} ${h + 6}" aria-hidden="true"><g transform="scale(1 -1)">
    <path class="floor" d="M${x + 4} 0H${x + w - 4}"/>
    ${front ? '' : disc('far', ' far')}
    ${front ? '' : chain(ARM, true)}${chain(LEG, true)}
    ${figure.props.map(propHtml).join('')}
    ${cable ? `<path class="cable" data-cable="${cable.x} ${cable.y}"/><circle class="pulley" cx="${cable.x}" cy="${cable.y}" r="5"/>` : ''}
    ${front ? chain(LEG) + chain(BODY) : chain(BODY) + chain(LEG)}
    ${held === 'bar' ? '<path class="handle" data-handle/>' : ''}
    ${front ? chain(ARM, true) : ''}${chain(ARM)}
    ${disc('near')}${front ? disc('far') : ''}</g></svg>`;
}

// Moves the figure to t (0 = start pose, 1 = end pose).
export function moveTo(svg, t) {
  const figure = FIGURES[svg.dataset.figure];
  const front = figure.view === 'front';
  const { limbs, points: { hand } } = pointsOf(poseAt(figure, t), figure.view);
  for (const el of svg.querySelectorAll('[data-limb]')) {
    const far = el.dataset.limb.startsWith('far-');
    const l = limbs[far ? el.dataset.limb.slice(4) : el.dataset.limb];
    el.setAttribute('transform', far ? placeFar(l, front) : place(l));
  }
  for (const el of svg.querySelectorAll('[data-held]')) {
    const far = el.dataset.held === 'far';
    const h = HELD[el.classList.contains('barbell') ? 'barbell' : 'dumbbell'];
    const [dx, dy] = front ? [0, 0] : h[el.dataset.held];
    el.setAttribute('transform', `translate(${r1((front && far ? -hand[0] : hand[0]) + dx)} ${r1(hand[1] + dy)})`);
  }
  const cable = svg.querySelector('[data-cable]');
  if (cable) {
    const mid = [hand[0] + FAR[0] / 2, hand[1] + FAR[1] / 2];
    cable.setAttribute('d', `M${cable.dataset.cable}L${r1(mid[0])} ${r1(mid[1])}`);
    svg.querySelector('[data-handle]').setAttribute('d', `M${r1(mid[0] - FAR[0] * 1.8)} ${r1(mid[1] - FAR[1] * 1.8)}L${r1(mid[0] + FAR[0] * 1.8)} ${r1(mid[1] + FAR[1] * 1.8)}`);
  }
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Runs until the drawing leaves the page (sheet closed or replaced). The browser gives no frames in the background,
// so nothing runs there; the cap on dt makes it go on where it was.
function play(svg, isPlaying) {
  const figure = FIGURES[svg.dataset.figure];
  let ms = 0;
  let last = null;
  let next = 0;
  const frame = (now) => {
    if (!svg.isConnected || !isPlaying()) return;
    ms += Math.min(100, now - (last ?? now));
    last = now;
    moveTo(svg, repAt(figure, ms));
    next = requestAnimationFrame(frame);
  };
  return () => { cancelAnimationFrame(next); last = null; next = requestAnimationFrame(frame); };
}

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
      ${still ? '' : '<button class="block" data-x="play">⏸ Pause</button>'}
      <ul class="tips">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="fig-muscles">${exerciseMap(weights, { cls: 'mini' })}<div>${muscleTags(weights)}</div></div>
    </div>`);
  const drawings = sheet.querySelectorAll('.figure');
  drawings.forEach((svg, i) => moveTo(svg, i));
  let playing = !still;
  const resume = still ? null : play(drawings[0], () => playing);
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
