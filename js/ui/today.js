import { state, activeWorkout } from '../store.js';
import { MUSCLES } from '../logic/constants.js';
import { weeklyMuscleSets, lastTrained, muscleStatus, targetFor, workoutSummary } from '../logic/stats.js';
import { weekStart, formatDuration } from '../logic/time.js';
import { esc, muscleLabel, agoText, fmtDate } from './common.js';
import { startWorkout } from '../actions.js';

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
    const st = muscleStatus({ sets, target, lastMs: last[m], now });
    const pct = target > 0 ? Math.min(100, (sets / target) * 100) : 100;
    return `<div class="muscle st-${st}">
      <span>${esc(muscleLabel(m))}</span>
      <span class="bar" title="${st}"><span style="width:${pct}%"></span></span>
      <span class="count">${sets}/${target}</span>
      <span class="ago">${agoText(last[m], now)}</span>
    </div>`;
  }).join('');

  root.innerHTML = `
    <h1>Today</h1>
    ${active
      ? `<button class="primary big" data-act="resume">Resume workout</button>
         <p class="muted small pad">Started ${formatDuration(now - new Date(active.start))} ago · ${sum.workingSets} sets</p>`
      : `<button class="primary big" data-act="start">Start workout</button>`}
    <h2>This week · ${fmtDate(ws, { day: 'numeric', month: 'short' })}–${fmtDate(we, { day: 'numeric', month: 'short' })}</h2>
    <div class="card">
      <div class="muscle small muted" style="padding-top:0"><span>Muscle</span><span>This week</span><span class="count">Sets</span><span class="ago">Last</span></div>
      ${rows}
      <div class="legend">
        <span><span class="dot" style="background:var(--ok)"></span>Target met</span>
        <span><span class="dot" style="background:var(--info)"></span>Trained &lt;48 h ago</span>
        <span><span class="dot" style="background:var(--warn)"></span>Behind target</span>
      </div>
    </div>
    <p class="muted small pad">Main muscles only; warm-ups don't count. Targets are in Settings.</p>`;

  root.onclick = (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'start') startWorkout();
    if (a === 'resume') location.hash = '#workout';
  };
}
