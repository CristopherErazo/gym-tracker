import { state, activeWorkout, activePlan, trainingLog } from '../store.js';
import { MUSCLES } from '../logic/constants.js';
import { REGION_IDS, regionLabel } from '../logic/muscles.js';
import { setsBetween, regionCoverage, stepForSets } from '../logic/coverage.js';
import { cycleCoverage } from '../logic/plans.js';
import { fmtNum } from '../logic/units.js';
import { coverageMap, mapLegend, regionAt } from './bodymap.js';
import { weeklyMuscleSets, lastTrained, muscleStatus, targetFor, workoutSummary } from '../logic/stats.js';
import { weekStart, formatDuration } from '../logic/time.js';
import { esc, muscleLabel, agoText, fmtDate, toast } from './common.js';
import { cycleCard, onCycleClick, startButtons, onStartClick, ring } from './cycle.js';
import { openHelp } from './help.js';
import { workoutHash } from './backbar.js';
import { needsTagReview } from '../logic/knowledge.js';

const LATER = 'gt.tagsLater'; // UI state: the user hid the muscle-tag card (it stays reachable in Settings)

const PERIOD = 'gt.mapPeriod'; // UI state: 'cycle' (default when a cycle is in use), '7d' (default otherwise) or 'week'
const ui = { region: null, listOpen: false, missing: false };

const setsText = (n) => `${fmtNum(n)} set${n === 1 ? '' : 's'}`;
const byText = (by) => by.slice(0, 4).map((b) => `${state.exMap.get(b.exerciseId)?.name} ${fmtNum(b.sets)}`).join(' · ');

// Sets per muscle in the chosen period. For a cycle also what is planned and still missing.
function mapData(now, ws) {
  const plan = activePlan();
  const periods = [...(plan ? [['cycle', 'This cycle']] : []), ['7d', plan ? '7 days' : 'Last 7 days'], ['week', 'This week']];
  const stored = localStorage.getItem(PERIOD);
  const period = periods.some(([v]) => v === stored) ? stored : periods[0][0];
  if (period === 'cycle') return { period, periods, ...cycleCoverage(plan, trainingLog(), state.exMap) };
  const from = period === 'week' ? ws.getTime() : now.getTime() - 7 * 86400000;
  return { period, periods, done: regionCoverage(setsBetween(trainingLog(), from, now.getTime()), state.exMap) };
}

