// "Where did you feel it?" after an exercise, and the offer to change its muscles when that keeps differing. Logic: js/logic/felt.js.
import { state, trainingLog } from '../store.js';
import { LIMITERS, feltText, nextFelt, feltSuggestion } from '../logic/felt.js';
import { REGION_IDS, regionLabel, muscleWeightsOf, regionsAt } from '../logic/muscles.js';
import { isCardio } from '../logic/cardio.js';
import { bodyMap, regionAt } from './bodymap.js';
import { esc, $, openSheet, closeSheet } from './common.js';

const LATER = 'gt.feltLater'; // UI state: { exerciseId: key } of offers the user put aside

const entryOf = (w, exId) => (w.exercises || []).find((e) => e.exerciseId === exId);

export function feltButton(w, ex) {
  if (isCardio(ex)) return '';
  const text = feltText(entryOf(w, ex.id)?.felt);
  return `<button class="block felt-btn" data-act="felt">${text ? `<span class="grow">💪 Felt: ${esc(text)}</span> ✎` : '💪 Where did you feel it? <span class="muted small">(optional)</span>'}</button>`;
}

export function openFelt(w, persist, exId) {
  const ex = state.exMap.get(exId);
  const old = entryOf(w, exId)?.felt || {};
  const f = { regions: { ...(old.regions || {}) }, limiter: old.limiter };
  const main = regionsAt(muscleWeightsOf(ex), 1).map(regionLabel).join(', ');
  const body = () => {
    const names = [[2, 'Strong'], [1, 'Some']].map(([l, word]) => [word, REGION_IDS.filter((r) => f.regions[r] === l).map(regionLabel)]).filter(([, list]) => list.length);
    return `${bodyMap(Object.fromEntries(Object.entries(f.regions).map(([r, l]) => [r, l === 2 ? 4 : 1])), { tappable: true, label: 'Body map: tap where you felt it' })}
      <p style="text-align:center" aria-live="polite">${names.length ? names.map(([word, list]) => `<b>${word}:</b> ${esc(list.join(', '))}`).join('<br>') : '<span class="muted">Nothing chosen yet</span>'}</p>
      <div class="chips">${REGION_IDS.map((r) => `<button type="button" class="chip felt-${f.regions[r] || 0}" data-felt="${r}" aria-label="${esc(regionLabel(r))}: ${['not felt', 'some', 'strong'][f.regions[r] || 0]}">${esc(regionLabel(r))}</button>`).join('')}</div>
      <div style="margin-top:.8rem"><label>What stopped you? (optional)</label><div class="chips">${Object.entries(LIMITERS).map(([k, l]) => `<button type="button" class="chip${f.limiter === k ? ' on' : ''}" data-limiter="${k}" aria-pressed="${f.limiter === k}">${esc(l)}</button>`).join('')}</div></div>`;
  };
  const sheet = openSheet(`<div class="sheet-head"><h3 class="grow">Where did you feel it?</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack"><p class="small muted"><b>${esc(ex.name)}</b> is meant for: ${esc(main || 'not set')}. Tap a muscle: strong → some → off.</p>
      <div id="felt">${body()}</div>
      <div><label>Note (optional)</label><input id="felt-note" value="${esc(old.note || '')}" placeholder="e.g. grip gave up first" autocomplete="off"></div>
      <p class="hint">After a few times the app can offer to adjust which muscles this exercise counts for. Joint pain: use 🩹 Something hurts.</p>
      <button class="primary big" data-x="save">Save</button></div>`);
  sheet.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x) {
      const note = $('#felt-note', sheet).value.trim();
      await closeSheet();
      if (x === 'close') return;
      const felt = { regions: f.regions, ...(f.limiter ? { limiter: f.limiter } : {}), ...(note ? { note } : {}) };
      const empty = !Object.keys(f.regions).length && !f.limiter && !note;
      w.exercises = (entryOf(w, exId) ? w.exercises : [...w.exercises, { exerciseId: exId, note: '' }]).map((en) => {
        if (en.exerciseId !== exId) return en;
        const { felt: _, ...rest } = en;
        return empty ? rest : { ...rest, felt };
      });
      persist(w);
      return;
    }
    const limiter = e.target.closest('[data-limiter]')?.dataset.limiter;
    const region = e.target.closest('[data-felt]')?.dataset.felt || (e.target.closest('.bodymap') && regionAt(e));
    if (limiter) f.limiter = f.limiter === limiter ? undefined : limiter;
    else if (region) { const l = nextFelt(f.regions[region]); if (l) f.regions[region] = l; else delete f.regions[region]; } else return;
    $('#felt', sheet).innerHTML = body();
  };
}

/* ---------- The offer ---------- */

const putAside = () => { try { return JSON.parse(localStorage.getItem(LATER)) || {}; } catch { return {}; } };
const word = (w) => ({ 1: 'main', 0.5: '½', 0.25: '¼' }[w] || 'not counted');

export function feltOffer(ex) {
  const s = isCardio(ex) ? null : feltSuggestion(ex, trainingLog());
  if (!s || putAside()[ex.id] === s.key) return '';
  return `<div class="hint-box" style="margin-bottom:.7rem"><p><b>Adjust the muscles of this exercise?</b> ${s.changes.map((c) => `${esc(regionLabel(c.region))}: ${c.to > c.from ? 'felt' : 'hardly felt'} ${c.times} of the last ${c.of} times, now ${word(c.from)} → <b>${word(c.to)}</b>`).join('. ')}.</p>
    <p class="small muted">Changes the muscle map and suggestions, also for past workouts. Undo: ✎ Edit exercise.</p>
    <div class="grid2"><button class="primary" data-act="felt-apply">Adjust</button><button data-act="felt-later">Not now</button></div></div>`;
}

// The new weights, or null when the offer was put aside.
export function onFeltOffer(ex, yes) {
  const s = feltSuggestion(ex, trainingLog());
  if (!s) return null;
  if (yes) return s.weights;
  localStorage.setItem(LATER, JSON.stringify({ ...putAside(), [ex.id]: s.key }));
  return null;
}
