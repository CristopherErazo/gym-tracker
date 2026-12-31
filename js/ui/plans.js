// Building cycles.  #plans  all cycles  ·  #plans/<id>  one cycle  ·  #plans/<id>/<sessionId>  one session  ·  #plans/<id>/goal  see suggest.js
import { state, save, saveSettings, activePlan, livePlans, trainingLog } from '../store.js';
import {
  liveSessions, sessionOf, currentCycle, cycleStatus, plannedCoverage, itemFor, itemsFromWorkout, swapItem, withReps, itemText,
  withAdjusted, copyOfPlan,
} from '../logic/plans.js';
import { REGION_IDS, regionLabel } from '../logic/muscles.js';
import { isCardio } from '../logic/cardio.js';
import { toMs } from '../logic/time.js';
import { uuid } from '../logic/ids.js';
import { usePlan, startNewCycle, editPlan } from '../actions.js';
import { esc, num, fmtDate, openSheet, closeSheet, toast, safely, go } from './common.js';
import { coverageMap, mapLegend } from './bodymap.js';
import { thumb, paintThumbs, openFigure } from './figure.js';
import { openExercisePicker } from './exercise-picker.js';
import { startDrag, moved } from './drag.js';
import { sessionLabel, sessionTime, timing } from './cycle.js';
import { tidy, pairUp, unpair, moveItem } from '../logic/supersets.js';
import { pairIdeas } from '../logic/styles.js';
import { supersetTag, supersetButton, openPairPicker } from './superset.js';
import { openHelp } from './help.js';
import { goalCard, renderGoal, openPlanSuggestions } from './suggest.js';

const planHash = (id, sessionId = null) => `#plans/${encodeURIComponent(id)}${sessionId ? `/${encodeURIComponent(sessionId)}` : ''}`;
const back = (hash, title, extra = '') => `<div class="row" style="margin:8px 0 12px"><a class="btn ghost icon-btn" href="${hash}" aria-label="Back">←</a><h1 class="grow" style="margin:0">${title}</h1>${extra}</div>`;
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const names = (items) => (items || []).map((i) => state.exMap.get(i.exerciseId)?.name).filter(Boolean).join(', ');

// Editing the exercises of a session ends its one-off adjustment in the current cycle: the newest choice counts.
const editSession = (planId, sessionId, change) => editPlan(planId, (p) => {
  const s = sessionOf(p, sessionId);
  const before = JSON.stringify(s.items || []);
  change(s);
  s.items = tidy(s.items);
  if (JSON.stringify(s.items) !== before) Object.assign(p, withAdjusted(p, { [sessionId]: null }));
});

export function renderPlans(root, planId, sessionId) {
  // Saving a field redraws the screen; keep the field the user has moved on to (and what is typed in it).
  const el = root.contains(document.activeElement) ? document.activeElement : null;
  const keep = el?.dataset?.f && { f: el.dataset.f, i: el.dataset.i, value: el.value };
  const plan = livePlans().find((p) => p.id === planId);
  const session = plan && liveSessions(plan).find((s) => s.id === sessionId);
  root.onpointerdown = null;
  if (session) renderSession(root, plan, session);
  else if (plan && sessionId === 'goal') renderGoal(root, plan, back(planHash(plan.id), 'Goal'));
  else if (plan) renderPlan(root, plan);
  else renderList(root);
  const again = keep && root.querySelector(`[data-f="${keep.f}"]${keep.i ? `[data-i="${keep.i}"]` : ''}`);
  if (again) { again.value = keep.value; again.focus({ preventScroll: true }); }
}

/* ---------- All cycles ---------- */

