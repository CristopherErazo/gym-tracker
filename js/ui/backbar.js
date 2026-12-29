// "▶ Back to workout": on every other screen while a workout is running. It takes the place of the rest bar there and shows the rest time.
import { state, activeWorkout } from '../store.js';
import { getRest } from '../timer.js';
import { formatClock } from '../logic/time.js';
import { esc, $ } from './common.js';

const LAST = 'gt.lastExercise'; // UI state: the exercise that was open last, { w, ex }
let timer = null;

// Called by the workout screen; exId null = the list of exercises.
export const rememberPlace = (w, exId) => localStorage.setItem(LAST, JSON.stringify({ w: w.id, ex: exId }));

function lastPlace(w) {
  try {
    const p = JSON.parse(localStorage.getItem(LAST));
    return p?.w === w.id && state.exMap.has(p.ex) ? p.ex : null;
  } catch { return null; }
}

// The exact screen the user left.
export function workoutHash() {
  const w = activeWorkout();
  const ex = w && lastPlace(w);
  return ex ? `#workout/now/${encodeURIComponent(ex)}` : '#workout';
}

function draw() {
  const w = activeWorkout();
  const bar = $('#backbar');
  if (!w || bar.hidden) return;
  const ex = lastPlace(w);
  const rest = getRest();
  const over = rest && rest.left <= 0;
  const html = `<span aria-hidden="true">▶</span><span class="grow"><b>Back to workout</b>${ex ? `<span class="what">${esc(state.exMap.get(ex).name)}</span>` : ''}</span>${rest ? `<span class="time">${over ? 'GO' : formatClock(rest.left)}</span>` : ''}`;
  if (bar.dataset.html !== html) { bar.innerHTML = html; bar.dataset.html = html; }
  bar.classList.toggle('go-now', !!over);
}

export function updateBackBar() {
  const [tab, arg] = location.hash.replace(/^#/, '').split('/');
  const inWorkout = tab === 'workout' && (!arg || arg === 'now');
  const on = !!activeWorkout() && !inWorkout;
  $('#backbar').hidden = !on;
  document.body.classList.toggle('has-back', on);
  clearInterval(timer);
  timer = null;
  if (on) { draw(); timer = setInterval(draw, 500); }
}

export const initBackBar = () => $('#backbar').addEventListener('click', () => { location.hash = workoutHash(); });
