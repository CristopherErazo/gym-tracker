import { toMs } from './time.js';
import { toDisplay } from './units.js';

export function csvCell(v) {
  if (v === null || v === undefined) return '';
  const s = Array.isArray(v) ? v.join('|') : String(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const toCsv = (header, rows) =>
  [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

export const SETS_HEADER = [
  'workout_id', 'workout_start', 'workout_end', 'set_id', 'at', 'exercise_id', 'exercise_name',
  'exercise_type', 'primary_muscles', 'secondary_muscles', 'kg', 'reps', 'sec', 'warmup', 'rpe', 'note',
  'entered_unit', 'weight_in_entered_unit',
  'distance_km', 'speed_kmh', 'incline_pct', 'kcal', 'hr_avg',
  'rir', 'to_failure',
];

// One row per set, oldest first. Deleted workouts are left out.
export function setsCsv(workouts, exMap) {
  const rows = [];
  const ws = workouts.filter((w) => !w.deleted).sort((a, b) => toMs(a.start) - toMs(b.start));
  for (const w of ws) {
    const sets = [...(w.sets || [])].sort((a, b) => toMs(a.at) - toMs(b.at));
    for (const s of sets) {
      const ex = exMap.get(s.exerciseId);
      rows.push([
        w.id, w.start, w.end ?? '', s.id, s.at, s.exerciseId, ex?.name ?? '', ex?.type ?? '',
        ex?.primaryMuscles ?? [], ex?.secondaryMuscles ?? [], s.kg ?? '', s.reps ?? '', s.sec ?? '',
        s.warmup ? 1 : 0, s.rpe ?? '', s.note ?? '',
        s.unit ?? 'kg', toDisplay(s.kg, s.unit ?? 'kg'),
        s.distanceKm ?? '', s.speedKmh ?? '', s.inclinePct ?? '', s.kcal ?? '', s.hrAvg ?? '',
        s.rir ?? '', s.toFailure ? 1 : '',
      ]);
    }
  }
  return toCsv(SETS_HEADER, rows);
}

export const BODY_HEADER = ['id', 'date', 'kg', 'waist_cm', 'note', 'head_wall_cm', 'arms_wall'];

export function bodyCsv(body) {
  const rows = body
    .filter((b) => !b.deleted)
    .sort((a, b) => toMs(a.date) - toMs(b.date))
    .map((b) => [b.id, b.date, b.kg ?? '', b.measurements?.waistCm ?? '', b.note ?? '', b.measurements?.headWallCm ?? '', b.measurements?.armsWall ?? '']);
  return toCsv(BODY_HEADER, rows);
}
