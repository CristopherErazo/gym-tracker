// Cardio (treadmill, bike…): exercise.measure = "cardio". One entry per session, every field optional.
// Stored on the set record: sec (duration), distanceKm, speedKmh, inclinePct, kcal, hrAvg.

export const isCardio = (ex) => ex?.measure === 'cardio';

// `input` is what the form shows; time is entered in minutes but stored in seconds.
export const CARDIO_FIELDS = [
  { key: 'sec', label: 'Time', unit: 'min', toInput: (v) => Math.round((v / 60) * 10) / 10, fromInput: (v) => Math.round(v * 60) },
  { key: 'distanceKm', label: 'Distance', unit: 'km' },
  { key: 'speedKmh', label: 'Speed', unit: 'km/h' },
  { key: 'inclinePct', label: 'Incline', unit: '%' },
  { key: 'kcal', label: 'Calories', unit: 'kcal' },
  { key: 'hrAvg', label: 'Avg heart rate', unit: 'bpm' },
];

const n1 = (v) => `${Math.round(v * 100) / 100}`;

export function cardioText(s) {
  const parts = [];
  if (Number.isFinite(s.sec)) parts.push(`${n1(s.sec / 60)} min`);
  if (Number.isFinite(s.distanceKm)) parts.push(`${n1(s.distanceKm)} km`);
  if (Number.isFinite(s.speedKmh)) parts.push(`${n1(s.speedKmh)} km/h`);
  if (Number.isFinite(s.inclinePct)) parts.push(`${n1(s.inclinePct)}% incline`);
  if (Number.isFinite(s.kcal)) parts.push(`${n1(s.kcal)} kcal`);
  if (Number.isFinite(s.hrAvg)) parts.push(`♥ ${n1(s.hrAvg)} bpm`);
  return parts.join(' · ') || 'no values';
}
