// Migrations run in order on a plain data object { settings: [], exercises: [], workouts: [], body: [] }.
// migrations[n] upgrades data from schemaVersion n to n + 1. Never change the meaning of a field.
import { SCHEMA_VERSION } from './constants.js';

export const migrations = {
  // 1: (data) => { ...; return data; },
};

// 'ok' | 'upgrade' | 'too-new' | 'invalid'
export function checkVersion(found, current = SCHEMA_VERSION) {
  if (!Number.isInteger(found) || found < 1) return 'invalid';
  if (found === current) return 'ok';
  return found < current ? 'upgrade' : 'too-new';
}

export function migrate(data, from, to = SCHEMA_VERSION, steps = migrations) {
  let d = structuredClone(data);
  for (let v = from; v < to; v++) {
    const step = steps[v];
    if (!step) throw new Error(`No migration from schema ${v} to ${v + 1}`);
    d = step(d);
  }
  return d;
}
