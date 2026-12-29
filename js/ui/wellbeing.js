// How you feel: readiness card before a workout, pain notes, posture check. Record formats: js/logic/wellbeing.js.
import { state, save, liveBody } from '../store.js';
import { READINESS, readinessText, JOINT_IDS, SIDES, PAIN_LEVELS, spotLabel, painText, levelText, ARMS, postureStatus, postureText } from '../logic/wellbeing.js';
import { REGION_IDS } from '../logic/muscles.js';
import { isoLocal } from '../logic/time.js';
import { uuid } from '../logic/ids.js';
import { bodyMap, regionAt } from './bodymap.js';
import { esc, $, num, agoText, openSheet, closeSheet, safely, toast } from './common.js';

/* ---------- Before the workout ---------- */

const HIDE = 'gt.readinessHide'; // UI state: the workout for which the card was closed

const questions = (r = {}) => READINESS.map((q) => `<div class="ready-row"><span>${q.icon} ${q.label}</span>
    <div class="seg">${q.options.map((o, i) => `<button type="button" data-ready="${q.key}:${i + 1}" class="${r[q.key] === i + 1 ? 'on' : ''}" aria-pressed="${r[q.key] === i + 1}">${o}</button>`).join('')}</div></div>`).join('');

// Asked until the first set or until all three are answered; afterwards one line that can be tapped to change it.
export function readinessCard(w) {
  const r = w.readiness || {};
  const text = readinessText(r);
  const asking = state.settings.askReadiness !== false && !w.end && !(w.sets || []).length && !READINESS.every((q) => r[q.key]) && localStorage.getItem(HIDE) !== w.id;
  if (asking) return `<div class="card stack" id="ready"><div class="row"><b class="grow">How do you feel? <span class="muted small">(optional)</span></b><button class="ghost icon-btn" data-ready="hide" aria-label="Not today">✕</button></div>${questions(r)}</div>`;
  return text ? `<button class="plan-line small as-line" data-ready="edit">${esc(text)}</button>` : '';
}

// Changes w.readiness by a tap ("sleep:2"; the same again clears it).
function answer(w, value) {
  const [key, n] = value.split(':');
  const r = { ...(w.readiness || {}) };
  if (r[key] === Number(n)) delete r[key]; else r[key] = Number(n);
  if (Object.keys(r).length) w.readiness = r; else delete w.readiness;
}

// Returns true when the tap was for the readiness card.
export function onReadinessClick(e, w, { persist, redraw }) {
  const v = e.target.closest('[data-ready]')?.dataset.ready;
  if (!v) return false;
  if (v === 'hide') { localStorage.setItem(HIDE, w.id); redraw(); }
  else if (v === 'edit') openReadiness(w, persist);
  else { answer(w, v); persist(w); }
  return true;
}

export function openReadiness(w, persist) {
  const draft = { readiness: w.readiness };
  const sheet = openSheet(`<div class="sheet-head"><h3 class="grow">How did you feel before it?</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack"><div id="q" class="stack">${questions(w.readiness)}</div><button class="primary big" data-x="save">Save</button></div>`);
  sheet.onclick = async (e) => {
    const v = e.target.closest('[data-ready]')?.dataset.ready;
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (v) { answer(draft, v); $('#q', sheet).innerHTML = questions(draft.readiness); }
    if (x) await closeSheet();
    if (x === 'save') { if (draft.readiness) w.readiness = draft.readiness; else delete w.readiness; persist(w); }
  };
}

/* ---------- Pain ---------- */

export const painTags = (w) => (w.pains || []).map((p) => `<button class="pain-line" data-pain="${esc(p.id)}">🩹 <span class="grow">${esc(painText(p))}, ${levelText(p)}${p.exerciseId ? ` · ${esc(state.exMap.get(p.exerciseId)?.name || '')}` : ''}${p.note ? ` · ${esc(p.note)}` : ''}</span> ›</button>`).join('');

