// Export / import file format.
import { SCHEMA_VERSION } from './constants.js';
import { checkVersion, migrate } from './migrate.js';
import { STORES } from './merge.js';

export const EXPORT_APP = 'gym-tracker';

export function buildExport(data, { exportedAt, appVersion }) {
  const out = { app: EXPORT_APP, schemaVersion: SCHEMA_VERSION, appVersion, exportedAt };
  for (const s of STORES) out[s] = data[s] || [];
  return out;
}

// Returns { ok: true, data } with data migrated to the current schema, or { ok: false, error }.
export function parseImport(text, { current = SCHEMA_VERSION, steps } = {}) {
  let obj;
  try { obj = JSON.parse(text); } catch { return { ok: false, error: 'The file is not valid JSON.' }; }
  if (!obj || obj.app !== EXPORT_APP) return { ok: false, error: 'This is not a Gym Tracker backup file.' };
  const status = checkVersion(obj.schemaVersion, current);
  if (status === 'invalid') return { ok: false, error: 'The backup has no valid schema version.' };
  if (status === 'too-new') return { ok: false, error: 'This backup comes from a newer version of the app. Update the app first (reload it while online).' };
  const data = {};
  for (const s of STORES) data[s] = Array.isArray(obj[s]) ? obj[s] : [];
  return { ok: true, data: status === 'upgrade' ? migrate(data, obj.schemaVersion, current, steps) : data };
}
