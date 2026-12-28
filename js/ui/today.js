import { state, activeWorkout } from '../store.js';
import { MUSCLES } from '../logic/constants.js';
import { weeklyMuscleSets, lastTrained, muscleStatus, targetFor, workoutSummary } from '../logic/stats.js';
import { weekStart, formatDuration } from '../logic/time.js';
import { esc, muscleLabel, agoText, fmtDate, toast } from './common.js';
import { startWorkout } from '../actions.js';
import { openHelp } from './help.js';
import { needsTagReview } from '../logic/knowledge.js';

const LATER = 'gt.tagsLater'; // UI state: the user hid the muscle-tag card (it stays reachable in Settings)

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
    <h2>This week · ${fmtDate(ws, { day: 'numeric', month: 'short' })} – ${fmtDate(we, { day: 'numeric', month: 'short' })}</h2>
    <div class="card summary">
      <span class="big-num">${metCount}<span class="muted" style="font-size:1.1rem;font-weight:600">/${MUSCLES.length}</span></span>
      <span class="grow">muscle groups reached their weekly target</span>
      <button class="info-btn" data-act="legend" aria-label="What do the colors mean?">ⓘ</button>
    </div>
    <div class="card">${rows.map((r) => r.html).join('')}</div>`;

  root.onclick = (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'start') startWorkout();
    if (a === 'resume') location.hash = '#workout';
    if (a === 'help') openHelp('start');
    if (a === 'legend') openHelp('today');
    if (a === 'tags') location.hash = '#settings/tags';
    if (a === 'tags-later') { localStorage.setItem(LATER, '1'); toast('You can still do it in Settings → Exercises', 4000); renderToday(root); }
  };
}
