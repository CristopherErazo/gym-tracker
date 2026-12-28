// Muscle editor: one chip per region; each tap moves it off → main → helps → a little → off.
import { REGION_IDS, regionLabel, regionsAt, nextLevel, LEVELS } from '../logic/muscles.js';
import { esc } from './common.js';

const LEVEL = { 1: ['main', 'main'], 0.5: ['helps', '½'], 0.25: ['little', '¼'] };

export const muscleChips = (weights) => `<div class="chips muscles">${REGION_IDS.map((id) => {
  const [cls, mark] = LEVEL[weights[id]] || ['', ''];
  return `<button type="button" class="chip m-${cls || 'off'}" data-region="${id}" aria-label="${esc(regionLabel(id))}: ${cls || 'not trained'}">${esc(regionLabel(id))}${mark ? ` <small>${mark}</small>` : ''}</button>`;
}).join('')}</div>
<p class="hint">Tap to change: <b>main</b> (counts 1 set) → <b>½</b> helps → <b>¼</b> a little → off.</p>`;

// Changes `weights` in place when a muscle chip was tapped. Returns true if it did.
export function tapMuscle(ev, weights) {
  const id = ev.target.closest('[data-region]')?.dataset.region;
  if (!id) return false;
  const next = nextLevel(weights[id]);
  if (next) weights[id] = next; else delete weights[id];
  return true;
}

// Read-only version: colored tags, strongest first.
export const muscleTags = (weights) => LEVELS.flatMap((l) => regionsAt(weights, l).map((id) => `<span class="tag m-${LEVEL[l][0]}">${esc(regionLabel(id))}${l < 1 ? ` ${LEVEL[l][1]}` : ''}</span>`)).join(' ');
