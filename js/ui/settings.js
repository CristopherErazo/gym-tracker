import { state, saveSettings, applyImport, dataForExport, backups, trainingLog } from '../store.js';
import { MUSCLES, EXERCISE_TYPES, SCHEMA_VERSION } from '../logic/constants.js';
import { previewImport, STORES } from '../logic/merge.js';
import { parseImport } from '../logic/backup.js';
import { targetIdOf } from '../logic/merges.js';
import { targetFor } from '../logic/stats.js';
import { muscleWeightsOf, REGIONS, regionLabel } from '../logic/muscles.js';
import { isCardio } from '../logic/cardio.js';
import { exerciseMap } from './bodymap.js';
import { muscleTags } from './muscle-picker.js';
import { CARDIO } from '../logic/exercises.js';
import { browseExercises, exerciseUse, mainMuscle, SHOW, ORDER } from '../logic/browse.js';
import { esc, $, $$, muscleLabel, typeLabel, num, openSheet, closeSheet, toast, safely, fmtDate, agoText } from './common.js';
import { exportJson, exportCsv } from '../actions.js';
import { pickFile, shareOrDownload } from '../files.js';
import { openExerciseForm } from './exercise-form.js';
import { wakeLockSupported } from '../wakelock.js';
import { APP_VERSION } from '../version.js';
import { openHelp } from './help.js';
import { testBeep } from '../timer.js';
import { needsTagReview } from '../logic/knowledge.js';

