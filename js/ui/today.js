// Today: the cycle with its next session, a To do card, and one muscle card (map + what is missing).
import { state, activeWorkout, activePlan, trainingLog } from '../store.js';
import { MUSCLES } from '../logic/constants.js';
import { REGIONS, REGION_IDS, regionLabel } from '../logic/muscles.js';
import { setsBetween, regionCoverage, stepForShare } from '../logic/coverage.js';
import { cycleCoverage } from '../logic/plans.js';
import { cycleRows, weekRows, isMissing, regionsOf, groupBy, lastPerRegion } from '../logic/muscleview.js';
import { fmtNum } from '../logic/units.js';
import { shareMap, shareLegend, regionAt } from './bodymap.js';
import { weeklyMuscleSets, lastTrained, targetFor, workoutSummary } from '../logic/stats.js';
import { weekStart, formatDuration } from '../logic/time.js';
import { esc, muscleLabel, agoText, fmtDate, toast, safely } from './common.js';
import { cycleCard, cycleTodos, onCycleClick, startButtons, onStartClick } from './cycle.js';
import { openHelp } from './help.js';
import { workoutHash } from './backbar.js';
import { exportJson, backupDue, backupText } from '../actions.js';
import { needsTagReview } from '../logic/knowledge.js';

const LATER = 'gt.tagsLater'; // UI state: the user hid the muscle-tag to-do (it stays reachable in Settings)
const PERIOD = 'gt.mapPeriod'; // UI state: 'cycle' (default when a cycle is in use), '7d' (default otherwise) or 'week'
const ROWS = 6; // in the short list beside the map
const ui = { sel: null, listOpen: false, todoOpen: false }; // sel: 'r:<region>' or 'g:<muscle group>'

const setsText = (n) => `${fmtNum(n)} set${n === 1 ? '' : 's'}`;
const byText = (by) => by.slice(0, 4).map((b) => `${state.exMap.get(b.exerciseId)?.name} ${fmtNum(b.sets)}`).join(' · ');
const ago = (ms) => (ms === null ? 'never' : agoText(ms));

/* ---------- Muscles ---------- */

// Everything the card needs for the chosen period. A cycle is compared with its plan, a week with the weekly targets.
function muscleData() {
  const now = new Date();
  const s = state.settings;
  const plan = activePlan();
  const log = trainingLog();
  const periods = [...(plan ? [['cycle', 'This cycle']] : []), ['7d', plan ? '7 days' : 'Last 7 days'], ['week', 'This week']];
  const stored = localStorage.getItem(PERIOD);
  const period = periods.some(([v]) => v === stored) ? stored : periods[0][0];
  const base = { period, periods, now, regionLast: lastPerRegion(log, state.exMap, { now }) };
  if (period === 'cycle') {
    const cov = cycleCoverage(plan, log, state.exMap);
    return { ...base, ...cov, rows: cycleRows(cov, base.regionLast) };
  }
  const from = period === 'week' ? weekStart(now, s.weekStartsOn).getTime() : now.getTime() - 7 * 86400000;
  const sets = setsBetween(log, from, now.getTime());
  const totals = weeklyMuscleSets(log, state.exMap, { now, from });
  return { ...base, from, sets, done: regionCoverage(sets, state.exMap), rows: weekRows(totals, lastTrained(log, state.exMap, { now }), (m) => targetFor(s, m), now) };
}

const nameOf = (d, id) => (d.planned ? regionLabel(id) : muscleLabel(id));
const groupOfRegion = (id) => REGIONS.find((r) => r.id === id).group;

// Sets and target per region: the plan for a cycle, else the weekly target of the region's group.
function shares(d) {
  if (d.planned) return Object.fromEntries(REGION_IDS.map((r) => [r, { sets: d.done[r].sets, target: d.planned[r].sets }]));
  const byGroup = new Map(d.rows.map((r) => [r.id, r]));
  return Object.fromEntries(REGION_IDS.map((r) => [r, byGroup.get(groupOfRegion(r))]));
}

const pct = (r) => (r.target > 0 ? Math.min(100, (r.sets / r.target) * 100) : 100);

function sideList(d) {
  const left = d.rows.filter(isMissing);
  if (!left.length) {
    const empty = d.planned && !d.rows.some((r) => r.target > 0);
    return `<p class="small muted">${empty ? 'This cycle has no exercises yet.' : d.planned ? '✓ Everything planned in this cycle is done.' : '✓ Every weekly target is reached.'}</p>`;
  }
  const kind = d.planned ? 'r' : 'g';
  return left.slice(0, ROWS).map((r) => `<button class="mrow st-${d.planned ? 'plan' : r.status}${ui.sel === `${kind}:${r.id}` ? ' on' : ''}" data-sel="${kind}:${r.id}" aria-label="${esc(nameOf(d, r.id))}: ${fmtNum(r.sets)} of ${setsText(r.target)}">
      <span class="mrow-top"><span class="mrow-name">${esc(nameOf(d, r.id))}</span><b>${Math.round(r.sets)}/${Math.round(r.target)}</b></span>
      <span class="bar"><span style="width:${pct(r)}%"></span></span></button>`).join('');
}

