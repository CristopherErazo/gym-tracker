// Weigh-in reminder: a small pill on every screen during a workout, until today's body weight is saved
// or "Not today" is tapped (that choice lasts for the day, in localStorage; it's UI state, not data).
import { state, save, activeWorkout, liveBody } from '../store.js';
import { uuid } from '../logic/ids.js';
import { isoLocal, toMs, localDateKey } from '../logic/time.js';
import { $, num, openSheet, closeSheet, toast, safely } from './common.js';

const SKIP = 'gt.weighSkip';

export function weighInDue() {
  if (!activeWorkout() || state.readOnly) return false;
  const today = localDateKey();
  if (localStorage.getItem(SKIP) === today) return false;
  return !liveBody().some((b) => Number.isFinite(b.kg) && localDateKey(new Date(b.date)) === today);
}

export function updateWeighPill() {
  const pill = $('#weighpill');
  const due = weighInDue();
  if (pill) pill.hidden = !due;
  document.body.classList.toggle('has-weigh', due);
}

export function initWeighPill() {
  $('#weighpill').addEventListener('click', openWeighSheet);
}

function openWeighSheet() {
  const last = liveBody().filter((b) => Number.isFinite(b.kg)).sort((a, b) => toMs(b.date) - toMs(a.date))[0];
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">⚖️ Today's body weight</h3><button class="ghost icon-btn" data-x="close" aria-label="Close">✕</button></div>
    <div class="row"><input id="weighKg" inputmode="decimal" placeholder="${last ? `last: ${last.kg}` : 'e.g. 75.2'}" aria-label="Body weight in kg" style="flex:1"><span class="muted">kg</span></div>
    <div class="grid2" style="margin-top:10px"><button class="go big" id="ok">✓ Save</button><button class="big" id="skip">Not today</button></div>`);
  setTimeout(() => $('#weighKg', sheet)?.focus(), 50);
  sheet.onclick = (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); };
  $('#skip', sheet).onclick = async () => { localStorage.setItem(SKIP, localDateKey()); await closeSheet(); updateWeighPill(); };
  $('#ok', sheet).onclick = async () => {
    const kg = num($('#weighKg', sheet).value, NaN);
    if (!Number.isFinite(kg) || kg <= 0) { toast('Type your weight in kg'); return; }
    await closeSheet();
    if (await safely(() => save('body', { id: uuid(), date: isoLocal(), kg }))) toast('✓ Body weight saved');
    updateWeighPill();
  };
}
