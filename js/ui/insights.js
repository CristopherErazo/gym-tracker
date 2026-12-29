// History → Progress: sets per week or cycle, progress per exercise, pain noted. All calculated from the log.
import { state, activePlan, trainingLog } from '../store.js';
import { trendOf, trendsByExercise, weeksUntil, setsInWeek, setsInCycle } from '../logic/insights.js';
import { painSummary, painText, PAIN_LEVELS } from '../logic/wellbeing.js';
import { REGIONS, regionLabel } from '../logic/muscles.js';
import { formatSetsShort } from '../logic/stats.js';
import { fmtNum, unitOf, isAssisted } from '../logic/units.js';
import { isCardio } from '../logic/cardio.js';
import { lineChart, barChart, sparkline } from './charts.js';
import { esc, fmtDate, agoText, typeLabel, mainMusclesText } from './common.js';

const ui = { by: null, region: '', all: false };
const FEW = 8; // exercises shown before "Show all"

export const historyTabs = (on) => `<div class="seg" style="margin-bottom:.7rem">${[['', 'Workouts'], ['progress', 'Progress']].map(([v, l]) => `<button data-tab="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;
export function onHistoryTab(e) {
  const b = e.target.closest('button[data-tab]');
  if (b) location.hash = b.dataset.tab ? '#history/progress' : '#history';
  return !!b;
}

const day = (ms) => fmtDate(ms, { day: 'numeric', month: 'short' });
const withUnit = (y, t) => `${fmtNum(y)} ${t.unit}`;
const setsText = (p, ex) => formatSetsShort(p.sets, { timed: ex.measure === 'time', unit: unitOf(ex), assisted: isAssisted(ex), cardio: isCardio(ex) });
const change = (from, to) => { const d = Math.round((to - from) * 10) / 10; return d ? `${d > 0 ? '+' : '−'}${fmtNum(Math.abs(d))}` : '±0'; };

function volumeCard() {
  const plan = activePlan();
  const cycles = (plan?.cycles || []).slice(-8);
  const by = cycles.length ? ui.by || 'week' : 'week';
  const ws = trainingLog();
  const n = (x) => `${fmtNum(x)} set${x === 1 ? '' : 's'}`;
  const bars = by === 'cycle'
    ? cycles.map((c) => { const y = setsInCycle(plan, c, ws, state.exMap, ui.region); return { y, name: `C${c.n}`, value: n(y), text: `cycle ${c.n}, since ${day(c.start)}` }; })
    : weeksUntil(new Date(), ws, { weekStartsOn: state.settings.weekStartsOn }).map((w) => { const y = setsInWeek(w, ws, state.exMap, ui.region); return { y, name: day(w.from), value: n(y), text: w.current ? 'this week so far' : `week of ${day(w.from)}` }; });
  return `<h2>Sets per ${by}</h2><div class="card stack" id="volume">
      ${cycles.length ? `<div class="seg">${[['week', 'Weeks'], ['cycle', 'Cycles']].map(([v, l]) => `<button data-by="${v}" class="${v === by ? 'on' : ''}" aria-pressed="${v === by}">${l}</button>`).join('')}</div>` : ''}
      <select id="region" aria-label="Muscle"><option value="">All muscles</option>${REGIONS.map((r) => `<option value="${r.id}" ${ui.region === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select>
      ${barChart(bars, { label: `Sets per ${by}, ${ui.region ? regionLabel(ui.region) : 'all muscles'}` })}
      <p class="hint">${ui.region ? 'A set counts 1 for a main muscle, ½ or ¼ for a helping one.' : 'Working sets, without warm-ups and cardio.'}</p></div>`;
}

function exerciseRow({ ex, trend: t }) {
  const last = t.points.at(-1);
  const best = !isCardio(ex) && last.y === t.best && last.y !== t.points[0].y;
  return `<div class="list-item" data-ex="${esc(ex.id)}">
      <div class="grow"><div>${esc(ex.name)}</div><div class="small muted">${agoText(last.at)} · ${t.points.length} workout${t.points.length === 1 ? '' : 's'}${best ? ' · 🏆 best' : ''}</div></div>
      ${sparkline(t.points)}
      <div class="ins-val"><b>${esc(withUnit(last.y, t))}</b>${t.points.length > 1 ? `<div class="small muted">${change(t.points[0].y, last.y)}</div>` : ''}</div></div>`;
}

function painCard() {
  const rows = painSummary(trainingLog());
  if (!rows.length) return '';
  return `<h2>Pain noted, last 90 days</h2><div class="card">
      ${rows.map((r) => `<div class="list-item" style="cursor:default"><div class="grow"><div>🩹 ${esc(painText(r))}</div>
        <div class="small muted">${r.exerciseIds.length ? `with ${esc(r.exerciseIds.map((id) => state.exMap.get(id)?.name).filter(Boolean).join(', '))}` : 'not linked to an exercise'}</div></div>
        <div class="ins-val"><b>${r.count} workout${r.count === 1 ? '' : 's'}</b><div class="small muted">${agoText(r.last)} · ${PAIN_LEVELS[r.worst - 1]?.toLowerCase() || ''} at worst</div></div></div>`).join('')}
      <p class="hint">Strong pain, or pain that keeps coming back: ask a doctor or physiotherapist.</p></div>`;
}

export function renderProgress(root, exId) {
  if (exId && state.exMap.has(exId)) { renderExercise(root, state.exMap.get(exId)); return; }
  const rows = trendsByExercise(trainingLog(), state.exMap);
  const shown = ui.all ? rows : rows.slice(0, FEW);
  root.innerHTML = `<div class="page-head"><h1>History</h1></div>${historyTabs('progress')}
    ${rows.length ? `${volumeCard()}
      <h2>Exercises</h2><div class="card">${shown.map(exerciseRow).join('')}
        ${rows.length > shown.length ? `<button class="block" data-act="all" style="margin-top:.7rem">Show all ${rows.length}</button>` : ''}
        <p class="hint">Estimated max for weights; the small number is the change since the first time. Tap one for its chart.</p></div>
      ${painCard()}`
      : `<div class="card empty"><div class="ico">📈</div><p><b>Nothing to show yet</b></p><p class="muted">Charts appear after your first finished workout.</p></div>${painCard()}`}`;
  root.onclick = (e) => {
    if (onHistoryTab(e)) return;
    const ex = e.target.closest('[data-ex]')?.dataset.ex;
    const by = e.target.closest('[data-by]')?.dataset.by;
    if (ex) location.hash = `#history/progress/${ex}`;
    if (by) { ui.by = by; renderProgress(root); }
    if (e.target.closest('[data-act="all"]')) { ui.all = true; renderProgress(root); }
  };
  root.onchange = (e) => { if (e.target.id === 'region') { ui.region = e.target.value; renderProgress(root); } };
}