// Two lines under the map: the tapped muscle, or a summary.
function detail(d) {
  const [kind, id] = (ui.sel || '').split(':');
  if (kind === 'g') {
    const r = d.rows.find((x) => x.id === id);
    return [`${muscleLabel(id)}: ${fmtNum(r.sets)} of ${setsText(r.target)} · ${ago(r.last)}`, byText(groupBy(d.sets, state.exMap, id)) || 'Not trained in this period.'];
  }
  if (kind === 'r') {
    const done = byText(d.done[id].by);
    const ahead = d.missing && d.missing[id].sets >= 1 ? byText(d.missing[id].by) || 'no session left in this cycle trains it' : '';
    return [`${regionLabel(id)}: ${d.planned ? `${fmtNum(d.done[id].sets)} of ${setsText(d.planned[id].sets)} planned` : setsText(d.done[id].sets)} · ${ago(d.regionLast[id])}`,
      [done || 'Not trained in this period.', ahead && `Coming up: ${ahead}`].filter(Boolean).join('\n')];
  }
  if (d.planned) return ['', 'Most missing first. Tap a muscle for its exercises.'];
  const day = (x) => fmtDate(x, { day: 'numeric', month: 'short' });
  return [`${d.rows.filter((r) => r.status === 'met').length} of ${MUSCLES.length} muscle groups reached their weekly target`,
    `${day(new Date(d.from))} – ${day(d.now)}. Tap a muscle for its exercises.`];
}

// 'met' | 'recent' | 'behind' | 'none' (behind with zero sets)
function pill(r) {
  if (r.status === 'met') return '<span class="pill met">✓ Done</span>';
  if (r.status === 'recent') return '<span class="pill recent">Resting</span>';
  return r.sets === 0 ? '<span class="pill none">Not yet</span>' : `<span class="pill behind">${Math.ceil(r.target - r.sets)} to go</span>`;
}

function fullList(d) {
  const max = Math.max(10, ...REGION_IDS.map((r) => Math.max(d.done[r].sets, d.planned?.[r].sets || 0)));
  const ids = d.planned ? d.rows.map((r) => r.id) : [...REGION_IDS].sort((a, b) => d.done[a].sets - d.done[b].sets);
  const groups = d.planned ? '' : `<div class="row"><span class="small muted grow">Weekly targets. Main muscles only.</span><button class="info-btn" data-act="legend" aria-label="What do the colors mean?">ⓘ</button></div>
    ${d.rows.map((r) => `<div class="muscle st-${r.status === 'behind' && !r.sets ? 'none' : r.status}">
      <div class="top"><span class="name">${esc(muscleLabel(r.id))}</span>${pill(r)}</div>
      <div class="sub"><span class="bar"><span style="width:${pct(r)}%"></span></span><span>${fmtNum(r.sets)} of ${r.target} sets · ${ago(r.last)}</span></div></div>`).join('')}
    <p class="small muted" style="margin-top:1rem">With helping muscles:</p>`;
  const color = (r) => (d.planned ? stepForShare(d.done[r].sets, d.planned[r].sets) : 2);
  return `${groups}
    <div class="bm-list with-last">${ids.map((r) => `<span>${esc(regionLabel(r))}</span><span class="bar"><span style="width:${(d.done[r].sets / max) * 100}%;background:var(--bm-${color(r)})"></span></span><b>${fmtNum(d.done[r].sets)}${d.planned ? ` / ${fmtNum(d.planned[r].sets)}` : ''}</b><span class="small muted">${ago(d.regionLast[r])}</span>`).join('')}</div>
    <p class="hint">A set counts 1 for a main muscle, ½ or ¼ for the others.${d.planned ? ' Second number: planned in this cycle. Workouts outside the plan count too.' : ''}</p>`;
}

