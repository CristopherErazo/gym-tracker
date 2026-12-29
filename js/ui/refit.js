// "Fit the rest of this cycle into N sessions", this cycle only. Logic: js/logic/refit.js.
import { state, trainingLog } from '../store.js';
import { refit, refitRange, withRefit } from '../logic/refit.js';
import { estimateText } from '../logic/timing.js';
import { regionLabel } from '../logic/muscles.js';
import { setsText } from '../logic/optimizer.js';
import { editPlan } from '../actions.js';
import { esc, $, openSheet, closeSheet, toast } from './common.js';
import { sessionLabel, timing } from './cycle.js';
import { goalHash, hideCycleHint } from './suggest.js';

export const canRefit = (plan) => !!refitRange(plan, trainingLog());

export function openRefit(planId) {
  const plan = state.plans.find((p) => p.id === planId);
  const log = trainingLog();
  const range = refitRange(plan, log);
  if (!range) return;
  const ctx = { exMap: state.exMap, stats: timing() };
  const name = (id) => esc(state.exMap.get(id)?.name || 'Unknown exercise');
  const session = (id) => esc(sessionLabel(plan, id));
  const time = (min) => estimateText(min * 60000);
  let n = range.now;
  let res = null;
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Fewer or more sessions</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack"><p><b>How many sessions can you still do in this cycle?</b></p><div class="chips" id="fit-n"></div>
      <div id="fit-out" aria-live="polite"></div><button class="primary big" data-x="apply"></button></div>`);
  const draw = () => {
    $('#fit-n', sheet).innerHTML = Array.from({ length: range.max }, (_, i) => i + 1).map((k) => `<button class="chip${k === n ? ' on' : ''}" data-n="${k}" aria-pressed="${k === n}">${k}${k === range.now ? ' · now' : ''}</button>`).join('');
    res = refit(plan, n, log, ctx);
    const same = n === range.now;
    const part = (title, html) => (html ? `<h4 class="sug-session">${title}</h4>${html}` : '');
    const sessions = res.sessions.map((s) => `<div class="fit-row"><div class="row"><b class="grow">${session(s.id)}</b><span class="small muted">${time(s.before) === time(s.minutes) ? time(s.minutes) : `${time(s.before) || 'empty'} → ${time(s.minutes)}`}</span></div>
      ${s.moved.length ? `<div class="small">＋ ${s.moved.map((id) => `${name(id)} ${s.items.find((i) => i.exerciseId === id).sets} sets`).join(', ')}</div>` : '<div class="small muted">as it was</div>'}</div>`).join('');
    $('#fit-out', sheet).innerHTML = `
      ${res.dropped.length ? `<p>Not done this cycle: <b>${plan.sessions.filter((s) => res.dropped.includes(s.id)).map((s) => session(s.id)).join(', ')}</b>. ${res.left.length ? (res.goal ? 'What matters most moves to the others.' : 'What fits moves to the others.') : 'All of it fits in the others.'}</p>` : ''}
      ${part('Sessions left', sessions)}
      ${part(`Left out${res.goal && res.left.length > 1 ? ' <span class="small muted">(most useful first)</span>' : ''}`, res.left.length ? `<ul class="style-list">${res.left.map((l) => `<li>${name(l.exerciseId)}, ${l.sets} set${l.sets === 1 ? '' : 's'}</li>`).join('')}</ul>` : '')}
      ${part('What that means', res.regions.length ? `<p class="small">${res.regions.map((r) => `${esc(regionLabel(r.region))} ends at <b>${setsText(r.sets)}</b> of ${setsText(r.min)} sets${r.priority === 'focus' ? ' (main goal)' : ''}`).join('<br>')}</p>`
    : res.dropped.length ? `<p class="small">✓ No muscle gets less than it was going to${res.goal ? ' or than it needs' : ''}.</p>` : '')}
      ${res.early.length ? `<p class="small muted">Already done earlier in this cycle, so not repeated: ${[...new Set(res.early.map((c) => name(c.exerciseId)))].join(', ')}.</p>` : ''}
      <p class="small muted">${res.goal ? `Exercises for your main goal get a place first. Sessions stay within about ${res.limit} min.` : `No goal is set, so the order of your plan decides what stays. <a href="${goalHash(plan.id)}">Choose a goal</a> to put its muscles first. Sessions stay within about ${res.limit} min.`} Only for this cycle; you can change it again at any time.</p>`;
    const b = $('[data-x="apply"]', sheet);
    b.disabled = same;
    b.textContent = same ? 'This is how it is now' : `Use ${res.sessions.length} session${res.sessions.length === 1 ? '' : 's'}`;
  };
  draw();
  sheet.onclick = async (e) => {
    const k = e.target.closest('[data-n]')?.dataset.n;
    if (k) { n = Number(k); draw(); return; }
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x) await closeSheet();
    if (x !== 'apply') return;
    await editPlan(planId, (p) => { Object.assign(p, withRefit(p, res, trainingLog())); });
    hideCycleHint(state.plans.find((p) => p.id === planId)); // what is left out was the user's choice
    toast('✓ Changed for this cycle only');
  };
}
