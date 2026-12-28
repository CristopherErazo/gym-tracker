// How close a set was to failure. Stored on the set as facts:
//   rir        0 | 1 | 2 | 3: reps in reserve, where 3 means "3 or more"
//   toFailure  true when the set was done for as many reps as possible
// The older `rpe` field (6–10) stays on old sets and is still exported.
export const RIR_OPTIONS = [0, 1, 2, 3];
export const rirLabel = (r) => (r >= 3 ? '3+' : `${r}`);

export function effortText(s) {
  if (s?.toFailure) return 'to failure';
  return Number.isFinite(s?.rir) ? `${rirLabel(s.rir)} left` : '';
}
