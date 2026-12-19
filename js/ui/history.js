import { state } from '../store.js';
import { workoutSummary } from '../logic/stats.js';
import { toMs, formatDuration } from '../logic/time.js';
import { esc, fmtDate, fmtTime, musclesText } from './common.js';

export function renderHistory(root) {
  const ws = state.workouts.filter((w) => !w.deleted).sort((a, b) => toMs(b.start) - toMs(a.start));
  root.innerHTML = `<h1>History</h1>
    ${ws.length ? ws.map((w) => {
      const s = workoutSummary(w, state.exMap);
      return `<div class="card tap" data-id="${esc(w.id)}">
        <div class="row"><h3 class="grow">${esc(fmtDate(w.start))}</h3>
          ${w.end ? `<span class="muted small">${fmtTime(w.start)} · ${formatDuration(s.durationMs)}</span>` : '<span class="tag" style="color:var(--ok);border-color:var(--ok)">in progress</span>'}</div>
        <div class="small">${s.workingSets} sets · ${s.exercises} exercises</div>
        <div class="small muted">${esc(musclesText(s.muscles)) || 'No working sets'}</div>
      </div>`;
    }).join('') : '<div class="card"><p class="muted">No workouts yet. Start one from Today.</p></div>'}`;
  root.onclick = (e) => {
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (!id) return;
    const w = state.workouts.find((x) => x.id === id);
    location.hash = w && !w.end ? '#workout' : `#workout/${id}`;
  };
}
