// Goal of a cycle, targets per muscle and suggested changes.  #plans/<id>/goal  = goal, time and priorities
import { state, save, trainingLog } from '../store.js';
import { cycleStatus, plannedCoverage, liveSessions, sessionOf, withAdjusted, itemText } from '../logic/plans.js';
import { GOALS, PRIORITIES, TIME_OPTIONS, targetsOf, priorityOf, withPriority } from '../logic/goals.js';
import { suggestForPlan, suggestForCycle, cycleForecast, applyChanges, changeKey, reasonText, setsText, isShort } from '../logic/optimizer.js';
import { REGION_IDS, regionLabel } from '../logic/muscles.js';
import { doneExerciseIds } from '../logic/stats.js';
import { editPlan } from '../actions.js';
import { esc, openSheet, closeSheet, toast, safely, $ } from './common.js';
import { sessionLabel, sessionTime, timing } from './cycle.js';
import { openHelp } from './help.js';

const context = () => ({ exMap: state.exMap, stats: timing(), settings: state.settings, doneIds: doneExerciseIds(trainingLog()) });
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const goalHash = (id) => `#plans/${encodeURIComponent(id)}/goal`;

/* ---------- On the cycle screen ---------- */

const HOW = '<button class="block ghost" data-act="how-picked">ⓘ How suggestions work</button>';

export function goalCard(plan) {
  const targets = targetsOf(plan);
  if (!targets) {
    return `<h2>Goal</h2><div class="card stack"><p>Choose a goal to see a target per muscle and get suggestions. Optional.</p>
      <a class="btn block" href="${goalHash(plan.id)}">🎯 Choose a goal</a>${HOW}</div>`;
  }
  const cov = plannedCoverage(liveSessions(plan), state.exMap);
  const rows = Object.entries(targets).map(([r, t]) => ({ r, t, sets: cov[r].sets, short: isShort(cov[r].sets, t) }));
  const row = ({ r, t, sets, short }) => `<div class="plan-row${short ? ' short' : ''}"><span class="grow">${esc(regionLabel(r))}${t.priority === 'focus' ? ' <span class="tag">Main goal</span>' : ''}</span>
    <span><b>${setsText(sets)}</b> <span class="small muted">of ${t.min}–${t.max}</span>${short ? ` · <b class="small">${setsText(t.min - sets)} short</b>` : ''}</span></div>`;
  const short = rows.filter((x) => x.short);
  const fine = rows.filter((x) => !x.short);
  return `<h2>Goal</h2><div class="card stack">
    <div class="row"><div class="grow"><b>${esc(GOALS[plan.goal].label)}</b><div class="small muted">${plan.maxMinutes ? `Up to ${plan.maxMinutes} min per session` : 'No time limit'}</div></div>
      <a class="btn" href="${goalHash(plan.id)}">Change</a></div>
    ${short.length ? `<div>${short.map(row).join('')}</div>` : '<p>✓ Every muscle gets enough sets.</p>'}
    ${fine.length ? `<details><summary class="muted">On target: ${count(fine.length, 'muscle')}</summary><div>${fine.map(row).join('')}</div></details>` : ''}
    ${liveSessions(plan).length ? '<button class="primary block" data-act="suggest">✨ Suggest changes</button>' : ''}${HOW}</div>`;
}

/* ---------- Goal screen ---------- */

