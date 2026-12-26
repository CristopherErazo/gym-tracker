// Warm-up and stretching blocks of a workout: a time interval with optional muscles and a note.
// Stored on the workout as `blocks: [{ id, kind, start, end?, muscles?, note? }]` (kind: "warmup" | "stretch").
// They don't count toward weekly muscle sets.
import { toMs } from './time.js';

export const BLOCK_KINDS = {
  warmup: { label: 'Warm-up', icon: '🔥' },
  stretch: { label: 'Stretching', icon: '🧘' },
};

export const blockOf = (w, kind) => (w?.blocks || []).find((b) => b.kind === kind) || null;
export const runningBlock = (w) => (w?.blocks || []).find((b) => b.start && !b.end) || null;

// Minutes, rounded; a running block counts up to `now`.
export function blockMinutes(b, now = Date.now()) {
  if (!b?.start) return 0;
  const end = b.end ? toMs(b.end) : now;
  return Math.max(0, Math.round((end - toMs(b.start)) / 60000));
}

// Ends every running block at `endIso` (e.g. when the workout is finished). Returns true if any changed.
export function endRunningBlocks(w, endIso) {
  let changed = false;
  for (const b of w.blocks || []) if (b.start && !b.end) { b.end = endIso; changed = true; }
  return changed;
}