function muscleCard() {
  const d = muscleData();
  if (ui.sel?.startsWith(d.planned ? 'g:' : 'r:')) ui.sel = null; // a cycle counts regions, a week muscle groups
  const values = shares(d);
  const [kind, id] = (ui.sel || '').split(':');
  const [title, text] = detail(d);
  return `<div class="card stack" id="mapcard">
      <div class="seg">${d.periods.map(([v, l]) => `<button data-period="${v}" class="${v === d.period ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="muscle-view"><div class="mv-map">${shareMap(values, { tappable: true, selected: kind === 'g' ? regionsOf(id) : id || null })}</div>
        <div class="mv-list">${sideList(d)}</div></div>
      ${shareLegend(REGION_IDS.some((r) => values[r].sets > 0 && !(values[r].target > 0)))}
      <div class="bm-detail" aria-live="polite">${title ? `<b>${esc(title)}</b>` : ''}<div class="small muted">${esc(text).replaceAll('\n', '<br>')}</div></div>
      <details ${ui.listOpen ? 'open' : ''} data-list><summary class="muted">Show all muscles</summary>${ui.listOpen ? fullList(d) : ''}</details>
    </div>`;
}

/* ---------- To do ---------- */

function todos() {
  const review = localStorage.getItem(LATER) ? 0 : needsTagReview(state.exMap).length;
  return [
    !state.readOnly && backupDue() && { title: 'Back up your data', html: `<p><b>💾 ${backupText()}</b></p><p class="small muted">Your data lives only on this phone.</p><button class="primary block" data-act="export">Export a backup</button>` },
    ...cycleTodos(),
    review && { title: 'Check muscles', html: `<p><b>🏷️ Check the muscles of ${review} exercise${review === 1 ? '' : 's'} you created</b></p>
       <p class="small muted">The app suggests them; you accept or change each one.</p>
       <div class="grid2"><button class="primary" data-act="tags">Check now</button><button data-act="tags-later">Hide</button></div>` },
  ].filter(Boolean);
}

function todoCard() {
  const list = todos();
  if (!list.length) return '';
  return `<details class="fold todo" ${ui.todoOpen ? 'open' : ''} data-todo><summary>📋 To do <span class="tag warm">${list.length}</span><span class="todo-first">${esc(list[0].title)}${list.length > 1 ? ', …' : ''}</span></summary>
    <div class="body">${list.map((t) => `<div class="todo-item">${t.html}</div>`).join('')}</div></details>`;
}

/* ---------- Screen ---------- */

export function renderToday(root) {
  const active = activeWorkout();
  const plan = activePlan();
  const anyData = trainingLog().some((w) => !w.deleted && (w.sets || []).length);
  const resume = active ? `<div><button class="go big" data-act="resume">▶ Resume workout</button>
     <p class="muted small pad" style="text-align:center">In progress · ${formatDuration(Date.now() - new Date(active.start))} · ${workoutSummary(active, state.exMap).workingSets} sets so far</p></div>` : '';

  root.innerHTML = `
    <div class="page-head"><h1>Today</h1><button class="help-btn" data-act="help" aria-label="How it works">?</button></div>
    ${plan ? cycleCard(resume) : `<div style="margin-bottom:.7rem">${resume || startButtons()}</div>`}
    ${anyData ? '' : `<div class="card"><p><b>New here?</b> Tap Start workout when you're at the gym. Then this screen shows which muscles you trained.</p>
       <button class="block" data-act="help">How it works</button></div>`}
    ${todoCard()}
    ${anyData || plan ? `<h2>Muscles</h2>${muscleCard()}` : ''}`;

  root.onclick = (e) => {
    const card = e.target.closest('#mapcard');
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (e.target.closest('[data-todo] > summary')) { ui.todoOpen = !ui.todoOpen; return; }
    if (card && !act) {
      const period = e.target.closest('[data-period]')?.dataset.period;
      const picked = e.target.closest('.mrow')?.dataset.sel;
      if (e.target.closest('[data-list] summary')) { e.preventDefault(); ui.listOpen = !ui.listOpen; }
      else if (period) localStorage.setItem(PERIOD, period);
      else if (picked) ui.sel = picked === ui.sel ? null : picked;
      else if (e.target.closest('.bodymap')) {
        const r = regionAt(e);
        const next = r && (muscleData().planned ? `r:${r}` : `g:${groupOfRegion(r)}`);
        ui.sel = next && ui.sel !== next ? next : null;
      }
      else return;
      card.outerHTML = muscleCard();
      return;
    }
    if (onStartClick(e) || onCycleClick(e, () => renderToday(root))) return;
    if (act === 'resume') location.hash = workoutHash();
    if (act === 'help') openHelp('start');
    if (act === 'legend') openHelp('today');
    if (act === 'export') safely(exportJson);
    if (act === 'tags') location.hash = '#settings/tags';
    if (act === 'tags-later') { localStorage.setItem(LATER, '1'); toast('You can still do it in Settings → Exercises', 4000); renderToday(root); }
  };
}