function renderList(root) {
  const plans = livePlans().sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt));
  const active = activePlan();
  root.innerHTML = `${back('#today', 'Cycles')}
    <p class="small muted" style="margin:0 .3rem .7rem">A cycle is a list of sessions you repeat, in your own rhythm. You can always train without one.</p>
    ${plans.map((p) => `<div class="card tap" data-plan="${esc(p.id)}"><div class="row"><h3 class="grow">${esc(p.name)}</h3>${p === active ? '<span class="tag ok">✓ In use</span>' : ''}</div>
      <div class="small muted">${liveSessions(p).map((s) => esc(s.name || 'Session')).join(' · ') || 'No sessions yet'}</div></div>`).join('')}
    <button class="big add-ex" data-act="new">＋ New cycle</button>`;
  root.onclick = (e) => {
    const id = e.target.closest('[data-plan]')?.dataset.plan;
    if (id) location.hash = planHash(id);
    if (e.target.closest('[data-act="new"]')) safely(async () => {
      const plan = await save('plans', { id: uuid(), name: plans.length ? `My cycle ${plans.length + 1}` : 'My cycle', sessions: [], cycles: [] });
      if (!activePlan()) await usePlan(plan);
      location.hash = planHash(plan.id);
    });
  };
}

/* ---------- One cycle ---------- */

function renderPlan(root, plan) {
  const sessions = liveSessions(plan);
  const cov = plannedCoverage(sessions, state.exMap);
  const none = REGION_IDS.filter((r) => !cov[r].sets).map(regionLabel);
  const inUse = activePlan()?.id === plan.id;
  const stats = timing();
  root.innerHTML = `${back('#plans', 'Cycle', '<button class="icon-btn" data-act="menu" aria-label="More">⋯</button>')}
    <div class="card stack">
      <div><label for="pname">Name</label><input id="pname" data-f="name" value="${esc(plan.name)}" autocomplete="off"></div>
      ${inUse ? `<p class="small muted">✓ In use · cycle ${currentCycle(plan)?.n || 1}</p>` : '<button class="primary block" data-act="use">Use this cycle</button>'}
    </div>
    <h2>Sessions, in order</h2>
    ${sessions.map((s, i) => `<div class="card ex" data-session="${esc(s.id)}"><div class="ex-row">
        ${sessions.length > 1 ? '<button class="drag ghost" data-drag aria-label="Drag to reorder">⠿</button>' : ''}
        <div class="grow" data-act="open"><h3>${esc(sessionLabel(plan, s.id))}</h3>
          <div class="ex-sum">${(s.items || []).length ? `${count(s.items.length, 'exercise')}${sessionTime(s, stats) ? ` · ${sessionTime(s, stats)}` : ''}<br>${esc(names(s.items))}` : 'Empty: tap to add exercises'}</div></div>
        <button class="icon-btn ghost" data-act="session-menu" data-i="${i}" aria-label="Options">⋯</button></div></div>`).join('')}
    <button class="big add-ex" data-act="add">＋ Add session</button>
    ${goalCard(plan)}
    ${sessions.some((s) => (s.items || []).length) ? `<h2>Sets per muscle in one cycle</h2><div class="card stack">${coverageMap(cov)}${mapLegend()}
      <p class="small muted">${none.length ? `Not trained: ${esc(none.join(', '))}` : 'Every muscle gets some work.'}</p></div>` : ''}`;

  root.onpointerdown = (ev) => {
    const handle = ev.target.closest('[data-drag]');
    if (handle) startDrag(ev, handle, root, (from, to) => moveSession(plan.id, from, to));
  };
  root.onchange = (e) => {
    if (e.target.dataset.f !== 'name') return;
    const name = e.target.value.trim();
    if (name) editPlan(plan.id, (p) => { p.name = name; }); else e.target.value = plan.name;
  };
  root.onclick = (e) => {
    const id = e.target.closest('[data-session]')?.dataset.session;
    switch (e.target.closest('[data-act]')?.dataset.act) {
      case 'use': safely(async () => { await usePlan(plan); toast('✓ This cycle is now on Today'); }); break;
      case 'open': location.hash = planHash(plan.id, id); break;
      case 'add': openAddSession(plan); break;
      case 'menu': openPlanMenu(plan); break;
      case 'how-picked': openHelp('picked'); break;
      case 'suggest': openPlanSuggestions(plan.id); break;
      case 'session-menu': openSessionMenu(plan, id); break;
      default:
    }
  };
}

