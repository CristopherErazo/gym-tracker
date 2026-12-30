// Body map (front + back). Colors come from CSS variables --m-<region>, so many small maps can share one drawing.
import { SHAPES, CLIPS, VIEW_BOX } from '../logic/bodyshapes.js';
import { REGION_IDS, regionLabel } from '../logic/muscles.js';
import { stepForLevel, stepForSets, STEP_LABELS, stepForShare, SHARE_LABELS } from '../logic/coverage.js';
import { esc } from './common.js';

const paths = (tappable) => SHAPES.map(({ region, d, clip }) =>
  `<path d="${d}"${clip ? ` clip-path="url(#bm-${clip})"` : ''}${region ? ` style="fill:var(--m-${region},var(--bm-0))"${tappable ? ` data-region="${region}"` : ''}` : ''}/>`).join('');

// The shared drawing and the clip shapes live once in the page (not display:none, or references to them would break).
function ensureDefs() {
  if (document.getElementById('bm-defs')) return;
  document.body.insertAdjacentHTML('beforeend', `<svg id="bm-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    ${Object.entries(CLIPS).map(([id, points]) => `<clipPath id="bm-${id}"><polygon points="${points}"/></clipPath>`).join('')}
    <g id="bm-body">${paths(false)}</g></defs></svg>`);
}

// steps: { region: 0–4, or 'left' | 'part' | 'full' (today's workout) }. `tappable` maps carry data-region on every muscle; `selected` outlines one, or a list.
export function bodyMap(steps, { tappable = false, selected = null, label = 'Body map', cls = '' } = {}) {
  ensureDefs();
  const sel = [selected || []].flat();
  const vars = REGION_IDS.filter((r) => steps[r]).map((r) => `--m-${r}:var(--bm-${steps[r]})`).join(';');
  return `<svg class="bodymap ${cls}" viewBox="${VIEW_BOX}" role="img" aria-label="${esc(label)}" style="${vars}"${sel.length ? ` data-sel="${sel.join(' ')}"` : ''}>${tappable
    ? sel.reduce((html, r) => html.replaceAll(`data-region="${r}"`, `data-region="${r}" class="sel"`), paths(true)) : '<use href="#bm-body"/>'}</svg>`;
}

// Muscles of one exercise: main dark, helpers lighter.
export function exerciseMap(weights, opts = {}) {
  const steps = Object.fromEntries(REGION_IDS.map((r) => [r, stepForLevel(weights[r])]));
  const main = REGION_IDS.filter((r) => weights[r] === 1).map(regionLabel).join(', ');
  return bodyMap(steps, { label: main ? `Main muscles: ${main}` : 'No muscles', ...opts });
}

// Sets per muscle (from regionCoverage).
export function coverageMap(coverage, { title = 'Sets per muscle', ...opts } = {}) {
  const steps = Object.fromEntries(REGION_IDS.map((r) => [r, stepForSets(coverage[r].sets)]));
  return bodyMap(steps, { label: `${title}: ${REGION_IDS.filter((r) => coverage[r].sets > 0).map((r) => `${regionLabel(r)} ${coverage[r].sets}`).join(', ') || 'none'}`, ...opts });
}

// How close each muscle is to its target. values: { region: { sets, target } }
export function shareMap(values, opts = {}) {
  const steps = Object.fromEntries(REGION_IDS.map((r) => [r, stepForShare(values[r].sets, values[r].target)]));
  return bodyMap(steps, { label: `Sets compared with the target: ${REGION_IDS.filter((r) => values[r].sets > 0).map((r) => `${regionLabel(r)} ${values[r].sets} of ${values[r].target}`).join(', ') || 'none'}`, ...opts });
}
export const shareLegend = (extra) => `<div class="bm-legend" aria-label="Share of the target">${SHARE_LABELS.map((l, i) => `<span><i style="background:var(--bm-${i})"></i>${l}</span>`).join('')}${extra ? '<span><i style="background:var(--bm-more)"></i>no target</span>' : ''}</div>`;

// One workout against its plan (from compareWithPlan).
const SIDE = { less: ['left', 'less'], same: ['full', 'as planned'], more: ['more', 'more'] };
export const vsPlanMap = (regions) => {
  const list = (s) => REGION_IDS.filter((r) => regions[r].side === s).map(regionLabel).join(', ') || 'none';
  return bodyMap(Object.fromEntries(REGION_IDS.filter((r) => regions[r].side).map((r) => [r, SIDE[regions[r].side][0]])), { label: `Against the plan. Less: ${list('less')}. More: ${list('more')}` });
};
export const vsPlanLegend = () => `<div class="bm-legend">${Object.values(SIDE).map(([c, l]) => `<span><i style="background:var(--bm-${c})"></i>${l}</span>`).join('')}</div>`;

// Today's workout (from workoutProgress): still to do, started, done.
const STATE = { left: ['left', 'to do'], part: ['part', 'started'], done: ['full', 'done'] };
export const progressMap = (progress, opts = {}) => {
  const list = (s) => REGION_IDS.filter((r) => progress[r].state === s).map(regionLabel).join(', ') || 'none';
  return bodyMap(Object.fromEntries(REGION_IDS.filter((r) => progress[r].state).map((r) => [r, STATE[progress[r].state][0]])), { label: `Today. Done: ${list('done')}. Started: ${list('part')}. To do: ${list('left')}`, ...opts });
};
export const progressLegend = () => `<div class="bm-legend">${Object.values(STATE).map(([c, l]) => `<span><i style="background:var(--bm-${c})"></i>${l}</span>`).join('')}</div>`;

export const mapLegend = () => `<div class="bm-legend" aria-label="Sets per muscle">${STEP_LABELS.map((l, i) => `<span><i style="background:var(--bm-${i})"></i>${l}</span>`).join('')}<span class="muted">sets</span></div>`;

// The muscle under a tap, or the nearest one within a fingertip: the shapes are thin, with gaps in between.
export function regionAt(ev) {
  const hit = ev.target.closest('[data-region]')?.dataset.region;
  const map = ev.target.closest('.bodymap');
  if (hit || !map) return hit || null;
  for (const radius of [5, 10, 15]) {
    for (let a = 0; a < 8; a++) {
      const el = document.elementFromPoint(ev.clientX + radius * Math.cos((a * Math.PI) / 4), ev.clientY + radius * Math.sin((a * Math.PI) / 4));
      if (el?.dataset?.region && map.contains(el)) return el.dataset.region;
    }
  }
  return null;
}