// New pain note, or edit one (`id`). Linked to an exercise when opened from there.
export function openPain(w, persist, { id = null, exerciseId = null } = {}) {
  const old = (w.pains || []).find((p) => p.id === id);
  const p = old ? { ...old } : { id: uuid(), at: w.end || isoLocal(), spot: '', level: 1, ...(exerciseId ? { exerciseId } : {}) };
  const name = state.exMap.get(p.exerciseId)?.name;
  const chip = (attr, v, on, l) => `<button type="button" class="chip${on ? ' on' : ''}" data-${attr}="${v}" aria-pressed="${!!on}">${esc(l)}</button>`;
  const body = () => `
      <div><label>Where? A joint, or tap a muscle on the body</label>
        <div class="chips">${JOINT_IDS.map((j) => chip('spot', j, p.spot === j, spotLabel(j))).join('')}</div>
        ${bodyMap(REGION_IDS.includes(p.spot) ? { [p.spot]: 4 } : {}, { tappable: true, selected: REGION_IDS.includes(p.spot) ? p.spot : null, label: 'Body map: tap where it hurts' })}
        <p style="text-align:center" aria-live="polite"><b>${p.spot ? esc(painText(p)) : 'Nothing chosen yet'}</b></p></div>
      <div><label>Side (optional)</label><div class="chips">${Object.entries(SIDES).map(([k, l]) => chip('side', k, p.side === k, l)).join('')}</div></div>
      <div><label>How strong?</label><div class="chips">${PAIN_LEVELS.map((l, i) => chip('level', i + 1, p.level === i + 1, l)).join('')}</div></div>`;
  const sheet = openSheet(`<div class="sheet-head"><h3 class="grow">🩹 ${old ? 'Pain' : 'Something hurts'}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">${name ? `<p class="small muted">With <b>${esc(name)}</b>. You'll see it the next time you do it.</p>` : ''}<div id="pain" class="stack">${body()}</div>
      <div><label>Note (optional)</label><input id="pain-note" value="${esc(p.note || '')}" placeholder="e.g. only at the bottom" autocomplete="off"></div>
      <p class="hint">Sharp or strong pain: stop the exercise. If it stays or comes back, ask a doctor or physiotherapist.</p>
      <button class="primary big" data-x="save">Save</button>${old ? '<button class="block danger" data-x="del">Delete</button>' : ''}</div>`);
  sheet.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'save' && !p.spot) { toast('Choose where it hurts'); return; }
    if (x) {
      const note = $('#pain-note', sheet).value.trim();
      if (note) p.note = note; else delete p.note;
      await closeSheet();
      if (x === 'close') return;
      const rest = (w.pains || []).filter((q) => q.id !== p.id);
      w.pains = x === 'del' ? rest : old ? w.pains.map((q) => (q.id === p.id ? p : q)) : [...rest, p];
      if (!w.pains.length) delete w.pains;
      persist(w);
      return;
    }
    const c = e.target.closest('[data-spot], [data-side], [data-level]')?.dataset;
    const region = e.target.closest('.bodymap') && regionAt(e);
    if (c?.spot) p.spot = c.spot;
    else if (c?.side) { if (p.side === c.side) delete p.side; else p.side = c.side; }
    else if (c?.level) p.level = Number(c.level);
    else if (region) p.spot = region;
    else return;
    $('#pain', sheet).innerHTML = body();
  };
}

/* ---------- Posture check (Body tab) ---------- */

export function postureCard() {
  const { last, previous, due } = postureStatus(liveBody());
  return `<div class="card stack"><div class="row"><b class="grow">🧍 Posture check</b>${last && due ? '<span class="tag warm">a month ago or more</span>' : ''}</div>
    <div class="small muted">${last ? `${agoText(new Date(last.date).getTime())}: ${esc(postureText(last))}${previous ? `<br>Before: ${esc(postureText(previous))}` : ''}` : 'Stand against a wall and measure, about once a month. Takes a minute.'}</div>
    <button class="block" data-act="posture">${last ? 'Check again' : 'Do the check'}</button></div>`;
}

export const postureInputs = (m = {}) => `<div><label>Back of the head to the wall, cm (0 = it touches)</label><input id="headwall" inputmode="decimal" value="${m.headWallCm ?? ''}" placeholder="e.g. 3"></div>
    <div><label>Do elbows and wrists touch the wall?</label><select id="armswall"><option value="">Not checked</option>${Object.entries(ARMS).map(([k, l]) => `<option value="${k}" ${m.armsWall === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
export function readPosture(sheet, m) {
  const cm = num($('#headwall', sheet).value, NaN);
  if (cm >= 0) m.headWallCm = cm; else delete m.headWallCm;
  if ($('#armswall', sheet).value) m.armsWall = $('#armswall', sheet).value; else delete m.armsWall;
}

export function openPosture() {
  const sheet = openSheet(`<div class="sheet-head"><h3 class="grow">🧍 Posture check</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack"><ol class="tips"><li>Heels, hips and upper back against a wall. Stand relaxed, look straight ahead.</li><li>Measure from the back of your head to the wall (a finger is about 1.5–2 cm).</li><li>Then lift your arms like a goalpost, lower back still: do elbows and wrists touch the wall?</li></ol>
      ${postureInputs()}
      <div><label>Waist (cm, optional)</label><input id="pwaist" inputmode="decimal" placeholder="at the navel, relaxed"></div>
      <p class="hint">Only to compare with yourself, measured the same way each time. It is not a diagnosis.</p>
      <button class="primary big" data-x="save">Save</button></div>`);
  sheet.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'close') closeSheet();
    if (x !== 'save') return;
    const m = {};
    readPosture(sheet, m);
    if (!Object.keys(m).length) { toast('Fill in at least one of the two'); return; }
    const waist = num($('#pwaist', sheet).value, NaN);
    if (waist > 0) m.waistCm = waist;
    await closeSheet();
    if (await safely(() => save('body', { id: uuid(), date: isoLocal(), measurements: m }))) toast('✓ Saved');
  };
}