// Positions are those of the visible sessions; removed ones stay at the end.
const moveSession = (planId, from, to) => editPlan(planId, (p) => {
  p.sessions = [...moved(liveSessions(p), from, to), ...p.sessions.filter((s) => s.deleted)];
});

const menuSheet = (title, buttons, onPick) => {
  const sheet = openSheet(`<div class="sheet-head"><h3 class="grow">${esc(title)}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div><div class="stack">${buttons}</div>`);
  sheet.onclick = async (e) => {
    if (e.target.closest('[data-x="close"]')) { closeSheet(); return; }
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m === undefined) return;
    await closeSheet();
    onPick(m);
  };
};

function openPlanMenu(plan) {
  const inUse = activePlan()?.id === plan.id;
  menuSheet(plan.name, `
    ${inUse ? `<button class="block" data-m="restart">↻ Start cycle ${(currentCycle(plan)?.n || 0) + 1} now</button><button class="block" data-m="stop">Stop using it (keep it for later)</button>` : ''}
    <button class="block" data-m="copy">⧉ Make a copy</button>
    <button class="block danger" data-m="delete">Delete cycle</button>`, (m) => safely(async () => {
    if (m === 'restart') {
      const st = cycleStatus(plan, trainingLog());
      const left = st.total - st.done - st.skipped;
      if (left && !confirm(`${count(left, 'session')} of cycle ${st.n} ${left === 1 ? 'is' : 'are'} not done. Start a new cycle anyway?`)) return;
      await startNewCycle(plan);
      toast(`Cycle ${st.n + 1} started`);
    }
    if (m === 'stop') { await saveSettings({ activePlanId: null }); toast('You can find it in Settings → Cycles', 4000); }
    if (m === 'copy') {
      const copy = await save('plans', copyOfPlan(plan, uuid));
      location.hash = planHash(copy.id);
    }
    if (m === 'delete') {
      if (!confirm(`Delete “${plan.name}”? Your workouts stay in History.`)) return;
      if (inUse) await saveSettings({ activePlanId: null });
      await save('plans', { ...plan, deleted: true });
      go('#plans');
    }
  }));
}

function openSessionMenu(plan, sessionId) {
  const list = liveSessions(plan);
  const i = list.findIndex((s) => s.id === sessionId);
  menuSheet(sessionLabel(plan, sessionId), `
    <button class="block" data-m="up" ${i <= 0 ? 'disabled' : ''}>↑ Move up</button>
    <button class="block" data-m="down" ${i >= list.length - 1 ? 'disabled' : ''}>↓ Move down</button>
    <button class="block" data-m="copy">⧉ Duplicate</button>
    <button class="block danger" data-m="remove">Remove from the cycle</button>`, (m) => {
    if (m === 'up' || m === 'down') moveSession(plan.id, i, i + (m === 'up' ? -1 : 1));
    if (m === 'copy') editPlan(plan.id, (p) => {
      const copy = { ...structuredClone(sessionOf(p, sessionId)), id: uuid() };
      copy.name = `${copy.name} (copy)`;
      p.sessions.splice(p.sessions.findIndex((s) => s.id === sessionId) + 1, 0, copy);
    });
    if (m === 'remove' && confirm(`Remove “${list[i].name}” from the cycle? Workouts you did stay in History.`)) editSession(plan.id, sessionId, (s) => { s.deleted = true; });
  });
}