function renderExercise(root, ex) {
  const t = trendOf(ex, trainingLog());
  const pts = t.points;
  const tile = (label, value) => `<div><span class="small muted">${label}</span><b>${esc(value)}</b></div>`;
  root.innerHTML = `<div class="page-head"><a class="btn ghost icon-btn" href="#history/progress" aria-label="Back">←</a><h1>${esc(ex.name)}</h1></div>
    <p class="small muted" style="margin:0 .3rem .6rem">${esc(typeLabel(ex.type))}${isCardio(ex) ? '' : ` · ${esc(mainMusclesText(ex))}`}</p>
    ${pts.length ? `<div class="card stack">
        <div class="tiles">${tile('Last', withUnit(pts.at(-1).y, t))}${pts.length > 1 ? tile('Best', withUnit(t.best, t)) : ''}${pts.length > 1 ? tile(`Since ${day(pts[0].at)}`, `${change(pts[0].y, pts.at(-1).y)} ${t.unit}`) : ''}</div>
        <b>${esc(t.label)} in ${esc(t.unit)}${t.lowerIsBetter ? ' <span class="muted small">(less = stronger)</span>' : ''}</b>
        ${pts.length < 2 ? '<p class="small muted">The chart starts with the second workout.</p>' : lineChart(pts.map((p) => ({ at: p.at, y: p.y, value: withUnit(p.y, t), text: `${day(p.at)} · ${setsText(p, ex)}` })), { label: `${ex.name}, ${t.label}` })}
        ${t.note ? `<p class="hint">${esc(t.note)}</p>` : ''}</div>
      <h2>Workouts</h2><div class="card">${[...pts].reverse().map((p) => `<div class="list-item" data-workout="${esc(p.workoutId)}">
        <div class="grow"><div>${esc(fmtDate(p.at))}${pts.length > 1 && !isCardio(ex) && p.y === t.best ? ' <span class="tag ok">🏆 best</span>' : ''}</div><div class="small muted">${esc(setsText(p, ex))}</div></div>
        <div class="ins-val"><b>${esc(withUnit(p.y, t))}</b></div></div>`).join('')}</div>`
      : '<div class="card empty"><p class="muted">Nothing to show yet: this exercise has no finished workout.</p></div>'}`;
  root.onclick = (e) => {
    const id = e.target.closest('[data-workout]')?.dataset.workout;
    if (id) location.hash = `#workout/${id}/${ex.id}`;
  };
}
