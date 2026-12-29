import { state, trainingLog } from '../store.js';
import { workoutSummary } from '../logic/stats.js';
import { toMs, formatDuration } from '../logic/time.js';
import { planOf, sessionLabel } from './cycle.js';
import { historyTabs, onHistoryTab } from './insights.js';
import { esc, fmtDate, fmtTime, musclesText } from './common.js';

export function renderHistory(root) {
  const ws = trainingLog().filter((w) => !w.deleted).sort((a, b) => toMs(b.start) - toMs(a.start));
  root.innerHTML = `<div class="page-head"><h1>History</h1></div>${historyTabs('')}
    ${ws.length ? '<p class="small muted" style="margin:0 .3rem .6rem">Tap a workout to see or change it.</p>' : ''}
    ${ws.length ? ws.map((w) => {
      const s = workoutSummary(w, state.exMap);
      return `<div class="card tap" data-id="${esc(w.id)}">
        <div class="row"><h3 class="grow">${esc(fmtDate(w.start))}</h3>
          ${w.end ? `<span class="muted small">${fmtTime(w.start)} · ${formatDuration(s.durationMs)}</span>` : '<span class="tag" style="color:var(--ok);border-color:var(--ok)">in progress</span>'}</div>
        <div style="margin-top:.3rem"><span class="tag ok">${s.workingSets} sets</span> <span class="tag">${s.exercises} exercises</span>${w.planId ? ` <span class="tag">🔁 ${esc(sessionLabel(planOf(w), w.sessionId))}</span>` : ''}${w.pains?.length ? ' <span class="tag">🩹 pain</span>' : ''}</div>
        <div class="small muted" style="margin-top:.3rem">${esc(musclesText(s.muscles)) || 'No working sets'}</div>
      </div>`;
    }).join('') : '<div class="card empty"><div class="ico">📅</div><p><b>No workouts yet</b></p><p class="muted">Finished workouts appear here, newest first.</p></div>'}`;
  root.onclick = (e) => {
    if (onHistoryTab(e)) return;
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (!id) return;
    const w = state.workouts.find((x) => x.id === id);
    location.hash = w && !w.end ? '#workout' : `#workout/${id}`;
  };
}