// New session: empty, or a copy of a past workout.
function openAddSession(plan) {
  const past = trainingLog().filter((w) => !w.deleted && w.end).sort((a, b) => toMs(b.start) - toMs(a.start))
    .map((w) => ({ w, items: itemsFromWorkout(w, state.exMap) })).filter((x) => x.items.length).slice(0, 12);
  menuSheet('Add session', `<button class="primary block" data-m="">＋ Empty session</button>
    ${past.length ? `<div><label>Or copy a past workout</label>${past.map(({ w, items }) => `<div class="list-item" data-m="${esc(w.id)}"><div class="grow"><div>${esc(fmtDate(w.start))} · ${count(items.length, 'exercise')}</div>
      <div class="small muted">${esc(names(items))}</div></div></div>`).join('')}</div>` : ''}`, async (m) => {
    const from = past.find((x) => x.w.id === m);
    const session = { id: uuid(), name: `Session ${liveSessions(plan).length + 1}`, items: from?.items || [] };
    await editPlan(plan.id, (p) => { p.sessions = [...liveSessions(p), session, ...p.sessions.filter((s) => s.deleted)]; });
    location.hash = planHash(plan.id, session.id);
  });
}

/* ---------- One session ---------- */

function renderSession(root, plan, session) {
  const items = session.items || [];
  const stats = timing();
  const edit = (change) => editSession(plan.id, session.id, change);
  root.innerHTML = `${back(planHash(plan.id), esc(sessionLabel(plan, session.id)))}
    <div class="card stack">
      <div><label for="sname">Name</label><input id="sname" data-f="name" value="${esc(session.name)}" autocomplete="off" placeholder="e.g. Legs"></div>
      ${items.length ? `<p><b>${sessionTime(session, stats)}</b> <span class="small muted">${stats.measured ? 'based on your past workouts' : 'rough guess until you have logged more workouts'}, incl. warm-up</span></p>` : ''}
      ${activePlan()?.id === plan.id && currentCycle(plan)?.items?.[session.id] ? '<p class="small muted">This cycle uses an adjusted version of this session. Changing the exercises here replaces it.</p>' : ''}
    </div>
    ${items.map((it, i) => {
      const ex = state.exMap.get(it.exerciseId);
      const reps = ex && !isCardio(ex) && ex.measure !== 'time';
      return `<div class="card ex"><div class="ex-row">
          ${items.length > 1 ? '<button class="drag ghost" data-drag aria-label="Drag to reorder">⠿</button>' : ''}
          <div class="grow"><h3>${esc(ex?.name || 'Unknown exercise')}</h3><b class="ex-plan">${esc(itemText(it, ex))}</b>${supersetTag(items, it.exerciseId)}</div>
          ${thumb(ex)}
          <button class="icon-btn ghost" data-act="menu" data-i="${i}" aria-label="Options">⋯</button></div>
        ${isCardio(ex) ? '' : `<div class="plan-item">
          <div><span class="small muted">Sets</span><div class="row"><button data-act="sets" data-i="${i}" data-d="-1" aria-label="Fewer sets">−</button><b>${it.sets}</b><button data-act="sets" data-i="${i}" data-d="1" aria-label="More sets">+</button></div></div>
          ${reps ? `<div><span class="small muted">Reps</span><div class="row"><input data-f="repMin" data-i="${i}" inputmode="numeric" value="${it.repMin ?? ''}" aria-label="Fewest reps"><span>–</span><input data-f="repMax" data-i="${i}" inputmode="numeric" value="${it.repMax ?? ''}" aria-label="Most reps"></div></div>` : ''}</div>`}
      </div>`;
    }).join('')}
    <button class="big add-ex" data-act="add">＋ Add exercise</button>
    ${pairIdeas(items, stats, state.exMap).length ? '<button class="block" data-act="pairs" style="margin-top:.6rem">🔗 Save time with supersets</button>' : ''}
    ${items.length ? `<h2>Sets per muscle</h2><div class="card stack">${coverageMap(plannedCoverage([session], state.exMap))}${mapLegend()}</div>` : ''}
    <a class="btn primary big" href="${planHash(plan.id)}" style="margin-top:.7rem">Done</a>`;

  paintThumbs(root);
  root.onpointerdown = (ev) => {
    const handle = ev.target.closest('[data-drag]');
    if (handle) startDrag(ev, handle, root, (from, to) => edit((s) => { s.items = moved(s.items, from, to); }));
  };
  root.onchange = (e) => {
    const { f, i } = e.target.dataset;
    if (f === 'name') {
      const name = e.target.value.trim();
      if (name) edit((s) => { s.name = name; }); else e.target.value = session.name;
    } else if (f) {
      const v = num(e.target.value, NaN);
      if (v > 0) edit((s) => { s.items[i] = withReps(s.items[i], f, v); }); else e.target.value = items[i][f] ?? '';
    }
  };
  root.onclick = (e) => {
    const pic = e.target.closest('[data-thumb]')?.dataset.thumb;
    if (pic) { openFigure(state.exMap.get(pic)); return; }
    const b = e.target.closest('[data-act]');
    const i = Number(b?.dataset.i);
    switch (b?.dataset.act) {
      case 'sets': edit((s) => { s.items[i].sets = Math.max(1, Math.min(20, s.items[i].sets + Number(b.dataset.d))); }); break;
      case 'menu': openItemMenu(edit, items, i); break;
      case 'pairs': openPairIdeas(edit, items, stats); break;
      case 'add': openExercisePicker({ added: new Set(items.map((x) => x.exerciseId)), onPick: (id) => addItem(edit, items, id) }); break;
      default:
    }
  };
}

