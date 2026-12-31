// The cycle on Today: what's done, what's next, how long it takes. Building cycles: plans.js.
import { state, activePlan, activeWorkout, livePlans, trainingLog } from '../store.js';
import { cycleStatus, currentCycle, liveSessions, plannedCoverage, itemText, withAdjusted } from '../logic/plans.js';
import { timingStats, estimateMs, estimateText } from '../logic/timing.js';
import { esc, fmtDate, openSheet, closeSheet, toast, safely } from './common.js';
import { coverageMap, mapLegend } from './bodymap.js';
import { startWorkout, startSession, usePlan, skipSession, editPlan } from '../actions.js';
import { thumb, paintThumbs, openFigure } from './figure.js';
import { openSessionStyle } from './session-style.js';
import { partnerOf } from '../logic/supersets.js';
import { openRefit, canRefit } from './refit.js';
import { earlyHint, onEarlyClick } from './early.js';
import { goalNudge, onGoalNudge, cycleHint, hideCycleHint, openCycleSuggestions } from './suggest.js';

const HIDE = 'gt.planCardHidden'; // UI state: the card shown without a cycle was dismissed ('1', or the id of the offered cycle)

export const timing = () => timingStats(trainingLog(), state.exMap, { restSec: state.settings.restTimerSec });
export const planOf = (w) => state.plans.find((p) => p.id === w?.planId) || null; // deleted plans too: old workouts keep their label

// "C · Push": the letter is the position in the cycle. Sessions removed from the cycle keep only their name.
export function sessionLabel(plan, sessionId) {
  const i = liveSessions(plan).findIndex((s) => s.id === sessionId);
  const s = (plan?.sessions || []).find((x) => x.id === sessionId);
  const name = s?.name || 'Session';
  return i >= 0 && i < 26 ? `${String.fromCharCode(65 + i)} · ${name}` : name;
}

export const sessionTime = (session, stats = timing()) => estimateText(estimateMs(session.items, stats, state.exMap));
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Progress ring: "2/5".
export function ring(done, total) {
  const c = 2 * Math.PI * 26;
  return `<svg class="ring" viewBox="0 0 64 64" role="img" aria-label="${done} of ${total}"><circle cx="32" cy="32" r="26"/>${done ? `<circle class="on" cx="32" cy="32" r="26" stroke-dasharray="${(c * done) / total} ${c}"/>` : ''}<text x="32" y="33">${done}/${total}</text></svg>`;
}

// The session to do next: the first one left, or the first of a new cycle when this one is complete.
function upNext(plan) {
  const st = cycleStatus(plan, trainingLog());
  const session = st.next || (st.complete ? liveSessions(plan)[0] : null);
  return { st, session };
}

// Start buttons on Workout, and on Today without a cycle. Without a cycle there is just "Start workout", as always.
export function startButtons() {
  const plan = activePlan();
  const session = plan && upNext(plan).session;
  if (!session?.items?.length) return `<button class="primary big" data-act="start">▶ Start workout</button>`;
  return `<button class="primary big" data-act="start-session" data-session="${esc(session.id)}">▶ Start ${esc(sessionLabel(plan, session.id))}</button>
    <div class="grid2" style="margin-top:.5rem"><button data-act="style" data-session="${esc(session.id)}">⏱ Shorter or longer</button>
      <button data-act="start">Without the plan</button></div>`;
}

// Handles the buttons above. Returns true if it was one of them.
export function onStartClick(e) {
  const b = e.target.closest('[data-act]');
  if (b?.dataset.act === 'start') { startWorkout(); return true; }
  if (b?.dataset.act === 'style') { openSessionStyle(activePlan().id, b.dataset.session); return true; }
  if (b?.dataset.act === 'start-session') { startSession(activePlan()?.id, b.dataset.session); return true; }
  return false;
}

const ICON = { done: '✓', active: '▶', skipped: '–', todo: '' };

// Without a cycle in use: offer a ready one, or building one. '' when hidden.
function planOffer() {
  const hidden = localStorage.getItem(HIDE);
  const plans = livePlans();
  const ready = plans.find((p) => !currentCycle(p)); // e.g. just imported; cycles the user stopped using are not offered again
  if (ready ? hidden === ready.id : hidden || plans.length) return null;
  return { title: ready ? 'Your cycle is ready' : 'Plan your training', html: `<p><b>🔁 ${ready ? `Your cycle “${esc(ready.name)}” is ready` : 'Plan your training in a cycle'}</b></p>
    <p class="small muted">${ready ? 'Use it to see what comes next and what is still missing.' : 'Build sessions once; the app shows what comes next, how long it takes and what is still missing. Not tied to weekdays, and optional.'}</p>
    <div class="grid2">${ready ? `<button class="primary" data-act="use-plan" data-plan="${esc(ready.id)}">Use it</button>`
      : '<button class="primary" data-act="plans">Build a cycle</button>'}<button data-act="plan-hide" data-plan="${ready ? esc(ready.id) : '1'}">Hide</button></div>` };
}