// Body map of sets per muscle, with details for the tapped one.
function mapCard(now, ws) {
  const { period, periods, done, planned, missing } = mapData(now, ws);
  const showMissing = !!missing && ui.missing;
  const cov = showMissing ? missing : done;
  const sel = ui.region;
  const max = Math.max(10, ...REGION_IDS.map((r) => Math.max(done[r].sets, planned?.[r].sets || 0)));
  const untrained = REGION_IDS.filter((r) => !done[r].sets).map(regionLabel);
  const left = missing ? REGION_IDS.filter((r) => missing[r].sets >= 1).sort((a, b) => missing[b].sets - missing[a].sets) : [];
  const leftText = left.slice(0, 6).map((r) => `${regionLabel(r)} ${fmtNum(missing[r].sets)}`).join(' · ') + (left.length > 6 ? ` · ${left.length - 6} more` : '');
  const hasPlan = planned && REGION_IDS.some((r) => planned[r].sets);
  const summary = missing
    ? (!hasPlan ? 'This cycle has no exercises yet.' : left.length ? `Still missing: ${leftText}` : 'Everything planned in this cycle is done.')
    : (untrained.length === REGION_IDS.length ? 'Nothing logged in this period yet.' : untrained.length ? `Not trained: ${untrained.join(', ')}` : 'Every muscle got some work.');
  const title = sel && (missing ? `${regionLabel(sel)}: ${fmtNum(done[sel].sets)} of ${setsText(planned[sel].sets)} planned` : `${regionLabel(sel)}: ${setsText(done[sel].sets)}`);
  const by = sel && (showMissing
    ? (byText(missing[sel].by) ? `Coming up: ${byText(missing[sel].by)}` : missing[sel].sets ? 'No session left in this cycle trains it.' : 'Nothing missing.')
    : byText(done[sel].by) || 'Not trained in this period.');
  return `<div class="card stack" id="mapcard">
      <div class="seg">${periods.map(([v, l]) => `<button data-period="${v}" class="${v === period ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${missing ? `<div class="chips center">${[['', 'Done so far'], ['1', 'Still missing']].map(([v, l]) => `<button class="chip${!!v === showMissing ? ' on' : ''}" data-missing="${v}" aria-pressed="${!!v === showMissing}">${l}</button>`).join('')}</div>` : ''}
      ${coverageMap(cov, { tappable: true, selected: sel, title: showMissing ? 'Sets still missing' : 'Sets per muscle' })}
      ${mapLegend()}
      <div class="bm-detail" aria-live="polite">${sel
        ? `<b>${esc(title)}</b><div class="small muted">${esc(by)}</div>`
        : `<b>Tap a muscle to see its sets</b><div class="small muted">${esc(summary)}</div>`}</div>
      <details ${ui.listOpen ? 'open' : ''} data-list><summary class="muted">All muscles as a list</summary>
        <div class="bm-list">${REGION_IDS.map((r) => `<span>${esc(regionLabel(r))}</span><span class="bar"><span style="width:${(done[r].sets / max) * 100}%;background:var(--bm-${stepForSets(done[r].sets)})"></span></span><b>${fmtNum(done[r].sets)}${planned ? ` / ${fmtNum(planned[r].sets)}` : ''}</b>`).join('')}</div>
        <p class="hint">Includes helping muscles: a set counts 1 for a main muscle, ½ or ¼ for the others.${planned ? ' Second number: planned in one cycle. Workouts outside the plan count too.' : ''}</p></details>
    </div>`;
}

// 'met' | 'recent' | 'behind' | 'none' (behind with zero sets this week)
function pill(st, sets, target) {
  if (st === 'met') return '<span class="pill met">✓ Done</span>';
  if (st === 'recent') return '<span class="pill recent">Resting</span>';
  if (sets === 0) return '<span class="pill none">Not yet</span>';
  return `<span class="pill behind">${Math.ceil(target - sets)} to go</span>`;
}

export function renderToday(root) {
  const now = new Date();
  const s = state.settings;
  const totals = weeklyMuscleSets(trainingLog(), state.exMap, { now, weekStartsOn: s.weekStartsOn });
  const last = lastTrained(trainingLog(), state.exMap, { now });
  const ws = weekStart(now, s.weekStartsOn);
  const we = new Date(ws); we.setDate(we.getDate() + 6);
  const active = activeWorkout();
  const sum = active ? workoutSummary(active, state.exMap) : null;

  const rows = MUSCLES.map((m) => {
    const target = targetFor(s, m);
    const sets = totals[m];
    let st = muscleStatus({ sets, target, lastMs: last[m], now });
    const cls = st === 'behind' && sets === 0 ? 'none' : st;
    const pct = target > 0 ? Math.min(100, (sets / target) * 100) : 100;
    return { m, html: `<div class="muscle st-${cls}">
      <div class="top"><span class="name">${esc(muscleLabel(m))}</span>${pill(st, sets, target)}</div>
      <div class="sub"><span class="bar"><span style="width:${pct}%"></span></span><span>${sets} of ${target} sets · ${last[m] === null ? 'never' : agoText(last[m], now)}</span></div>
    </div>`, st, met: st === 'met' };
  });
  const metCount = rows.filter((r) => r.met).length;
  const anyData = trainingLog().some((w) => !w.deleted && (w.sets || []).length);

  const toReview = localStorage.getItem(LATER) ? 0 : needsTagReview(state.exMap).length;

  root.innerHTML = `
    <div class="page-head"><h1>Today</h1><button class="help-btn" data-act="help" aria-label="How it works">?</button></div>
    ${active
      ? `<button class="go big" data-act="resume">▶ Resume workout</button>
         <p class="muted small pad" style="text-align:center">In progress · ${formatDuration(now - new Date(active.start))} · ${sum.workingSets} sets so far</p>`
      : startButtons()}
    ${anyData || activePlan() ? cycleCard() : ''}
    ${anyData ? '' : `<div class="card" style="margin-top:.7rem"><p><b>New here?</b> Tap Start workout when you're at the gym. The colored list below fills in as you log sets.</p>
       <button class="block" data-act="help">How it works</button></div>`}
    ${toReview ? `<div class="card stack" style="margin-top:.7rem"><p><b>🏷️ Check the muscles of ${toReview} exercise${toReview === 1 ? '' : 's'} you created</b></p>
       <p class="small muted">The app suggests them; you accept or change each one.</p>
       <div class="grid2"><button class="primary" data-act="tags">Check now</button><button data-act="tags-later">Hide</button></div></div>` : ''}
    ${anyData || activePlan() ? `<h2>Muscle map</h2>${mapCard(now, ws)}` : ''}
    <h2>This week · ${fmtDate(ws, { day: 'numeric', month: 'short' })} – ${fmtDate(we, { day: 'numeric', month: 'short' })}</h2>
    <div class="card summary">
      ${ring(metCount, MUSCLES.length)}
      <span class="grow">muscle groups reached their weekly target</span>
      <button class="info-btn" data-act="legend" aria-label="What do the colors mean?">ⓘ</button>
    </div>
    <div class="card">${rows.map((r) => r.html).join('')}</div>`;

  root.onclick = (e) => {
    const card = e.target.closest('#mapcard');
    if (card) {
      const region = regionAt(e);
      const period = e.target.closest('[data-period]')?.dataset.period;
      if (e.target.closest('[data-list] summary')) { ui.listOpen = !ui.listOpen; return; }
      const missing = e.target.closest('[data-missing]');
      if (period) localStorage.setItem(PERIOD, period);
      else if (missing) ui.missing = !!missing.dataset.missing;
      else if (e.target.closest('.bodymap')) ui.region = region && region !== ui.region ? region : null;
      else return;
      card.outerHTML = mapCard(now, ws);
      return;
    }
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (onStartClick(e) || onCycleClick(e, () => renderToday(root))) return;
    if (a === 'resume') location.hash = workoutHash();
    if (a === 'help') openHelp('start');
    if (a === 'legend') openHelp('today');
    if (a === 'tags') location.hash = '#settings/tags';
    if (a === 'tags-later') { localStorage.setItem(LATER, '1'); toast('You can still do it in Settings → Exercises', 4000); renderToday(root); }
  };
}
