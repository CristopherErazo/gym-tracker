// Muscle editor: body map plus one chip per region; each tap moves a muscle off → main → helps → a little → off.
import { REGION_IDS, regionLabel, regionsAt, nextLevel, LEVELS } from '../logic/muscles.js';
import { esc } from './common.js';
import { exerciseMap, regionAt } from './bodymap.js';

const LEVEL = { 1: ['main', 'main'], 0.5: ['helps', '½'], 0.25: ['little', '¼'] };

export const muscleChips = (weights) => `${exerciseMap(weights, { tappable: true })}<div class="chips muscles">${REGION_IDS.map((id) => {
  const [cls, mark] = LEVEL[weights[id]] || ['', ''];
  return `<button type="button" class="chip m-${cls || 'off'}" data-region="${id}" aria-label="${esc(regionLabel(id))}: ${cls || 'not trained'}">${esc(regionLabel(id))}${mark ? ` <small>${mark}</small>` : ''}</button>`;
}).join('')}</div>
<p class="hint">Tap the body or a name: <b>main</b> (counts 1 set) → <b>½</b> helps → <b>¼</b> a little → off.</p>`;

// Changes `weights` in place when a chip or a muscle on the map was tapped. Returns true if it did.
export function tapMuscle(ev, weights) {
  const id = regionAt(ev);
  if (!id) return false;
  const next = nextLevel(weights[id]);
  if (next) weights[id] = next; else delete weights[id];
  return true;
}

// Read-only version: colored tags, strongest first. `one`: also write the 1 of the main muscles.
export const muscleTags = (weights, { one = false } = {}) => LEVELS.flatMap((l) => regionsAt(weights, l).map((id) => `<span class="tag m-${LEVEL[l][0]}">${esc(regionLabel(id))}${l < 1 ? ` ${LEVEL[l][1]}` : one ? ' 1' : ''}</span>`)).join(' ');
