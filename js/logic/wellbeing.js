// How the user feels: readiness before a workout, pain, posture check. All optional; missing means not answered.
//   workout.readiness = { sleep?: 1–3 (bad → good), energy?: 1–3 (low → high), soreness?: 1–3 (none → a lot) }
//   workout.pains     = [{ id, at, spot, side?: 'left'|'right'|'both', level: 1–3 (mild → strong), note?, exerciseId? }]
//   body.measurements.headWallCm = back of the head to the wall, standing with heels, hips and upper back against it (0 = touches)
//   body.measurements.armsWall   = 'yes'|'almost'|'no': can elbows and wrists touch the wall too, arms up like a goalpost
import { REGIONS, regionLabel } from './muscles.js';
import { toMs, daysBetween } from './time.js';

export const READINESS = [
  { key: 'sleep', icon: '😴', label: 'Sleep', options: ['Bad', 'OK', 'Good'] },
  { key: 'energy', icon: '⚡', label: 'Energy', options: ['Low', 'OK', 'High'] },
  { key: 'soreness', icon: '🦵', label: 'Sore', options: ['None', 'Some', 'A lot'] },
];
export const readinessText = (r) => READINESS.filter((q) => r?.[q.key]).map((q) => `${q.icon} ${q.label}: ${q.options[r[q.key] - 1].toLowerCase()}`).join(' · ');

const JOINTS = { neck: 'Neck', shoulder: 'Shoulder joint', elbow: 'Elbow', wrist: 'Wrist / hand', hip: 'Hip', knee: 'Knee', ankle: 'Ankle / foot' };
export const JOINT_IDS = Object.keys(JOINTS);
export const PAIN_LEVELS = ['Mild', 'Medium', 'Strong'];
export const SIDES = { left: 'Left', right: 'Right', both: 'Both' };
const isSpot = (id) => id in JOINTS || REGIONS.some((r) => r.id === id);
export const spotLabel = (spot) => JOINTS[spot] || regionLabel(spot);
export const painText = (p) => `${p.side === 'both' ? `${spotLabel(p.spot)}, both sides` : p.side ? `${SIDES[p.side]} ${spotLabel(p.spot).toLowerCase()}` : spotLabel(p.spot)}`;
export const levelText = (p) => (PAIN_LEVELS[p.level - 1] || '').toLowerCase();

// Pain noted in the last `days` days, by spot and side, most recent first:
// [{ spot, side, count (workouts), last (ms), worst, exerciseIds }]
export function painSummary(workouts, { now = new Date(), days = 90 } = {}) {
  const from = now.getTime() - days * 86400000;
  const rows = new Map();
  for (const w of workouts) {
    if (w.deleted) continue;
    for (const p of w.pains || []) {
      const at = toMs(p.at);
      if (!isSpot(p.spot) || !(at >= from)) continue;
      const key = `${p.spot}|${p.side || ''}`;
      const r = rows.get(key) || { spot: p.spot, side: p.side, workouts: new Set(), last: 0, worst: 0, exerciseIds: [] };
      r.workouts.add(w.id);
      r.last = Math.max(r.last, at);
      r.worst = Math.max(r.worst, p.level || 0);
      if (p.exerciseId && !r.exerciseIds.includes(p.exerciseId)) r.exerciseIds.push(p.exerciseId);
      rows.set(key, r);
    }
  }
  return [...rows.values()].map(({ workouts: ws, ...r }) => ({ ...r, count: ws.size })).sort((a, b) => b.last - a.last);
}

// Pain noted with this exercise in the last workout that had it (not in `excludeWorkoutId`), or [].
export function lastPain(workouts, exerciseId, excludeWorkoutId) {
  const last = workouts.filter((w) => !w.deleted && w.id !== excludeWorkoutId && ((w.sets || []).some((s) => s.exerciseId === exerciseId) || (w.pains || []).some((p) => p.exerciseId === exerciseId)))
    .sort((a, b) => toMs(b.start) - toMs(a.start))[0];
  return (last?.pains || []).filter((p) => p.exerciseId === exerciseId);
}

export const ARMS = { yes: 'Yes', almost: 'Almost', no: 'No' };
const POSTURE_DAYS = 30;
export const hasPosture = (b) => Number.isFinite(b?.measurements?.headWallCm) || !!b?.measurements?.armsWall;

// { last, previous (entries or null), due }: the check is worth repeating about once a month.
export function postureStatus(body, now = new Date()) {
  const [last = null, previous = null] = body.filter((b) => !b.deleted && hasPosture(b)).sort((a, b) => toMs(b.date) - toMs(a.date));
  return { last, previous, due: !last || daysBetween(new Date(last.date), now) >= POSTURE_DAYS };
}
export const postureText = ({ measurements: m }) => [
  Number.isFinite(m.headWallCm) ? (m.headWallCm > 0 ? `head ${m.headWallCm} cm from the wall` : 'head touches the wall') : '',
  m.armsWall ? `arms on the wall: ${ARMS[m.armsWall].toLowerCase()}` : '',
].filter(Boolean).join(' · ');