const inSession = (items, id) => {
  if (!items.some((x) => x.exerciseId === id)) return false;
  toast('Already in this session');
  return true;
};

function addItem(edit, items, id) {
  if (!inSession(items, id)) edit((s) => { s.items = [...(s.items || []), itemFor(state.exMap.get(id), state.settings)]; });
}

// Pairs that save the most time, one tap each.
function openPairIdeas(edit, items, stats) {
  const ideas = pairIdeas(items, stats, state.exMap).slice(0, 5);
  const name = (id) => esc(state.exMap.get(id).name);
  menuSheet('Supersets that save time', `<p class="small muted">One set of each in turns, then the rest. Tap one to use it.</p>
    <div>${ideas.map((p, k) => `<div class="list-item" data-m="${k}"><div class="grow"><div>${name(p.a)} + ${name(p.b)}</div><div class="small muted">saves about ${Math.round(p.ms / 60000)} min</div></div></div>`).join('')}</div>`,
  (k) => edit((s) => { s.items = pairUp(s.items, ideas[k].a, ideas[k].b, uuid()); }));
}

function openItemMenu(edit, items, i) {
  const ex = state.exMap.get(items[i].exerciseId);
  menuSheet(ex?.name || 'Unknown exercise', `
    ${ex ? '<button class="block" data-m="swap">⇄ Swap for a similar exercise</button>' : ''}
    ${supersetButton(items, items[i].exerciseId)}
    <button class="block" data-m="up" ${i <= 0 ? 'disabled' : ''}>↑ Move up</button>
    <button class="block" data-m="down" ${i >= items.length - 1 ? 'disabled' : ''}>↓ Move down</button>
    <button class="block danger" data-m="remove">Remove from session</button>`, (m) => {
    if (m === 'up' || m === 'down') edit((s) => { s.items = moveItem(s.items, items[i].exerciseId, m === 'up' ? -1 : 1); });
    if (m === 'pair') openPairPicker(items, items[i].exerciseId, (id) => edit((s) => { s.items = pairUp(s.items, items[i].exerciseId, id, uuid()); }));
    if (m === 'unpair') edit((s) => { s.items = unpair(s.items, items[i].exerciseId); });
    if (m === 'remove') edit((s) => { s.items = s.items.filter((_, k) => k !== i); });
    if (m === 'swap') openExercisePicker({
      added: new Set(items.map((x) => x.exerciseId)), like: ex,
      onPick: (id) => { if (!inSession(items, id)) edit((s) => { s.items[i] = swapItem(s.items[i], state.exMap.get(id), state.settings); }); },
    });
  });
}
