// Import merges by id; the newer updatedAt wins. Safe to repeat (data rule 2).
import { toMs } from './time.js';

export const STORES = ['settings', 'exercises', 'workouts', 'body', 'feedback', 'plans'];

export function mergeRecords(local = [], incoming = []) {
  const byId = new Map(local.map((r) => [r.id, r]));
  const added = [];
  const updated = [];
  let unchanged = 0;
  for (const r of incoming) {
    if (!r || typeof r.id !== 'string') continue;
    const cur = byId.get(r.id);
    if (!cur) { byId.set(r.id, r); added.push(r); continue; }
    const a = toMs(cur.updatedAt);
    const b = toMs(r.updatedAt);
    if (b > a || (Number.isFinite(b) && !Number.isFinite(a))) { byId.set(r.id, r); updated.push(r); }
    else unchanged++;
  }
  return { merged: [...byId.values()], added, updated, unchanged };
}

// Preview of an import: per store, how many records would be added / updated / left as is.
export function previewImport(localData, importData) {
  const result = {};
  for (const store of STORES) {
    const { added, updated, unchanged } = mergeRecords(localData[store] || [], importData[store] || []);
    result[store] = { added: added.length, updated: updated.length, unchanged, toWrite: [...added, ...updated] };
  }
  return result;
}
