import * as store from './store.js';
import { state, activeWorkout } from './store.js';
import { initTimer, onRestTick } from './timer.js';
import { setWakeLock } from './wakelock.js';
import { $, $$, esc, closeSheet, sheetOpen, safely, setAfterSheetClose } from './ui/common.js';
import { exportJson, backupDue, backupText } from './actions.js';
import { renderToday } from './ui/today.js';
import { renderWorkout } from './ui/workout.js';
import { renderHistory } from './ui/history.js';
import { renderProgress } from './ui/insights.js';
import { renderBody } from './ui/body.js';
import { renderSettings, renderExerciseManager } from './ui/settings.js';
import { renderPlans } from './ui/plans.js';
import { renderTagReview } from './ui/tag-review.js';
import { openHelp, helpSeen } from './ui/help.js';
import { renderNotes, updateFab, initFab } from './ui/feedback.js';
import { updateBackBar, initBackBar } from './ui/backbar.js';
import { updateWeighPill, initWeighPill } from './ui/weighin.js';

let waitingWorker = null;
let updateRequested = false;

function parseRoute() {
  const [tab = 'today', arg = null, arg2 = null] = location.hash.replace(/^#/, '').split('/').map(decodeURIComponent);
  return { tab: tab || 'today', arg, arg2 };
}

export function route() {
  if (sheetOpen()) closeSheet({ fromPop: true });
  const { tab, arg, arg2 } = parseRoute();
  const view = $('#view');
  view.onclick = view.oninput = view.onchange = null;
  document.body.classList.remove('rest-big');
  onRestTick(null);
  const screens = {
    today: () => renderToday(view),
    workout: () => renderWorkout(view, arg, arg2),
    plans: () => renderPlans(view, arg, arg2),
    history: () => (arg === 'progress' ? renderProgress(view, arg2) : renderHistory(view)),
    body: () => renderBody(view),
    settings: () => (arg === 'exercises' ? renderExerciseManager(view) : arg === 'tags' ? renderTagReview(view) : arg === 'notes' ? renderNotes(view) : renderSettings(view)),
  };
  applyTextSize();
  updateFab();
  updateBackBar(); // before the screen: it decides whether the rest bar is needed
  (screens[tab] || screens.today)();
  const active = activeWorkout();
  setWakeLock(tab === 'workout' && (!arg || arg === 'now') && !!active && state.settings.keepScreenOn);
  updateNav();
  renderBanners();
  updateWeighPill();
}

function applyTextSize() {
  const size = state.settings?.textSize || 'large';
  document.documentElement.dataset.size = size;
  try { localStorage.setItem('gt.textSize', size); } catch { /* ignore */ }
}

// Re-render the current screen after data changes, unless the user is typing in a field.
let rerenderQueued = false;
export function rerender() {
  if (rerenderQueued) return;
  rerenderQueued = true;
  queueMicrotask(() => { rerenderQueued = false; route(); });
}

function updateNav() {
  const { tab } = parseRoute();
  for (const a of $$('#nav a')) a.classList.toggle('on', a.dataset.tab === (tab === 'plans' ? 'today' : tab)); // cycles are opened from Today
  $('#nav a[data-tab="workout"]').classList.toggle('live', !!activeWorkout());
}

const screenOf = (tab) => (['workout', 'plans', 'history', 'body', 'settings'].includes(tab) ? tab : 'today'); // unknown addresses show Today

function renderBanners() {
  const out = [];
  if (state.readOnly) out.push(`<div class="banner danger"><span class="grow">${esc(state.readOnlyReason)}</span></div>`);
  if (waitingWorker) out.push(`<div class="banner info"><span class="grow">New version available.</span><button class="primary" data-banner="update">Tap to reload</button></div>`);
  if (!state.readOnly && backupDue() && screenOf(parseRoute().tab) !== 'today') { // Today has it in its To do card
    out.push(`<div class="banner warn"><span class="grow">${backupText()} Your data lives only on this phone.</span><button data-banner="export">Export</button></div>`);
  }
  // Chrome's "Desktop site" mode makes a phone pretend to be a 980px-wide screen: everything looks tiny
  // and text size can't help. Touch screen + very wide layout = almost certainly that mode.
  const touchOnly = matchMedia('(pointer: coarse)').matches;
  const desktopUA = !/Android|iPhone|iPad|Mobile/.test(navigator.userAgent);
  if (touchOnly && window.innerWidth >= 900 && (screen.width < 900 || desktopUA)) {
    out.push(`<div class="banner warn"><span class="grow"><b>Text looks tiny?</b> Chrome's “Desktop site” is on. Tap Chrome's ⋮ menu and untick <b>Desktop site</b>.</span></div>`);
  }
  const el = $('#banners');
  const html = out.join('');
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    const show = (w) => { waitingWorker = w; renderBanners(); };
    if (reg.waiting && navigator.serviceWorker.controller) show(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) show(nw);
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (updateRequested) location.reload();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  } catch (e) { console.warn('SW registration failed', e); }
}

async function requestPersist() {
  if (!navigator.storage?.persist) { await store.setMeta('persistGranted', null); return; }
  let granted = await navigator.storage.persisted();
  if (!granted) granted = await navigator.storage.persist();
  if (!state.readOnly) await store.setMeta('persistGranted', granted);
}

async function main() {
  initTimer(() => state.settings || {});
  initFab();
  initWeighPill();
  initBackBar();
  $('#banners').addEventListener('click', (e) => {
    const a = e.target.closest('[data-banner]')?.dataset.banner;
    if (a === 'export') safely(exportJson);
    if (a === 'update' && waitingWorker) {
      updateRequested = true;
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
  });
  $('#sheet-backdrop').addEventListener('click', () => closeSheet());
  window.addEventListener('popstate', () => { if (sheetOpen()) closeSheet({ fromPop: true }); });
  window.addEventListener('hashchange', route);
  try {
    await store.init();
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = `<div class="card"><h3>Could not open the database</h3><p>${esc(e.message)}</p><p class="muted">Try closing other tabs of the app and reloading.</p></div>`;
    registerSW();
    return;
  }
  setAfterSheetClose(rerender);
  store.onChange(() => { if (!sheetOpen()) rerender(); else { updateNav(); renderBanners(); updateBackBar(); } updateWeighPill(); });
  route();
  if (!helpSeen() && !state.workouts.length) openHelp('start');
  registerSW();
  requestPersist().catch(() => {});
}

main();