export function renderGoal(root, plan, header) {
  const chip = (attr, on, label) => `<button class="chip${on ? ' on' : ''}" ${attr} aria-pressed="${!!on}">${esc(label)}</button>`;
  const changed = Object.keys(plan.priorities || {}).length;
  root.innerHTML = `${header}
    ${Object.entries(GOALS).map(([id, g]) => `<button class="goal${plan.goal === id ? ' on' : ''}" data-goal="${id}" aria-pressed="${plan.goal === id}"><b>${plan.goal === id ? '✓ ' : ''}${esc(g.label)}</b><span class="small">${esc(g.about)}</span></button>`).join('')}
    ${GOALS[plan.goal] ? `<h2>Longest session</h2>
    <div class="card stack"><div class="chips">${TIME_OPTIONS.map((m) => chip(`data-min="${m}"`, plan.maxMinutes === m, `${m} min`)).join('')}${chip('data-min="0"', !plan.maxMinutes, 'No limit')}</div>
      <p class="small muted">Suggestions keep every session close to this time.</p></div>
    <h2>Sets per muscle in one cycle</h2>
    <div class="card stack"><p class="small muted">Main goal ${PRIORITIES.focus.min}–${PRIORITIES.focus.max} · normal ${PRIORITIES.normal.min}–${PRIORITIES.normal.max} · light ${PRIORITIES.light.min}–${PRIORITIES.light.max}. Helping muscles count ½ or ¼ set.</p>
      <div>${REGION_IDS.map((r) => `<div class="plan-row prio"><label class="grow" for="prio-${r}">${esc(regionLabel(r))}</label>
        <select id="prio-${r}" data-f="prio" data-i="${r}">${Object.entries(PRIORITIES).map(([id, p]) => `<option value="${id}" ${priorityOf(plan, r) === id ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></div>`).join('')}</div>
      ${changed ? `<button class="block" data-act="reset">Back to the goal's own values (${changed} changed)</button>` : ''}</div>
    <button class="block" data-act="no-goal" style="margin-top:.7rem">Remove the goal</button>` : ''}
    <a class="btn primary big" href="#plans/${encodeURIComponent(plan.id)}" style="margin-top:.7rem">Done</a>`;
  root.onchange = (e) => {
    const { f, i } = e.target.dataset;
    if (f === 'prio') editPlan(plan.id, (p) => { p.priorities = withPriority(p, i, e.target.value).priorities; });
  };
  root.onclick = (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.goal) editPlan(plan.id, (p) => { p.goal = b.dataset.goal; });
    if (b?.dataset.min) editPlan(plan.id, (p) => { p.maxMinutes = Number(b.dataset.min); });
    if (b?.dataset.act === 'reset') editPlan(plan.id, (p) => { p.priorities = {}; });
    if (b?.dataset.act === 'no-goal') editPlan(plan.id, (p) => { p.goal = ''; });
  };
}

/* ---------- Suggested changes ---------- */

const nameOf = (id) => state.exMap.get(id)?.name || 'Unknown exercise';

function changeText(c) {
  const more = c.item && ` · ${itemText(c.item, state.exMap.get(c.item.exerciseId))}`;
  switch (c.type) {
    case 'add': return `<b>Add</b> ${esc(nameOf(c.exerciseId))}${esc(more)}`;
    case 'remove': return `<b>Remove</b> ${esc(nameOf(c.exerciseId))}`;
    case 'swap': return `<b>Replace</b> ${esc(nameOf(c.exerciseId))} <b>with</b> ${esc(nameOf(c.item.exerciseId))}${esc(more)}`;
    default: return `<b>${esc(nameOf(c.exerciseId))}</b>: ${c.from} → ${c.sets} sets`;
  }
}

// once: only for the rest of this cycle. `off`: suggestions the user has unticked.
function openSuggestions(planId, { once = false, off = new Set() } = {}) {
  const plan = state.plans.find((p) => p.id === planId);
  const ctx = context();
  const res = once ? suggestForCycle(plan, trainingLog(), ctx) : suggestForPlan(plan, ctx);
  const forecast = once ? cycleForecast(plan, trainingLog(), state.exMap) : null;
  const targets = forecast?.need || targetsOf(plan);
  // Sessions as they are now: with earlier one-off adjustments when this is about the current cycle.
  const sessions = once ? cycleStatus(plan, trainingLog()).rows.map((r) => r.session) : liveSessions(plan);
  const itemsNow = (id) => sessions.find((s) => s.id === id)?.items || [];
  const changes = res?.changes || [];
  const picked = () => changes.filter((c) => !off.has(changeKey(c)));

  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${once ? 'Adjust this cycle' : 'Suggested changes'}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    ${changes.length ? `<div class="stack">
      <p class="small muted">${once ? 'Only for the sessions left in this cycle. The next cycle is as planned.' : 'The fewest changes that get you closer to your targets. Untick what you don’t want.'}</p>
      <div>${liveSessions(plan).filter((s) => changes.some((c) => c.sessionId === s.id)).map((s) => `<h4 class="sug-session">${esc(sessionLabel(plan, s.id))} <span class="small muted" data-time="${esc(s.id)}"></span></h4>
        ${changes.filter((c) => c.sessionId === s.id).map((c) => `<div class="sug"><label class="check"><input type="checkbox" data-c="${esc(changeKey(c))}" ${off.has(changeKey(c)) ? '' : 'checked'}><span class="grow">${changeText(c)}
          <span class="small muted sug-why">${c.reasons.map((r) => esc(reasonText(r, { once }))).join('<br>')}</span></span></label>
          ${c.item ? `<button class="ghost small" data-never="${esc(c.item.exerciseId)}" aria-label="Never suggest ${esc(nameOf(c.item.exerciseId))}">Never suggest this</button>` : ''}</div>`).join('')}`).join('')}</div>
      <div class="sug-after" id="sug-after" aria-live="polite"></div>
      <button class="primary big" data-x="apply"></button></div>`
    : `<p class="pad">${once ? 'No useful changes for the sessions that are left.' : '👍 Nothing worth changing. The cycle fits your goal as well as a few small changes could make it.'}</p><button class="big" data-x="close">Close</button>`}`);

  const draw = () => {
    if (!changes.length) return;
    const list = picked();
    const stats = ctx.stats;
    for (const el of sheet.querySelectorAll('[data-time]')) {
      const items = itemsNow(el.dataset.time);
      const [a, b] = [sessionTime({ items }, stats), sessionTime({ items: applyChanges(el.dataset.time, items, list, state.exMap) }, stats)];
      el.textContent = a === b ? a : `${a || 'empty'} → ${b}`;
    }
    const ahead = once ? forecast.todo : sessions;
    const cov = plannedCoverage(ahead.map((s) => ({ items: applyChanges(s.id, itemsNow(s.id), list, state.exMap) })), state.exMap);
    const short = Object.entries(targets).map(([r, t]) => ({ r, t, sets: (forecast?.done[r] || 0) + cov[r].sets })).filter((x) => isShort(x.sets, x.t));
    $('#sug-after', sheet).innerHTML = short.length
      ? `<b>After this, still short:</b> ${short.map((x) => `${esc(regionLabel(x.r))} ${setsText(x.sets)} of ${setsText(x.t.min)}`).join(', ')}`
      : `<b>✓ After this, every muscle gets ${once ? 'what was planned' : 'enough sets'}.</b>`;
    const b = $('[data-x="apply"]', sheet);
    b.disabled = !list.length;
    b.textContent = list.length ? `Apply ${count(list.length, 'change')}` : 'Nothing selected';
  };
  draw();

  sheet.onchange = (e) => {
    const key = e.target.dataset.c;
    if (!key) return;
    if (e.target.checked) off.delete(key); else off.add(key);
    draw();
  };
  sheet.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    const never = e.target.closest('[data-never]')?.dataset.never;
    if (x === 'close') closeSheet();
    if (never) safely(async () => {
      const ex = state.exMap.get(never);
      const rec = state.exercises.find((r) => r.id === never) || { id: never, source: 'library' };
      await save('exercises', { ...rec, noSuggest: true });
      toast(`${ex.name} won’t be suggested. Undo: Settings → Exercises.`, 4500);
      setTimeout(() => openSuggestions(planId, { once, off }), 0); // saving redraws the screen and closes the sheet
    });
    if (x === 'apply') {
      const list = picked();
      const ids = [...new Set(list.map((c) => c.sessionId))];
      await closeSheet();
      await editPlan(planId, (p) => {
        if (once) {
          Object.assign(p, withAdjusted(p, Object.fromEntries(ids.map((id) => [id, applyChanges(id, itemsNow(id), list, state.exMap)]))));
          return;
        }
        for (const id of ids) sessionOf(p, id).items = applyChanges(id, sessionOf(p, id).items, list, state.exMap);
        Object.assign(p, withAdjusted(p, Object.fromEntries(ids.map((id) => [id, null]))));
      });
      toast(once ? '✓ Adjusted for this cycle only' : `✓ ${count(list.length, 'change')} applied`);
    }
  };
}

export const openPlanSuggestions = (planId) => openSuggestions(planId);
export const openCycleSuggestions = (planId) => openSuggestions(planId, { once: true });

/* ---------- On Today: this cycle will end short ---------- */

const LATER = 'gt.cycleHintLater'; // UI state: the hint was dismissed at this point of the cycle
let cache = { key: null, worthIt: false }; // the search takes a moment, and Today is redrawn often
const hintKey = (plan) => {
  const st = cycleStatus(plan, trainingLog());
  return `${plan.id}:${st.n}:${st.rows.map((r) => r.state[0]).join('')}`;
};

export function cycleHint(plan) {
  if (localStorage.getItem(LATER) === hintKey(plan)) return '';
  const short = cycleForecast(plan, trainingLog(), state.exMap)?.short;
  if (!short?.length) return '';
  const key = [plan, state.settings, ...state.workouts, ...state.exercises].map((r) => r.id + r.updatedAt).join();
  if (cache.key !== key) cache = { key, worthIt: !!suggestForCycle(plan, trainingLog(), context())?.changes.length };
  if (!cache.worthIt) return '';
  const more = short.length - 4;
  return `<div class="hint-box"><p><b>This cycle will end short (in sets):</b> ${short.slice(0, 4).map((s) => `${esc(regionLabel(s.region))} −${setsText(s.sets)}`).join(', ')}${more > 0 ? ` and ${count(more, 'more muscle')}` : ''}.</p>
    <div class="grid2"><button class="primary" data-act="cycle-adjust">Adjust the rest</button><button data-act="cycle-later">Not now</button></div></div>`;
}
// Without a goal there are no targets and no suggestions, which is easy to miss.
const NO_GOAL = 'gt.goalNudge'; // UI state: closed for this cycle (its id)
export function goalNudge(plan) {
  if (targetsOf(plan) || !liveSessions(plan).some((s) => s.items?.length) || localStorage.getItem(NO_GOAL) === plan.id) return '';
  return `<div class="nudge"><p class="small"><b>🎯 No goal set.</b> The exercises are the ones in your plan; the app isn't choosing or balancing them. With a goal it checks every muscle and suggests changes.</p>
    <div class="row wrap"><a class="btn" href="${goalHash(plan.id)}">Choose a goal</a><button data-act="how-picked">How it works</button><button class="ghost" data-act="nudge-hide">Hide</button></div></div>`;
}
export function onGoalNudge(e, plan, redraw) {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'how-picked') { openHelp('picked'); return true; }
  if (act !== 'nudge-hide') return false;
  localStorage.setItem(NO_GOAL, plan.id);
  redraw();
  return true;
}

export const hideCycleHint = (plan) => localStorage.setItem(LATER, hintKey(plan));