// What the cycle asks of the user, for the "To do" card: [{ title, html }]
export function cycleTodos() {
  const plan = activePlan();
  if (!plan) return [planOffer()].filter(Boolean);
  const early = earlyHint(plan);
  return [
    { title: 'Exercises already done', html: early },
    { title: 'This cycle will end short', html: early ? '' : cycleHint(plan) },
    { title: 'No goal set', html: goalNudge(plan) },
  ].filter((t) => t.html);
}

// The card on top of Today: progress, the next session and its start button. '' without a cycle.
export function cycleCard(resume = '') {
  const plan = activePlan();
  if (!plan) return '';
  const { st, session } = upNext(plan);
  const stats = timing();
  if (!st.total) {
    return `${resume}<div class="card stack"><p><b>🔁 ${esc(plan.name)}</b></p><p class="small muted">This cycle has no sessions yet.</p>
      <button class="primary block" data-act="edit-plan">Add sessions</button>${resume ? '' : '<button class="block" data-act="start">▶ Start without the plan</button>'}</div>`;
  }
  const next = !st.complete && session;
  const running = st.rows.find((r) => r.state === 'active');
  const headline = running ? `In progress: ${sessionLabel(plan, running.session.id)}` : st.complete ? `Cycle ${st.n} complete 🎉` : next ? `Next: ${sessionLabel(plan, next.id)}` : 'Last session in progress';
  const about = st.complete ? `The next start begins cycle ${st.n + 1}.` : [
    next && !running && count((next.items || []).length, 'exercise'),
    next && !running && sessionTime(next, stats),
    next && !running && st.rows.find((r) => r.session.id === next.id)?.adjusted && 'adjusted',
    `cycle ${st.n}`,
  ].filter(Boolean).join(' · ');
  const word = { done: 'done', active: 'in progress', skipped: 'skipped', todo: 'to do' };
  const usable = session?.items?.length;
  return `<div class="card stack" id="cyclecard">
      <div class="summary">${ring(st.done, st.total)}
        <div class="grow"><b>${esc(headline)}</b><div class="small muted">${esc(about)}</div></div>
        <button class="icon-btn" data-act="edit-plan" aria-label="Edit the cycle">✎</button></div>
      <div class="cyc-row">${st.rows.map(({ session: s, state: is }) => `<button class="cyc ${is}${next && s.id === next.id && !running ? ' next' : ''}" data-act="session" data-session="${esc(s.id)}" aria-label="${esc(sessionLabel(plan, s.id))}, ${word[is]}">
        <span class="cyc-mark">${ICON[is] || sessionLabel(plan, s.id).charAt(0)}</span><span class="cyc-name">${esc(s.name || 'Session')}</span></button>`).join('')}</div>
      ${resume || (usable ? `<button class="primary big" data-act="start-session" data-session="${esc(session.id)}">▶ Start ${esc(sessionLabel(plan, session.id))}</button>
        <button class="block" data-act="other-ways">⋯ Other ways to train today</button>`
    : `<button class="primary big" data-act="start">▶ Start workout</button>${canRefit(plan) ? '<button class="block" data-act="refit">⇄ Fewer or more sessions this cycle</button>' : ''}`)}
    </div>`;
}

