import { state, save, liveBody } from '../store.js';
import { uuid } from '../logic/ids.js';
import { isoLocal, toMs, localDateKey } from '../logic/time.js';
import { esc, $, num, fmtDate, openSheet, closeSheet, safely, toast } from './common.js';

// The chosen day at the current time if it's today, otherwise at 08:00.
function dateFromKey(key) {
  const now = new Date();
  if (key === localDateKey(now)) return isoLocal(now);
  const [y, m, d] = key.split('-').map(Number);
  return isoLocal(new Date(y, m - 1, d, 8, 0));
}

const fmtDelta = (d, unit) => {
  if (d === null || Math.abs(d) < 0.05) return d === null ? '' : `<span class="muted">±0</span>`;
  return `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}${unit}</span>`;
};

export function renderBody(root) {
  const list = liveBody().sort((a, b) => toMs(b.date) - toMs(a.date));
  const last = list[0];
  root.innerHTML = `<div class="page-head"><h1>Body</h1></div>
    <form class="card stack" id="bf">
      <div class="grid2">
        <div><label>Date</label><input type="date" name="date" value="${localDateKey()}" max="${localDateKey()}"></div>
        <div><label>Weight (kg)</label><input name="kg" inputmode="decimal" placeholder="${last?.kg ?? 'e.g. 75.2'}"></div>
      </div>
      <div><label>Waist (cm, optional)</label><input name="waist" inputmode="decimal" placeholder="${last?.measurements?.waistCm ?? ''}"></div>
      <button class="go big">✓ Save</button>
    </form>
    ${list.length ? `<div class="card">${list.map((b, i) => {
      const prev = list.slice(i + 1).find((x) => Number.isFinite(x.kg));
      const dKg = Number.isFinite(b.kg) && prev ? b.kg - prev.kg : null;
      const prevW = list.slice(i + 1).find((x) => Number.isFinite(x.measurements?.waistCm));
      const w = b.measurements?.waistCm;
      const dW = Number.isFinite(w) && prevW ? w - prevW.measurements.waistCm : null;
      return `<div class="list-item" data-id="${esc(b.id)}">
        <div class="grow">${esc(fmtDate(b.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}</div>
        <div style="text-align:right">${Number.isFinite(b.kg) ? `<b>${b.kg} kg</b> ${fmtDelta(dKg, '')}` : ''}
        ${Number.isFinite(w) ? `<div class="small muted">waist ${w} cm ${fmtDelta(dW, '')}</div>` : ''}</div>
      </div>`;
    }).join('')}</div>` : '<p class="muted pad">No entries yet. Weigh yourself at a similar time each day (e.g. morning, before breakfast) for comparable numbers.</p>'}`;

  $('#bf', root).onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const kg = num(f.kg.value, NaN);
    const waist = num(f.waist.value, NaN);
    if (!Number.isFinite(kg) && !Number.isFinite(waist)) { toast('Enter weight or waist'); return; }
    const rec = { id: uuid(), date: dateFromKey(f.date.value || localDateKey()) };
    if (Number.isFinite(kg)) rec.kg = kg;
    if (Number.isFinite(waist)) rec.measurements = { waistCm: waist };
    safely(async () => { await save('body', rec); toast('Saved'); });
  };
  root.onclick = (e) => {
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (id) editEntry(state.body.find((b) => b.id === id));
  };
}

function editEntry(b) {
  if (!b) return;
  const d = new Date(b.date);
  const sheet = openSheet(`
    <div class="sheet-head"><h3 class="grow">Edit entry</h3><button class="ghost icon-btn" data-x="close">✕</button></div>
    <div class="stack">
      <div><label>Date</label><input type="date" id="date" value="${localDateKey(d)}"></div>
      <div class="grid2">
        <div><label>Weight (kg)</label><input id="kg" inputmode="decimal" value="${b.kg ?? ''}"></div>
        <div><label>Waist (cm)</label><input id="waist" inputmode="decimal" value="${b.measurements?.waistCm ?? ''}"></div>
      </div>
      <button class="primary big" id="save">Save</button>
      <button class="block danger" id="del">Delete</button>
    </div>`);
  sheet.onclick = (e) => { if (e.target.closest('[data-x="close"]')) closeSheet(); };
  $('#save', sheet).onclick = () => safely(async () => {
    const key = $('#date', sheet).value;
    if (key && key !== localDateKey(d)) b.date = dateFromKey(key);
    const kg = num($('#kg', sheet).value, NaN);
    const waist = num($('#waist', sheet).value, NaN);
    if (Number.isFinite(kg)) b.kg = kg; else delete b.kg;
    b.measurements = { ...(b.measurements || {}) };
    if (Number.isFinite(waist)) b.measurements.waistCm = waist; else delete b.measurements.waistCm;
    await closeSheet();
    await save('body', b);
  });
  $('#del', sheet).onclick = () => safely(async () => {
    if (!confirm('Delete this entry?')) return;
    b.deleted = true;
    await closeSheet();
    await save('body', b);
  });
}
