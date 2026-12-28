import { state, activeWorkout } from '../store.js';
import { MUSCLES } from '../logic/constants.js';
import { REGION_IDS, regionLabel } from '../logic/muscles.js';
import { setsBetween, regionCoverage, stepForSets } from '../logic/coverage.js';
import { fmtNum } from '../logic/units.js';
import { coverageMap, mapLegend, regionAt } from './bodymap.js';
import { weeklyMuscleSets, lastTrained, muscleStatus, targetFor, workoutSummary } from '../logic/stats.js';
import { weekStart, formatDuration } from '../logic/time.js';
import { esc, muscleLabel, agoText, fmtDate, toast } from './common.js';
import { startWorkout } from '../actions.js';
import { openHelp } from './help.js';
import { needsTagReview } from '../logic/knowledge.js';

const LATER = 'gt.tagsLater'; // UI state: the user hid the muscle-tag card (it stays reachable in Settings)

const PERIOD = 'gt.mapPeriod'; // UI state: '7d' (default) or 'week'
const ui = { region: null, listOpen: false };

const setsText = (n) => `${fmtNum(n)} set${n === 1 ? '' : 's'}`;

// Body map of sets per muscle, with details for the tapped one.
function mapCard(now, ws) {
  const period = localStorage.getItem(PERIOD) === 'week' ? 'week' : '7d';
  const from = period === 'week' ? ws.getTime() : now.getTime() - 7 * 86400000;
  const cov = regionCoverage(setsBetween(state.workouts, from, now.getTime()), state.exMap);
  const missing = REGION_IDS.filter((r) => !cov[r].sets);
  const sel = ui.region;
  const by = sel ? cov[sel].by.slice(0, 4).map((b) => `${state.exMap.get(b.exerciseId)?.name} ${fmtNum(b.sets)}`).join(' · ') : '';
  const max = Math.max(10, ...REGION_IDS.map((r) => cov[r].sets));
  return `<div class="card stack" id="mapcard">
      <div class="seg">${[['7d', 'Last 7 days'], ['week', 'This week']].map(([v, l]) => `<button data-period="${v}" class="${v === period ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${coverageMap(cov, { tappable: true, selected: sel })}
      ${mapLegend()}
      <div class="bm-detail" aria-live="polite">${sel
        ? `<b>${esc(regionLabel(sel))}: ${setsText(cov[sel].sets)}</b><div class="small muted">${esc(by) || 'Not trained in this period.'}</div>`
        : `<b>Tap a muscle to see its sets</b><div class="small muted">${missing.length === REGION_IDS.length ? 'Nothing logged in this period yet.' : missing.length ? `Not trained: ${esc(missing.map(regionLabel).join(', '))}` : 'Every muscle got some work.'}</div>`}</div>
      <details ${ui.listOpen ? 'open' : ''} data-list><summary class="muted">All muscles as a list</summary>
        <div class="bm-list">${REGION_IDS.map((r) => `<span>${esc(regionLabel(r))}</span><span class="bar"><span style="width:${(cov[r].sets / max) * 100}%;background:var(--bm-${stepForSets(cov[r].sets)})"></span></span><b>${fmtNum(cov[r].sets)}</b>`).join('')}</div>
        <p class="hint">Includes helping muscles: a set counts 1 for a main muscle, ½ or ¼ for the others.</p></details>
    </div>`;
}

// Progress ring: how many muscle groups reached their target.
function ring(done, total) {
  const c = 2 * Math.PI * 26;
  return `<svg class="ring" viewBox="0 0 64 64" role="img" aria-label="${done} of ${total}"><circle cx="32" cy="32" r="26"/>${done ? `<circle class="on" cx="32" cy="32" r="26" stroke-dasharray="${(c * done) / total} ${c}"/>` : ''}<text x="32" y="33">${done}/${total}</text></svg>`;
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
  const totals = weeklyMuscleSets(state.workouts, state.exMap, { now, weekStartsOn: s.weekStartsOn });
  const last = lastTrained(state.workouts, state.exMap, { now });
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
  const anyData = state.workouts.some((w) => !w.deleted && (w.sets || []).length);

  const toReview = localStorage.getItem(LATER) ? 0 : needsTagReview(state.exMap).length;

  root.innerHTML = `
    <div class="page-head"><h1>Today</h1><button class="help-btn" data-act="help" aria-label="How it works">?</button></div>
    ${active
      ? `<button class="go big" data-act="resume">▶ Resume workout</button>
         <p class="muted small pad" style="text-align:center">In progress · ${formatDuration(now - new Date(active.start))} · ${sum.workingSets} sets so far</p>`
      : `<button class="primary big" data-act="start">▶ Start workout</button>`}
    ${anyData ? '' : `<div class="card" style="margin-top:.7rem"><p><b>New here?</b> Tap Start workout when you're at the gym. The colored list below fills in as you log sets.</p>
       <button class="block" data-act="help">How it works</button></div>`}
    ${toReview ? `<div class="card stack" style="margin-top:.7rem"><p><b>🏷️ Check the muscles of ${toReview} exercise${toReview === 1 ? '' : 's'} you created</b></p>
       <p class="small muted">The app suggests them; you accept or change each one.</p>
       <div class="grid2"><button class="primary" data-act="tags">Check now</button><button data-act="tags-later">Hide</button></div></div>` : ''}
    ${anyData ? `<h2>Muscle map</h2>${mapCard(now, ws)}` : ''}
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
      if (period) localStorage.setItem(PERIOD, period);
      else if (e.target.closest('.bodymap')) ui.region = region && region !== ui.region ? region : null;
      else return;
      card.outerHTML = mapCard(now, ws);
      return;
    }
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'start') startWorkout();
    if (a === 'resume') location.hash = '#workout';
    if (a === 'help') openHelp('start');
    if (a === 'legend') openHelp('today');
    if (a === 'tags') location.hash = '#settings/tags';
    if (a === 'tags-later') { localStorage.setItem(LATER, '1'); toast('You can still do it in Settings → Exercises', 4000); renderToday(root); }
  };
}
