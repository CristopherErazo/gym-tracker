// Rest timer. Remaining time is always computed from timestamps (background tabs are throttled).
// The timer is UI state, not log data, so it lives in localStorage.
import { formatClock } from './logic/time.js';

const KEY = 'gt.rest';
let getSettings = () => ({});
let audio = null;
let tickId = null;
let doneShownAt = 0;
let listener = null;

// The workout focus screen shows the timer big. It subscribes here; the bottom bar hides meanwhile.
export function onRestTick(fn) { listener = fn; tick(); }
export function getRest() {
  const r = load();
  return r ? { ...r, left: (r.endsAt - Date.now()) / 1000 } : null;
}

const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const store = (v) => (v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY));

export function initTimer(settingsFn) {
  getSettings = settingsFn;
  const bar = document.getElementById('restbar');
  bar.addEventListener('click', (e) => {
    const a = e.target.closest('[data-rest]')?.dataset.rest;
    if (a === 'add') addRest(15);
    if (a === 'sub') addRest(-15);
    if (a === 'skip') stopRest();
  });
  document.addEventListener('visibilitychange', tick);
  if (load()) startTicking();
}

// Must be called from a user gesture once, so the beep is allowed later.
export function unlockAudio() {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { /* no audio */ }
}

function beep() {
  if (!audio || !getSettings().restBeep) return;
  try {
    // Loud: square waves near full volume, two rounds of three tones (about 2 s).
    // A compressor keeps it from clipping. The phone's media volume still applies.
    const t = audio.currentTime;
    const comp = audio.createDynamicsCompressor();
    comp.connect(audio.destination);
    const tones = [[0, 1047], [0.3, 1047], [0.6, 1568], [1.2, 1047], [1.5, 1047], [1.8, 1568]];
    for (const [i, f] of tones) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = 'square';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i);
      g.gain.exponentialRampToValueAtTime(0.9, t + i + 0.01);
      g.gain.setValueAtTime(0.9, t + i + 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i + 0.26);
      o.connect(g).connect(comp);
      o.start(t + i);
      o.stop(t + i + 0.28);
    }
  } catch { /* ignore */ }
}

async function notify() {
  const s = getSettings();
  if (!s.restNotify || !document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.ready;
    reg?.showNotification('Rest is over', { body: 'Time for the next set.', tag: 'rest', renotify: true, vibrate: [300, 100, 300], icon: 'icons/icon-192.png' });
  } catch { /* ignore */ }
}

export function startRest(sec) {
  if (!sec || sec <= 0) return;
  store({ endsAt: Date.now() + sec * 1000, total: sec, fired: false });
  startTicking();
}

export function addRest(delta) {
  const r = load();
  if (!r) return;
  const base = Math.max(r.endsAt, Date.now());
  r.endsAt = Math.max(Date.now(), base + delta * 1000);
  r.fired = false;
  store(r);
  tick();
}

export function stopRest() {
  store(null);
  clearInterval(tickId);
  tickId = null;
  render(null);
  listener?.(null);
}

function startTicking() {
  clearInterval(tickId);
  tickId = setInterval(tick, 250);
  tick();
}

function tick() {
  const r = load();
  if (!r) { render(null); listener?.(null); return; }
  const left = (r.endsAt - Date.now()) / 1000;
  if (left <= 0 && !r.fired) {
    r.fired = true;
    store(r);
    doneShownAt = Date.now();
    if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 300]);
    beep();
    notify();
  }
  // Keep "Rest over" visible for a few seconds, then hide.
  if (r.fired && Date.now() - Math.max(doneShownAt, r.endsAt) > 8000) { stopRest(); return; }
  render(r, left);
  listener?.({ ...r, left });
}

function render(r, left) {
  const bar = document.getElementById('restbar');
  if (!r) { bar.hidden = true; document.body.classList.remove('has-rest'); return; }
  bar.hidden = false;
  document.body.classList.add('has-rest');
  const done = left <= 0;
  bar.classList.toggle('done', done);
  const html = done
    ? `<span class="time">GO</span><span class="grow">Rest over</span><button data-rest="skip">Close</button>`
    : `<span class="time">${formatClock(left)}</span><span class="grow small">Rest</span>
       <button data-rest="sub">−15</button><button data-rest="add">+15</button><button data-rest="skip">Skip</button>`;
  if (bar.dataset.html !== html) { bar.innerHTML = html; bar.dataset.html = html; }
}