function openOtherWays() {
  const plan = activePlan();
  const { session } = upNext(plan);
  const option = (x, title, text) => `<button class="way" data-x="${x}"><b>${title}</b><span class="small muted">${text}</span></button>`;
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Other ways to train today</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">
      ${option('style', '⏱ Shorter or longer', `${esc(sessionLabel(plan, session.id))} in the time you have`)}
      ${option('free', '▶ Without the plan', 'An empty workout; add exercises as you go')}
      ${canRefit(plan) ? option('refit', '⇄ Fewer or more sessions', 'Fit the rest of this cycle into the days you have') : ''}
      <p class="hint">Another session first? Close this and tap its letter.</p></div>`);
  sheet.onclick = async (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (!x) return;
    await closeSheet();
    if (x === 'style') openSessionStyle(plan.id, session.id);
    if (x === 'free') startWorkout();
    if (x === 'refit') openRefit(plan.id);
  };
}

// Clicks on the card and on its to-dos. Returns true when handled.
export function onCycleClick(e, redraw) {
  const b = e.target.closest('[data-act]');
  const plan = activePlan();
  if (onEarlyClick(e, redraw) || onGoalNudge(e, plan, redraw)) return true;
  switch (b?.dataset.act) {
    case 'other-ways': openOtherWays(); return true;
    case 'refit': openRefit(plan.id); return true;
    case 'plans': location.hash = '#plans'; return true;
    case 'edit-plan': location.hash = `#plans/${encodeURIComponent(plan.id)}`; return true;
    case 'plan-hide': localStorage.setItem(HIDE, b.dataset.plan); toast('You can find it in Settings → Cycles', 4000); redraw(); return true;
    case 'use-plan': safely(() => usePlan(livePlans().find((p) => p.id === b.dataset.plan))); return true;
    case 'cycle-adjust': openCycleSuggestions(plan.id); return true;
    case 'cycle-later': hideCycleHint(plan); redraw(); return true;
    case 'session': openSession(plan, b.dataset.session); return true;
    default: return false;
  }
}

// One session: exercises, muscles, time; start, skip or edit it.
function openSession(plan, sessionId) {
  const st = cycleStatus(plan, trainingLog());
  const row = st.rows.find((r) => r.session.id === sessionId);
  if (!row) return;
  const { session, state: is, workout, adjusted } = row;
  const stats = timing();
  const items = (session.items || []).filter((i) => state.exMap.has(i.exerciseId));
  const time = sessionTime(session, stats);
  const busy = !!activeWorkout();
  const start = !items.length || is === 'active' ? '' : st.complete ? `▶ Start (cycle ${st.n + 1})` : is === 'done' ? '▶ Do it again' : '▶ Start this session';
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${esc(sessionLabel(plan, sessionId))}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">
      ${time ? `<p><b>${time}</b> <span class="small muted">${stats.measured ? 'based on your past workouts' : 'rough guess until you have logged more workouts'}</span></p>` : ''}
      ${adjusted ? '<div class="row"><span class="small muted grow">Adjusted for this cycle only.</span><button data-x="as-planned">Back to the plan</button></div>' : ''}
      ${items.length ? `<div>${items.map((i) => `<div class="plan-row pic"><span class="grow">${partnerOf(items, i.exerciseId) ? '🔗 ' : ''}${esc(state.exMap.get(i.exerciseId).name)}<b class="ex-plan">${esc(itemText(i, state.exMap.get(i.exerciseId)))}</b></span>${thumb(state.exMap.get(i.exerciseId))}</div>`).join('')}</div>` : '<p class="muted">No exercises yet. Tap Edit to add some.</p>'}
      ${start ? `<button class="${is === 'todo' || st.complete ? 'primary' : ''} big" data-x="start" ${busy ? 'disabled' : ''}>${start}</button>` : ''}
      ${start && !busy && (is === 'todo' || st.complete) ? '<button class="block" data-x="style">⏱ Shorter or longer today</button>' : ''}
      ${start && busy ? '<p class="hint">Finish the current workout first.</p>' : ''}
      <div class="grid2">
        ${workout ? '<button data-x="open">Open workout</button>' : is === 'skipped' ? '<button data-x="unskip">Undo skip</button>' : '<button data-x="skip">Skip this time</button>'}
        <button data-x="edit">✎ Edit</button></div>
      ${items.length ? `${coverageMap(plannedCoverage([session], state.exMap))}${mapLegend()}` : ''}
    </div>`);
  paintThumbs(sheet);
  sheet.onclick = async (e) => {
    const pic = e.target.closest('[data-thumb]')?.dataset.thumb;
    if (pic) { await closeSheet(); openFigure(state.exMap.get(pic)); return; }
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (!x) return;
    await closeSheet();
    if (x === 'start') startSession(plan.id, sessionId);
    if (x === 'style') openSessionStyle(plan.id, sessionId);
    if (x === 'open') location.hash = workout.end ? `#workout/${encodeURIComponent(workout.id)}` : '#workout';
    if (x === 'edit') location.hash = `#plans/${encodeURIComponent(plan.id)}/${encodeURIComponent(sessionId)}`;
    if (x === 'as-planned') editPlan(plan.id, (p) => Object.assign(p, withAdjusted(p, { [sessionId]: null })));
    if (x === 'skip' || x === 'unskip') safely(() => skipSession(activePlan(), sessionId, x === 'skip'));
  };
}

