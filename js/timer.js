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

// Volume setting 0–200 → gain. 100 = the loudest clean tone. Above 100 the tone is "driven" through a soft
// clipper: the peak can't get higher, but the sound gets fuller (louder to the ear, a bit rougher).
const gainFor = (vol) => Math.max(0, Math.min(200, Number(vol ?? 60))) / 100;

function boostCurve(gain) {
  const k = (gain - 1) * 3; // 0 at 100%, 3 at 200%
  const n = 1024;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
  return c;
}

// Three short sine tones, high-pitched (~2–2.6 kHz, where the ear is most sensitive) so they cut through music.
// The phone's media volume still applies.
function playTones(gain) {
  if (!audio || gain <= 0) return;
  try {
    const t = audio.currentTime;
    let out = audio.destination;
    if (gain > 1) {
      const shaper = audio.createWaveShaper();
      shaper.curve = boostCurve(gain);
      shaper.connect(audio.destination);
      out = shaper;
    }
    const peak = Math.min(gain, 1);
    for (const [i, f] of [[0, 1976], [0.25, 1976], [0.5, 2637]]) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i);
      g.gain.exponentialRampToValueAtTime(peak, t + i + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i + 0.18);
      o.connect(g).connect(out);
      o.start(t + i);
      o.stop(t + i + 0.2);
    }
  } catch { /* ignore */ }
}

function beep() {
  const s = getSettings();
  if (s.restBeep) playTones(gainFor(s.restVolume));
}

// Settings → "Test sound" (called from a tap, so audio is allowed).
export function testBeep(vol) {
  unlockAudio();
  playTones(gainFor(vol));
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
