// Actions used from more than one screen.
import { state, dataForExport, setMeta, save, saveMany, saveSettings, activeWorkout, livePlans } from './store.js';
import { buildExport } from './logic/backup.js';
import { setsCsv, bodyCsv } from './logic/csv.js';
import { isoLocal } from './logic/time.js';
import { uuid } from './logic/ids.js';
import { cycleStatus, currentCycle, withNewCycle, withSkipped, withAdjusted, entriesFor, sessionOf, plannedItems } from './logic/plans.js';
import { mergeInPlan, unmergeInPlan } from './logic/merges.js';
import { shareOrDownload, stamp } from './files.js';
import { toast, safely } from './ui/common.js';
import { APP_VERSION } from './version.js';

export async function exportJson() {
  const text = JSON.stringify(buildExport(dataForExport(), { exportedAt: isoLocal(), appVersion: APP_VERSION }), null, 1);
  const res = await shareOrDownload([{ name: `gym-tracker-backup-${stamp()}.json`, text, type: 'application/json' }]);
  if (res === 'cancelled') return;
  await setMeta('lastExportAt', isoLocal());
  toast(res === 'shared' ? 'Backup shared' : 'Backup downloaded');
}

export async function exportCsv() {
  const files = [
    { name: `gym-tracker-sets-${stamp()}.csv`, text: setsCsv(state.workouts, state.exMap), type: 'text/csv' },
    { name: `gym-tracker-body-${stamp()}.csv`, text: bodyCsv(state.body), type: 'text/csv' },
  ];
  const res = await shareOrDownload(files, { title: 'Gym Tracker CSV' });
  if (res !== 'cancelled') toast('CSV exported');
}

const newWorkout = () => ({ id: uuid(), start: isoLocal(), end: null, notes: '', exercises: [], sets: [] });

export async function startWorkout() {
  const existing = activeWorkout();
  if (existing) { location.hash = '#workout'; return; }
  await safely(async () => {
    await save('workouts', newWorkout());
    location.hash = '#workout';
  });
}

// Starts a workout from a planned session. When the cycle is complete, this begins the next one.
let starting = false; // a double tap must not start two workouts
// bySession: one-off items for this cycle, from a shorter or longer session.
export async function startSession(planId, sessionId, bySession = {}) {
  if (activeWorkout()) { toast('Finish the current workout first'); location.hash = '#workout'; return; }
  let plan = livePlans().find((p) => p.id === planId);
  const sessionNow = () => cycleStatus(plan, state.workouts).rows.find((r) => r.session.id === sessionId)?.session; // with this cycle's adjustments
  if (!plan || !sessionNow() || starting) return;
  starting = true;
  await safely(async () => {
    const w = newWorkout();
    let next = plan;
    if (!currentCycle(plan) || cycleStatus(plan, state.workouts).complete) next = withNewCycle(next, w.start);
    if (Object.keys(bySession).length) next = withAdjusted(next, bySession);
    if (next !== plan) plan = await save('plans', next);
    Object.assign(w, { planId, sessionId, cycle: currentCycle(plan).n, exercises: entriesFor(sessionNow(), state.exMap), planned: plannedItems(sessionOf(plan, sessionId)) });
    await save('workouts', w);
    location.hash = '#workout';
  });
  starting = false;
}

// Edits run one after the other on the newest copy of the plan, so quick taps never undo each other.
let queue = Promise.resolve();
export function editPlan(id, change) {
  queue = queue.then(() => safely(async () => {
    const plan = structuredClone(state.plans.find((p) => p.id === id));
    change(plan);
    await save('plans', plan);
  }));
  return queue;
}

// Merge exercise `from` into `to`, or undo it: the exercise and every plan that has it change together. The log is not touched.
const saveMerge = (id, patch, change) => {
  const run = queue.then(async () => {
    const rec = state.exercises.find((r) => r.id === id) || { id, source: 'library' };
    const plans = state.plans.map((p) => [p, change(p)]).filter(([a, b]) => JSON.stringify(a) !== JSON.stringify(b)).map(([, b]) => b);
    await saveMany({ exercises: [{ ...rec, ...patch }], plans });
    return true;
  });
  queue = run.catch(() => {});
  return run;
};
export const mergeExercise = (from, to) => saveMerge(from, { archived: true, mergedInto: to }, (p) => mergeInPlan(p, from, to));
export const unmergeExercise = (id) => saveMerge(id, { archived: false, mergedInto: null }, (p) => unmergeInPlan(p, id));

// Makes this the cycle shown on Today. A cycle used before continues where it was.
export async function usePlan(plan) {
  if (!currentCycle(plan)) await save('plans', withNewCycle(plan, isoLocal()));
  await saveSettings({ activePlanId: plan.id });
}
export const startNewCycle = (plan) => save('plans', withNewCycle(plan, isoLocal()));
export const skipSession = (plan, sessionId, on) => save('plans', withSkipped(plan, sessionId, on));

// "No backup yet." (shown when backupDue)
export const backupText = () => (state.meta.lastExportAt ? `Last backup ${Math.floor((Date.now() - new Date(state.meta.lastExportAt)) / 86400000)} days ago.` : 'No backup yet.');
export const backupDue = () => {
  const hasData = state.workouts.some((w) => !w.deleted) || state.body.some((b) => !b.deleted);
  if (!hasData) return false;
  const last = state.meta.lastExportAt ? new Date(state.meta.lastExportAt).getTime() : 0;
  return Date.now() - last > 7 * 86400000;
};
