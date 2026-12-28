// #settings/tags: the user approves suggested muscle weights for the exercises they created.
import { state, save } from '../store.js';
import { needsTagReview, suggestFor } from '../logic/knowledge.js';
import { groupsFromWeights } from '../logic/muscles.js';
import { esc, musclesText, toast, safely } from './common.js';
import { muscleTags } from './muscle-picker.js';
import { exerciseMap } from './bodymap.js';
import { openExerciseForm } from './exercise-form.js';

async function accept(ex) {
  const { from, ...tags } = suggestFor(ex);
  const rec = state.exercises.find((x) => x.id === ex.id);
  // Values the user already set (pattern, mechanic…) win over suggested ones.
  await save('exercises', { ...tags, ...rec, muscleWeights: tags.muscleWeights, ...groupsFromWeights(tags.muscleWeights) });
}

export function renderTagReview(root) {
  const list = needsTagReview(state.exMap);
  root.innerHTML = `
    <div class="row" style="margin:8px 0 12px"><a class="btn ghost icon-btn" href="#settings" aria-label="Back">←</a><h1 class="grow" style="margin:0">Muscle tags</h1></div>
    ${list.length ? `<p class="small muted" style="margin:0 .3rem .7rem">Suggested muscles for the exercises you created. <b>½</b> and <b>¼</b> are muscles that help. Accepting also updates your weekly totals, past weeks included.</p>` : ''}
    ${list.map((ex) => {
      const s = suggestFor(ex);
      return `<div class="card stack" data-id="${esc(ex.id)}">
        <div class="with-map"><div class="stack">
          <h3>${esc(ex.name)}</h3>
          <div class="small muted">Now: ${esc(musclesText(ex.primaryMuscles)) || '—'}${ex.secondaryMuscles?.length ? ` (helps: ${esc(musclesText(ex.secondaryMuscles))})` : ''}</div>
          <div>${muscleTags(s.muscleWeights) || '<span class="muted">No muscles yet</span>'}</div>
        </div>${exerciseMap(s.muscleWeights, { cls: 'mini' })}</div>
        ${s.from === 'groups' ? '<p class="hint">I don\'t recognise this name, so this is just your current tag. Please check it.</p>' : ''}
        <div class="grid2"><button data-act="change">✎ Change</button><button class="go" data-act="accept" ${groupsFromWeights(s.muscleWeights).primaryMuscles.length ? '' : 'disabled'}>✓ Accept</button></div>
      </div>`;
    }).join('') || `<div class="card empty stack"><div class="ico">✅</div><p><b>All your exercises are tagged.</b></p><p class="muted small">You can change any of them in Settings → Manage exercises.</p></div>`}`;

  root.onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    const ex = state.exMap.get(e.target.closest('[data-id]')?.dataset.id);
    if (!act || !ex) return;
    if (act === 'change') openExerciseForm({ exercise: ex, suggestion: suggestFor(ex) });
    if (act === 'accept') safely(async () => { await accept(ex); toast(`✓ ${ex.name}`, 1200); });
  };
}
