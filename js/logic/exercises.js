// Combine the read-only library with the user's own exercises and overlays.
// A user record with source "library" only overrides `notes`, `archived`, `unit`, `targetSets`, `perSide`, `baseKg`,
// `stepKg`, `noSuggest` and `muscleWeights` of the library entry.
import { groupsFromWeights, hasWeights } from './muscles.js';

export function combineExercises(library, userRecords) {
  const byId = new Map();
  for (const e of library) byId.set(e.id, { ...e });
  for (const u of userRecords) {
    if (u.source === 'library') {
      const base = byId.get(u.id);
      if (base) {
        const merged = { ...base, notes: u.notes ?? base.notes, archived: !!u.archived };
        if (u.unit) merged.unit = u.unit;
        if (u.targetSets) merged.targetSets = u.targetSets;
        if (typeof u.perSide === 'boolean') merged.perSide = u.perSide;
        if (u.noSuggest) merged.noSuggest = true;
        if (Number.isFinite(u.baseKg)) merged.baseKg = u.baseKg;
        if (u.stepKg > 0) merged.stepKg = u.stepKg;
        if (u.figure) merged.figure = u.figure;
        if (hasWeights(u)) Object.assign(merged, { muscleWeights: u.muscleWeights, ...groupsFromWeights(u.muscleWeights) });
        byId.set(u.id, merged);
      }
    } else if (!u.deleted) {
      byId.set(u.id, { ...u });
    }
  }
  return byId;
}

export function normalize(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Search for the "add exercise" list.
export function searchExercises(exMap, { query = '', muscle = '', equipment = null, includeArchived = false } = {}) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const out = [];
  for (const e of exMap.values()) {
    if (e.archived && !includeArchived) continue;
    if (equipment && !equipment.includes(e.type)) continue;
    if (muscle && !(e.primaryMuscles || []).includes(muscle) && !(e.secondaryMuscles || []).includes(muscle)) continue;
    const hay = normalize(`${e.name} ${e.type} ${(e.primaryMuscles || []).join(' ')} ${e.notes || ''}`);
    if (words.every((w) => hay.includes(w))) out.push(e);
  }
  return out.sort((a, b) => {
    // Primary-muscle matches first when filtering by muscle, then by name.
    if (muscle) {
      const pa = (a.primaryMuscles || []).includes(muscle) ? 0 : 1;
      const pb = (b.primaryMuscles || []).includes(muscle) ? 0 : 1;
      if (pa !== pb) return pa - pb;
    }
    return a.name.localeCompare(b.name);
  });
}