export function renderSettings(root) {
  const s = state.settings;
  const m = state.meta;
  const persist = m.persistGranted === true ? 'Granted ✓' : m.persistGranted === false ? 'Not granted (install the app to the home screen)' : 'Unknown';
  const toReview = needsTagReview(state.exMap).length;
  root.innerHTML = `<div class="page-head"><h1>Settings</h1><button class="help-btn" data-act="help" aria-label="How it works">?</button></div>
    <h2>Display</h2>
    <div class="card stack">
      <label style="margin:0">Text size (A+ is the default)</label>
      <div class="seg">${[['normal', 'A'], ['large', 'A+'], ['xl', 'A++']].map(([v, l]) => `<button data-size="${v}" class="${((s.textSize === 'xxl' ? 'xl' : s.textSize) || 'large') === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <button class="block" data-act="help">📖 How it works (guide)</button>
      <p class="small muted">Weight unit (kg or lb) is chosen per exercise: use the kg | lb switch while logging, or ✎ Exercise.</p>
    </div>
    <h2>Backup</h2>
    <div class="card stack">
      <p class="small muted">Your data is stored only on this phone. Export a backup regularly (e.g. to Google Drive) — clearing Chrome's data or losing the phone deletes it.</p>
      <button class="primary block" data-act="export">⬆ Export backup (JSON)</button>
      <button class="block" data-act="import">⬇ Import backup…</button>
      <button class="block" data-act="csv">Export CSV (for spreadsheets)</button>
      <table class="kv small">
        <tr><td>Last backup</td><td>${m.lastExportAt ? esc(fmtDate(m.lastExportAt, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })) : 'Never'}</td></tr>
        <tr><td>Persistent storage</td><td>${persist}</td></tr>
      </table>
    </div>

    <h2>Workout</h2>
    <div class="card stack">
      <div class="row"><label class="grow" style="margin:0;color:var(--text)">Default rest (seconds)</label>
        <input style="width:6rem;text-align:center" data-set="restTimerSec" inputmode="numeric" value="${s.restTimerSec}"></div>
      <div class="row"><label class="grow" style="margin:0;color:var(--text)">Sets per exercise (default; each exercise can have its own)</label>
        <input style="width:6rem;text-align:center" data-set="defaultTargetSets" inputmode="numeric" value="${s.defaultTargetSets ?? 4}"></div>
      <label class="check"><input type="checkbox" data-set="askRir" ${s.askRir !== false ? 'checked' : ''}> After each set, ask how many more reps I could have done</label>
      <label class="check"><input type="checkbox" data-set="askReadiness" ${s.askReadiness !== false ? 'checked' : ''}> Before a workout, ask how I feel (sleep, energy, soreness)</label>
      <label class="check"><input type="checkbox" data-set="suggestLoads" ${s.suggestLoads !== false ? 'checked' : ''}> Suggest weight and reps (off: start from last time's)</label>
      <label class="check"><input type="checkbox" data-set="restBeep" ${s.restBeep ? 'checked' : ''}> Beep when rest ends (vibration is always on)</label>
      <div><div class="row"><label class="grow" for="vol" style="margin:0;color:var(--text)">Beep volume</label><b id="volv">${s.restVolume ?? 60}%</b></div>
        <div class="row"><input type="range" id="vol" class="grow" min="0" max="200" step="10" data-set="restVolume" value="${s.restVolume ?? 60}" aria-label="Beep volume">
        <button data-act="test-beep">🔊 Test</button></div>
        <p class="hint">Also turn up the phone's media volume. Above 100% the beep gets louder but a bit rougher.</p></div>
      ${wakeLockSupported() ? `<label class="check"><input type="checkbox" data-set="keepScreenOn" ${s.keepScreenOn ? 'checked' : ''}> Keep screen on during a workout</label>` : ''}
      ${'Notification' in window ? `<label class="check"><input type="checkbox" data-set="restNotify" ${s.restNotify ? 'checked' : ''}> Notify when rest ends while the app is in the background</label>` : ''}
    </div>

    <h2>Equipment at my gym</h2>
    <div class="card">
      <p class="small muted">Only exercises of these types appear when adding an exercise.</p>
      ${EXERCISE_TYPES.map((t) => `<label class="check"><input type="checkbox" data-eq="${t}" ${s.availableEquipment.includes(t) ? 'checked' : ''}> ${esc(typeLabel(t))}</label>`).join('')}
    </div>

    <h2>Weekly set targets</h2>
    <div class="card stack">
      <div class="row"><label class="grow" style="margin:0;color:var(--text)">Default for every muscle</label>
        <input style="width:5.5rem;text-align:center" data-target-default inputmode="numeric" value="${s.weeklyTargetDefault}"></div>
      <details><summary class="muted">Per muscle group</summary>
        <div class="target-grid" style="margin-top:10px">
          ${MUSCLES.map((mu) => `<span>${esc(muscleLabel(mu))}</span><input data-target="${mu}" inputmode="numeric" placeholder="${s.weeklyTargetDefault}" value="${Number.isFinite(s.weeklyTargets?.[mu]) ? s.weeklyTargets[mu] : ''}">`).join('')}
        </div>
        <p class="small muted">Empty = use the default.</p>
      </details>
    </div>

    <h2>Developer</h2>
    <div class="card stack">
      <label class="check"><input type="checkbox" data-set="devMode" ${s.devMode ? 'checked' : ''}> Developer mode: 💡 button to note ideas and problems</label>
      ${s.devMode ? `<button class="block" data-act="notes">📝 Developer notes (${state.feedback.filter((n) => !n.deleted && n.status !== 'done').length} open)</button>` : ''}
    </div>

    <h2>Cycles</h2>
    <div class="card stack"><button class="block" data-act="plans">🔁 Cycles and sessions</button></div>

    <h2>Exercises</h2>
    <div class="card stack"><button class="block" data-act="exercises">Manage exercises (edit, archive)</button>
      ${toReview ? `<button class="block" data-act="tags">🏷️ Check muscle tags (${toReview})</button>` : ''}</div>

    <h2>About</h2>
    <div class="card"><table class="kv small">
      <tr><td>App version</td><td>${APP_VERSION}</td></tr>
      <tr><td>Data format</td><td>v${SCHEMA_VERSION}</td></tr>
      <tr><td>Workouts / body entries</td><td>${state.workouts.filter((w) => !w.deleted).length} / ${state.body.filter((b) => !b.deleted).length}</td></tr>
      <tr><td>Automatic backups</td><td><button class="ghost small" data-act="backups" style="min-height:32px">View</button></td></tr>
    </table></div>`;

  root.onclick = (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'export') safely(exportJson);
    if (a === 'csv') safely(exportCsv);
    if (a === 'import') safely(importFlow);
    if (a === 'plans') location.hash = '#plans';
    if (a === 'exercises') location.hash = '#settings/exercises';
    if (a === 'tags') location.hash = '#settings/tags';
    if (a === 'notes') location.hash = '#settings/notes';
    if (a === 'backups') safely(showBackups);
    if (a === 'help') openHelp('start');
    if (a === 'test-beep') testBeep(num($('#vol', root)?.value, s.restVolume ?? 60));
    // Only the A / A+ / A++ buttons: <html> also has data-size, so a bare closest('[data-size]') matched every tap
    // and re-saved the setting, which redrew the screen and closed the keyboard.
    const size = e.target.closest('button[data-size]')?.dataset.size;
    if (size && size !== s.textSize) safely(() => saveSettings({ textSize: size }));
  };
  root.oninput = (e) => { if (e.target.id === 'vol') $('#volv', root).textContent = `${e.target.value}%`; };
  root.onchange = (e) => safely(async () => {
    const t = e.target;
    if (t.dataset.set) {
      const key = t.dataset.set;
      if (t.type === 'checkbox') {
        if (key === 'restNotify' && t.checked && Notification.permission !== 'granted') {
          const p = await Notification.requestPermission();
          if (p !== 'granted') { t.checked = false; toast('Notifications were not allowed'); return; }
        }
        await saveSettings({ [key]: t.checked });
      } else {
        const v = Math.round(num(t.value, s[key]));
        const [lo, hi] = key === 'defaultTargetSets' ? [1, 20] : key === 'restVolume' ? [0, 200] : [0, 900];
        await saveSettings({ [key]: Math.max(lo, Math.min(hi, v)) });
      }
    } else if (t.dataset.eq) {
      const eq = $$('[data-eq]', root).filter((x) => x.checked).map((x) => x.dataset.eq);
      await saveSettings({ availableEquipment: eq });
    } else if ('targetDefault' in t.dataset) {
      await saveSettings({ weeklyTargetDefault: Math.max(0, Math.round(num(t.value, s.weeklyTargetDefault))) });
    } else if (t.dataset.target) {
      const targets = { ...(s.weeklyTargets || {}) };
      if (t.value.trim() === '') delete targets[t.dataset.target];
      else targets[t.dataset.target] = Math.max(0, Math.round(num(t.value, targetFor(s, t.dataset.target))));
      await saveSettings({ weeklyTargets: targets });
    }
    toast('Saved', 1000);
  });
}

const STORE_LABELS = { settings: 'Settings', exercises: 'Exercises (yours & notes)', workouts: 'Workouts', body: 'Body entries', feedback: 'Developer notes', plans: 'Cycles' };

async function importFlow() {
  const text = await pickFile();
  if (text === null) return;
  const parsed = parseImport(text);
  if (!parsed.ok) { toast(parsed.error, 5000); return; }
  const preview = previewImport(dataForExport(), parsed.data);
  const total = STORES.reduce((n, st) => n + preview[st].added + preview[st].updated, 0);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Import backup</h3><button class="ghost icon-btn" data-x="close">✕</button></div>
    <p class="small muted">Import merges: nothing on this phone is removed. When a record exists in both, the newer version is kept.</p>
    <table class="kv"><tr><td></td><td class="muted small">new · updated · same</td></tr>
      ${STORES.map((st) => `<tr><td>${STORE_LABELS[st]}</td><td>${preview[st].added} · ${preview[st].updated} · ${preview[st].unchanged}</td></tr>`).join('')}
    </table>
    ${total ? `<button class="primary big" id="go" style="margin-top:14px">Import ${total} change${total > 1 ? 's' : ''}</button>`
            : `<p style="margin-top:14px">Nothing to import: this phone already has everything in the file.</p>`}`);
  sheet.onclick = (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); };
  const btn = $('#go', sheet);
  if (btn) btn.onclick = () => safely(async () => {
    btn.disabled = true;
    const toWrite = Object.fromEntries(STORES.map((st) => [st, preview[st].toWrite]));
    await applyImport(toWrite);
    await closeSheet();
    toast('Import complete');
  });
}

