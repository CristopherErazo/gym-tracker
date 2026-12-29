// App state in memory, written through to IndexedDB after every change.
import * as db from './db.js';
import { SCHEMA_VERSION, SETTINGS_ID, defaultSettings } from './logic/constants.js';
import { checkVersion, migrate } from './logic/migrate.js';
import { combineExercises } from './logic/exercises.js';
import { isoLocal, toMs } from './logic/time.js';
import { uuid } from './logic/ids.js';
import { resolveWorkouts } from './logic/merges.js';
import { APP_VERSION } from './version.js';

const NEVER = '1970-01-01T00:00:00.000+00:00';

export const state = {
  library: [],
  settings: null,
  exercises: [], // user records: own exercises + overlays on library entries
  workouts: [],
  body: [],
  feedback: [], // developer-mode notes about the app (not training data)
  plans: [], // cycles of sessions (js/logic/plans.js)
  meta: {},
  exMap: new Map(),
  readOnly: false,
  readOnlyReason: '',
};

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

export async function init() {
  const res = await fetch('data/exercises.json');
  state.library = (await res.json()).exercises;

  state.meta = await db.getMeta();
  let data = await db.readAllData();
  const hasData = Object.values(data).some((a) => a.length);
  let sv = state.meta.schemaVersion;
  if (sv === undefined) {
    // New install (or data written before the version was recorded, which v1 never does).
    sv = SCHEMA_VERSION;
    await db.setMeta('schemaVersion', sv);
    state.meta.schemaVersion = sv;
  }
  const status = checkVersion(sv);
  if (status === 'too-new' || status === 'invalid') {
    state.readOnly = true;
    state.readOnlyReason = 'Your data was saved by a newer version of the app. Reload the app while online to update it. Changes are disabled until then.';
  } else if (status === 'upgrade' && hasData) {
    // Data rule 3: automatic backup first, then migrate in order.
    await db.put('backups', { id: uuid(), updatedAt: isoLocal(), createdAt: isoLocal(), reason: `before migration ${sv}→${SCHEMA_VERSION}`, schemaVersion: sv, appVersion: APP_VERSION, data });
    data = migrate(data, sv, SCHEMA_VERSION);
    await db.replaceAllData(data, SCHEMA_VERSION);
    state.meta.schemaVersion = SCHEMA_VERSION;
  }

  state.exercises = data.exercises;
  state.workouts = data.workouts;
  state.body = data.body;
  state.feedback = data.feedback || [];
  state.plans = data.plans || [];
  const stored = data.settings.find((s) => s.id === SETTINGS_ID);
  // Defaults fill in fields that older records don't have (missing = unknown, data rule 5).
  // Unsaved defaults get the oldest possible timestamp so imported settings always win over them.
  state.settings = { ...defaultSettings(NEVER), ...(stored || {}) };
  rebuildExMap();
}

export function rebuildExMap() {
  state.exMap = combineExercises(state.library, state.exercises);
}

function assertWritable() {
  if (state.readOnly) throw new Error(state.readOnlyReason);
}

const LIST = { exercises: 'exercises', workouts: 'workouts', body: 'body', feedback: 'feedback', plans: 'plans' };

// Save one record: stamps updatedAt, writes to IndexedDB, updates memory.
export async function save(store, record) {
  assertWritable();
  const prev = record.updatedAt ? toMs(record.updatedAt) : 0;
  let stamp = isoLocal();
  if (toMs(stamp) <= prev) stamp = isoLocal(new Date(prev + 1)); // keep updatedAt increasing
  record.updatedAt = stamp;
  await db.put(store, record);
  if (store === 'settings') state.settings = record;
  else {
    const list = state[LIST[store]];
    const i = list.findIndex((r) => r.id === record.id);
    if (i >= 0) list[i] = record; else list.push(record);
    if (store === 'exercises') rebuildExMap();
  }
  emit();
  return record;
}

// Several records of several stores at once: { exercises: [...], plans: [...] }. All or nothing.
export async function saveMany(byStore) {
  assertWritable();
  const stamped = Object.fromEntries(Object.entries(byStore).map(([store, list]) => [store, list.map((r) => ({
    ...r, updatedAt: isoLocal(new Date(Math.max(Date.now(), (r.updatedAt ? toMs(r.updatedAt) : 0) + 1))),
  }))]));
  await db.putMany(stamped);
  for (const [store, list] of Object.entries(stamped)) {
    for (const r of list) {
      const i = state[LIST[store]].findIndex((x) => x.id === r.id);
      if (i >= 0) state[LIST[store]][i] = r; else state[LIST[store]].push(r);
    }
  }
  if (stamped.exercises) rebuildExMap();
  emit();
}

export async function saveSettings(patch) {
  return save('settings', { ...state.settings, ...patch, id: SETTINGS_ID });
}

export async function setMeta(key, value) {
  await db.setMeta(key, value);
  state.meta[key] = value;
  emit();
}

export function dataForExport() {
  return {
    settings: [state.settings],
    exercises: state.exercises,
    workouts: state.workouts,
    body: state.body,
    feedback: state.feedback,
    plans: state.plans,
  };
}

// Writes merged import results (records already chosen by mergeRecords).
export async function applyImport(toWrite) {
  assertWritable();
  await db.putMany(toWrite);
  const data = await db.readAllData();
  state.exercises = data.exercises;
  state.workouts = data.workouts;
  state.body = data.body;
  state.feedback = data.feedback || [];
  state.plans = data.plans || [];
  const s = data.settings.find((x) => x.id === SETTINGS_ID);
  if (s) state.settings = { ...defaultSettings(NEVER), ...s };
  rebuildExMap();
  emit();
}

export const backups = () => db.getAll('backups');

export const liveWorkouts = () => state.workouts.filter((w) => !w.deleted);
// The workouts as every calculation should see them: merged exercises count as one. Only for reading; edit and save the records in state.workouts.
export const trainingLog = () => resolveWorkouts(state.workouts, state.exMap);
export const activeWorkout = () =>
  liveWorkouts().filter((w) => !w.end).sort((a, b) => toMs(b.start) - toMs(a.start))[0] || null;
export const livePlans = () => state.plans.filter((p) => !p.deleted);
export const activePlan = () => livePlans().find((p) => p.id === state.settings.activePlanId) || null;
export const liveBody = () => state.body.filter((b) => !b.deleted);

export { emit };
