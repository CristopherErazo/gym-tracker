import { MUSCLE_LABELS, TYPE_LABELS } from '../logic/constants.js';
import { daysBetween } from '../logic/time.js';
import { hasWeights, regionsAt, regionLabel } from '../logic/muscles.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const muscleLabel = (m) => MUSCLE_LABELS[m] || m;
export const typeLabel = (t) => TYPE_LABELS[t] || t;
export const musclesText = (list) => (list || []).map(muscleLabel).join(', ');

// Main muscles of an exercise: fine regions when tagged (e.g. "Rear delts"), else the old groups.
export const mainMusclesText = (ex) => (hasWeights(ex) ? regionsAt(ex.muscleWeights, 1).map(regionLabel).join(', ') : musclesText(ex?.primaryMuscles));

let toastTimer;
export function toast(msg, ms = 2500) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// Run an async action and show errors (e.g. read-only mode) instead of failing silently.
export async function safely(fn) {
  try { return await fn(); } catch (e) { console.error(e); toast(e.message || String(e), 5000); return undefined; }
}

let sheetClose = null;
let afterClose = () => {};
export const setAfterSheetClose = (fn) => { afterClose = fn; };

export function openSheet(html, { onClose } = {}) {
  const sheet = $('#sheet');
  sheet.innerHTML = html;
  sheet.hidden = false;
  $('#sheet-backdrop').hidden = false;
  sheet.scrollTop = 0;
  sheetClose = onClose || null;
  if (!history.state?.sheet) history.pushState({ sheet: true }, '');
  return sheet;
}

// Closes the sheet. Resolves once the extra history entry is gone, so a hash change right after is safe.
export function closeSheet({ fromPop = false } = {}) {
  const sheet = $('#sheet');
  if (sheet.hidden) return Promise.resolve();
  sheet.hidden = true;
  sheet.innerHTML = '';
  $('#sheet-backdrop').hidden = true;
  const cb = sheetClose;
  sheetClose = null;
  const finish = () => { cb?.(); afterClose(); };
  if (!fromPop && history.state?.sheet) {
    return new Promise((resolve) => {
      window.addEventListener('popstate', () => { finish(); resolve(); }, { once: true });
      history.back();
    });
  }
  finish();
  return Promise.resolve();
}

// Navigate to a hash, closing any open sheet first.
export async function go(hash) {
  await closeSheet();
  if (location.hash === hash) { afterClose(); return; }
  await new Promise((resolve) => {
    window.addEventListener('hashchange', () => setTimeout(resolve, 0), { once: true });
    location.hash = hash;
  });
}
export const sheetOpen = () => !$('#sheet').hidden;

export function fmtDate(iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return new Date(iso).toLocaleDateString('en-GB', opts);
}
export function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
export function agoText(ms, now = new Date()) {
  if (ms === null || ms === undefined) return '—';
  const d = daysBetween(new Date(ms), now);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  return `${d}d ago`;
}

// "datetime-local" input value from an ISO string, and back.
export function toLocalInput(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromLocalInput = (v) => (v ? new Date(v) : null);

export const num = (v, fallback = 0) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
};