async function showBackups() {
  const list = (await backups()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Automatic backups</h3><button class="ghost icon-btn" data-x="close">✕</button></div>
    <p class="small muted">Saved automatically before the app upgrades your data format.</p>
    ${list.length ? list.map((b) => `<div class="list-item"><div class="grow">${esc(fmtDate(b.createdAt, { day: 'numeric', month: 'short', year: 'numeric' }))}<div class="small muted">${esc(b.reason || '')}</div></div><button data-dl="${esc(b.id)}">Save</button></div>`).join('') : '<p class="muted">None yet.</p>'}`);
  sheet.onclick = (e) => {
    if (e.target.closest('[data-x="close"]')) { closeSheet(); return; }
    const id = e.target.closest('[data-dl]')?.dataset.dl;
    const b = list.find((x) => x.id === id);
    if (b) {
      const text = JSON.stringify({ app: 'gym-tracker', schemaVersion: b.schemaVersion, appVersion: b.appVersion, exportedAt: b.createdAt, ...b.data });
      shareOrDownload([{ name: `gym-tracker-auto-backup-v${b.schemaVersion}.json`, text, type: 'application/json' }]);
    }
  };
}

// #settings/exercises
const NO_FILTER = { query: '', muscle: '', type: '', show: '', archived: false };
const mgr = { ...NO_FILTER, order: 'name' };
export function renderExerciseManager(root) {
  const use = exerciseUse(trainingLog());
  const res = browseExercises(state.exMap, use, mgr);
  const filtered = Object.keys(NO_FILTER).some((k) => mgr[k] !== NO_FILTER[k]);
  const select = (key, label, options) => `<div><label for="mgr-${key}">${label}</label><select id="mgr-${key}" data-mgr="${key}"${mgr[key] && mgr[key] !== 'name' ? ' class="set"' : ''}>${options.map(([v, l]) => `<option value="${v}"${v === mgr[key] ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  const useText = (e) => { const u = use.get(e.id); return u && (mgr.order === 'recent' || mgr.order === 'most') ? ` · ${u.count} workout${u.count === 1 ? '' : 's'}, ${agoText(u.last)}` : ''; };
  const groupOf = (e) => (mgr.order === 'muscle' && !mgr.muscle ? mainMuscle(e) : null);
  const groupName = (g) => (g === CARDIO ? 'Cardio' : g ? regionLabel(g) : 'No muscle set');
  root.innerHTML = `
    <div class="row" style="margin:8px 0 12px"><a class="btn ghost icon-btn" href="#settings" aria-label="Back">←</a><h1 class="grow" style="margin:0">Exercises</h1>
      <button class="primary" data-act="new">＋ New</button></div>
    <input type="search" id="q" placeholder="Search" value="${esc(mgr.query)}" autocomplete="off">
    <div class="mgr-filters">
      ${select('muscle', 'Muscle', [['', 'All'], ...REGIONS.map((r) => [r.id, r.label]), [CARDIO, 'Cardio']])}
      ${select('type', 'Equipment', [['', 'All'], ...EXERCISE_TYPES.map((t) => [t, typeLabel(t)])])}
      ${select('show', 'Show', Object.entries(SHOW))}
      ${select('order', 'Order by', Object.entries(ORDER))}
    </div>
    <label class="check"><input type="checkbox" id="arch" ${mgr.archived ? 'checked' : ''}> Show archived</label>
    <div class="row mgr-count"><span class="small muted grow" aria-live="polite">${res.length} exercise${res.length === 1 ? '' : 's'}${res.length && mgr.muscle && mgr.muscle !== CARDIO ? ', main muscle first' : ''}</span>
      ${filtered ? '<button data-act="clear">✕ Clear filters</button>' : ''}</div>
    <p class="hint">Each set counts <b>1</b> for a main muscle, <b>½</b> or <b>¼</b> for the ones that help. Tap an exercise to change it.</p>
    <div class="card" id="list">
      ${res.map((e, i) => `${groupOf(e) !== null && (!i || groupOf(res[i - 1]) !== groupOf(e)) ? `<h3 class="mgr-group">${esc(groupName(groupOf(e)))}</h3>` : ''}<div class="list-item" data-id="${esc(e.id)}"><div class="grow">
        <div>${esc(e.name)}${e.mergedInto ? ` <span class="tag">merged into ${esc(state.exMap.get(targetIdOf(e.id, state.exMap)).name)}</span>` : e.archived ? ' <span class="tag">archived</span>' : ''}${e.source === 'user' ? ' <span class="tag">yours</span>' : ''}</div>
        <div class="small muted">${esc(typeLabel(e.type))}${isCardio(e) ? ' · cardio' : ''}${useText(e)}${e.notes ? ` · 📌 ${esc(e.notes)}` : ''}</div>
        ${isCardio(e) ? '' : `<div class="ex-muscles">${muscleTags(muscleWeightsOf(e), { one: true })}</div>`}</div>
        ${isCardio(e) ? '' : exerciseMap(muscleWeightsOf(e), { cls: 'mini' })}</div>`).join('') || '<p class="muted">No exercise fits these filters.</p>'}
    </div>`;
  const q = $('#q', root);
  q.oninput = () => { mgr.query = q.value; renderExerciseManager(root); const n = $('#q', root); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
  root.onchange = (e) => {
    const key = e.target.dataset.mgr;
    if (e.target.id === 'arch') mgr.archived = e.target.checked; else if (key) mgr[key] = e.target.value; else return;
    const id = e.target.id;
    renderExerciseManager(root);
    $(`#${id}`, root).focus({ preventScroll: true });
  };
  root.onclick = (e) => {
    if (e.target.closest('[data-act="new"]')) { openExerciseForm(); return; }
    if (e.target.closest('[data-act="clear"]')) { Object.assign(mgr, NO_FILTER); renderExerciseManager(root); return; }
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (id) openExerciseForm({ exercise: state.exMap.get(id) });
  };
}
