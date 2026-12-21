// Developer mode: a 💡 button on every screen to save a thought about the app in seconds.
// The screen the note was written on is captured automatically, so the note can stay short.
import { state, save, activeWorkout } from '../store.js';
import { FEEDBACK_TAGS, TAG_LABELS, feedbackMarkdown, openNotes, shortId } from '../logic/feedback.js';
import { isoLocal } from '../logic/time.js';
import { uuid } from '../logic/ids.js';
import { esc, $, $$, openSheet, closeSheet, toast, safely, fmtDate, fmtTime } from './common.js';
import { shareOrDownload, stamp } from '../files.js';
import { APP_VERSION } from '../version.js';

const SIZE_LABELS = { normal: 'A', large: 'A+', xl: 'A++', xxl: 'A+++' };
const text = (sel) => document.querySelector(sel)?.textContent.trim().replace(/\s+/g, ' ') || '';

// Where the user is right now, in words Claude can map back to the code.
export function captureContext() {
  const route = location.hash || '#today';
  const tab = route.replace(/^#/, '').split('/')[0] || 'today';
  const ctx = {
    route,
    screen: tab === 'settings' && route.includes('/notes') ? 'Developer notes' : tab.charAt(0).toUpperCase() + tab.slice(1),
    appVersion: APP_VERSION,
    textSize: SIZE_LABELS[state.settings?.textSize] || state.settings?.textSize,
    viewport: `${window.innerWidth}×${window.innerHeight}`,
  };
  const exercise = text('.focus-title');
  if (exercise) ctx.exercise = exercise;
  const phase = text('.phase');
  if (phase) ctx.phase = phase;
  if (!$('#sheet').hidden) ctx.sheet = text('#sheet .sheet-head h3');
  if (activeWorkout()) ctx.workoutInProgress = true;
  return ctx;
}

function ctxSummary(c = {}) {
  return [c.screen, c.exercise, c.phase, c.sheet && `“${c.sheet}” panel`].filter(Boolean).join(' › ');
}

export function updateFab() {
  const fab = $('#fab');
  const on = !!state.settings?.devMode;
  fab.hidden = !on;
  document.body.classList.toggle('dev', on);
}

export function initFab() {
  $('#fab').addEventListener('click', () => openNoteSheet());
}

// New note (no argument) or edit an existing one.
export function openNoteSheet(existing = null) {
  const ctx = existing?.context || captureContext();
  const tags = new Set(existing?.tags || []);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">${existing ? 'Edit note' : '💡 Note for the next version'}</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="stack">
      <textarea id="fb-text" rows="4" placeholder="What's on your mind? e.g. “Done button should be higher”">${esc(existing?.text || '')}</textarea>
      <div class="chips">${FEEDBACK_TAGS.map((t) => `<button class="chip${tags.has(t) ? ' on' : ''}" data-tag="${t}">${TAG_LABELS[t]}</button>`).join('')}</div>
      <p class="small muted">📍 ${esc(ctxSummary(ctx))}${existing ? ` · ${esc(fmtDate(existing.createdAt))} ${fmtTime(existing.createdAt)}` : ' (saved with the note)'}<br>🎤 Tip: tap the microphone on your keyboard to dictate.</p>
      <button class="go big" id="fb-save">✓ Save note</button>
      ${existing ? `<div class="grid2">
        <button class="block" id="fb-done">${existing.status === 'done' ? '↺ Reopen' : '✓ Mark done'}</button>
        <button class="block danger" id="fb-del">Delete</button></div>` : ''}
    </div>`);
  const ta = $('#fb-text', sheet);
  setTimeout(() => ta.focus(), 60);
  sheet.onclick = (e) => {
    if (e.target.closest('[data-x="close"]')) { closeSheet(); return; }
    const chip = e.target.closest('[data-tag]');
    if (chip) {
      const t = chip.dataset.tag;
      if (tags.has(t)) tags.delete(t); else tags.add(t);
      chip.classList.toggle('on', tags.has(t));
    }
  };
  $('#fb-save', sheet).onclick = () => safely(async () => {
    const body = ta.value.trim();
    if (!body) { toast('Write something first'); ta.focus(); return; }
    const rec = existing
      ? { ...existing, text: body, tags: [...tags] }
      : { id: uuid(), createdAt: isoLocal(), text: body, tags: [...tags], status: 'open', context: ctx };
    await save('feedback', rec);
    await closeSheet();
    toast(existing ? 'Note saved' : '💡 Note saved');
  });
  if (existing) {
    $('#fb-done', sheet).onclick = () => safely(async () => {
      const done = existing.status !== 'done';
      await save('feedback', { ...existing, status: done ? 'done' : 'open', ...(done ? { doneAt: isoLocal() } : {}) });
      await closeSheet();
    });
    $('#fb-del', sheet).onclick = () => safely(async () => {
      if (!confirm('Delete this note?')) return;
      await save('feedback', { ...existing, deleted: true });
      await closeSheet();
    });
  }
}

// #settings/notes
const view = { showDone: false };
export function renderNotes(root) {
  const all = state.feedback.filter((n) => !n.deleted).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const open = openNotes(state.feedback);
  const shown = view.showDone ? all : all.filter((n) => n.status !== 'done');
  root.innerHTML = `
    <div class="page-head"><a class="btn ghost icon-btn" href="#settings" aria-label="Back">←</a><h1>Developer notes</h1></div>
    <div class="card stack">
      <p><b>${open.length}</b> open note${open.length === 1 ? '' : 's'}${all.length > open.length ? ` · ${all.length - open.length} done` : ''}</p>
      <button class="primary block" data-act="export" ${open.length ? '' : 'disabled'}>📤 Send open notes to Claude (.md file)</button>
      <button class="block" data-act="copy" ${open.length ? '' : 'disabled'}>📋 Copy open notes as text</button>
      <p class="small muted">Share the file (or paste the text) into a Claude Code session on this repository and ask for the next version. After the release, tap “Mark all done”.</p>
    </div>
    <button class="go big" data-act="new">💡 New note</button>
    <div class="row" style="margin:.8rem .2rem .4rem"><label class="check grow"><input type="checkbox" id="showdone" ${view.showDone ? 'checked' : ''}> Show done</label>
      ${open.length ? '<button class="small" data-act="alldone">✓ Mark all done</button>' : ''}</div>
    ${shown.length ? `<div class="card">${shown.map((n) => `
      <div class="list-item" data-id="${esc(n.id)}" style="align-items:flex-start">
        <div class="grow">
          <div class="small muted">${esc(fmtDate(n.createdAt))} ${fmtTime(n.createdAt)} · ${esc(ctxSummary(n.context))}</div>
          <div style="margin-top:.2rem;white-space:pre-wrap">${esc(n.text)}</div>
          <div style="margin-top:.3rem">${(n.tags || []).map((t) => `<span class="tag">${TAG_LABELS[t] || esc(t)}</span>`).join(' ')}${n.status === 'done' ? ' <span class="tag ok">✓ done</span>' : ''} <span class="tag">#${shortId(n.id)}</span></div>
        </div>
      </div>`).join('')}</div>`
    : `<div class="card empty"><div class="ico">💡</div><p class="muted">No notes yet. Tap the 💡 button on any screen to save a thought.</p></div>`}`;

  $('#showdone', root).onchange = (e) => { view.showDone = e.target.checked; renderNotes(root); };
  root.onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'new') openNoteSheet();
    if (act === 'export') safely(async () => {
      const md = feedbackMarkdown(open, { appVersion: APP_VERSION, exportedAt: isoLocal() });
      const res = await shareOrDownload([{ name: `gym-tracker-notes-${stamp()}.md`, text: md, type: 'text/plain' }], { title: 'Gym Tracker notes' });
      if (res !== 'cancelled') toast('Notes exported');
    });
    if (act === 'copy') safely(async () => {
      await navigator.clipboard.writeText(feedbackMarkdown(open, { appVersion: APP_VERSION, exportedAt: isoLocal() }));
      toast('Copied. Paste it into Claude.');
    });
    if (act === 'alldone') safely(async () => {
      if (!confirm(`Mark all ${open.length} open notes as done? (They stay in the list under “Show done”.)`)) return;
      for (const n of open) await save('feedback', { ...n, status: 'done', doneAt: isoLocal() });
      toast('All marked done');
    });
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (id) openNoteSheet(state.feedback.find((n) => n.id === id));
  };
}
