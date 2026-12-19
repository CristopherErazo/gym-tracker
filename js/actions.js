// Actions used from more than one screen.
import { state, dataForExport, setMeta, save, activeWorkout } from './store.js';
import { buildExport } from './logic/backup.js';
import { setsCsv, bodyCsv } from './logic/csv.js';
import { isoLocal } from './logic/time.js';
import { uuid } from './logic/ids.js';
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

export async function startWorkout() {
  const existing = activeWorkout();
  if (existing) { location.hash = '#workout'; return; }
  await safely(async () => {
    await save('workouts', { id: uuid(), start: isoLocal(), end: null, notes: '', exercises: [], sets: [] });
    location.hash = '#workout';
  });
}

export const backupDue = () => {
  const hasData = state.workouts.some((w) => !w.deleted) || state.body.some((b) => !b.deleted);
  if (!hasData) return false;
  const last = state.meta.lastExportAt ? new Date(state.meta.lastExportAt).getTime() : 0;
  return Date.now() - last > 7 * 86400000;
};
