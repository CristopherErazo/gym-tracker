// Weight is always stored in kg (data rule 7). Exercises may be *shown* in lb (exercise.unit = "lb").
export const KG_PER_LB = 0.45359237;
export const WEIGHT_UNITS = ['kg', 'lb'];

export const unitOf = (ex) => (ex?.unit === 'lb' ? 'lb' : 'kg');

// Stored kg → number shown to the user, rounded for display.
export function toDisplay(kg, unit = 'kg') {
  const n = Number(kg) || 0;
  const v = unit === 'lb' ? n / KG_PER_LB : n;
  return Math.round(v * 100) / 100;
}

// Number typed by the user → kg to store. 4 decimals keep lb values exact on the way back.
export function fromDisplay(value, unit = 'kg') {
  const n = Number(value) || 0;
  const kg = unit === 'lb' ? n * KG_PER_LB : n;
  return Math.round(kg * 10000) / 10000;
}

export const fmtNum = (v) => `${Math.round(v * 100) / 100}`;
export const fmtWeight = (kg, unit = 'kg') => `${fmtNum(toDisplay(kg, unit))} ${unit}`;

// The usual +/− step in the exercise's display unit.
export function defaultStep(ex) {
  const bodyweight = ex?.type === 'bodyweight';
  if (unitOf(ex) === 'lb') return bodyweight ? 2.5 : 5;
  return bodyweight || ex?.type === 'dumbbell' ? 1 : 2.5;
}

// The step in use: the exercise's own (`stepKg`, stored in kg like every weight), else the usual one.
export const stepFor = (ex) => (ex?.stepKg > 0 ? toDisplay(ex.stepKg, unitOf(ex)) : 0) || defaultStep(ex);

// Assisted exercises (assisted pull-up, dips): stored as negative kg (data rule 7),
// shown to the user as a positive "assistance" number, where less means stronger.
export const isAssisted = (ex) => !!ex?.assisted;

// Stored kg → number shown on screen for this exercise (unit and assistance applied).
export function shownWeight(kg, ex) {
  const v = toDisplay(kg, unitOf(ex));
  const out = isAssisted(ex) ? -v : v;
  return out === 0 ? 0 : out; // no "-0"
}

// Number typed on screen → kg to store for this exercise.
export const storedWeight = (value, ex) => fromDisplay(isAssisted(ex) ? -(Number(value) || 0) : value, unitOf(ex));

export const fmtLoad = (kg, ex) => `${fmtNum(shownWeight(kg, ex))} ${unitOf(ex)}${isAssisted(ex) ? ' assist' : ''}`;

// Weight entered per hand / per side (data rule 7: dumbbells per hand). `perSide` overrides the default,
// e.g. a cable fly with two stacks (true) or a single heavy dumbbell held with both hands (false).
export const isPerHand = (ex) => (typeof ex?.perSide === 'boolean' ? ex.perSide : ex?.type === 'dumbbell');

// "per hand" for dumbbells, "per side" for plates or two stacks; '' when the weight is the whole load.
export const sideLabel = (ex) => (!isPerHand(ex) ? '' : ex?.type === 'dumbbell' ? 'per hand' : 'per side');

// `baseKg` = the empty bar or machine, which is NOT part of the logged weight.
// Total load in kg, or null when no base weight is known (nothing to add up).
export function totalLoadKg(kg, ex) {
  if (!(ex?.baseKg > 0) || isAssisted(ex)) return null;
  return (Number(kg) || 0) * (isPerHand(ex) ? 2 : 1) + ex.baseKg;
}

// "2 × 40 + 20 = 100 kg", or '' when there is no base weight.
export function totalLoadText(kg, ex) {
  const total = totalLoadKg(kg, ex);
  if (total === null) return '';
  const u = unitOf(ex);
  return `${isPerHand(ex) ? '2 × ' : ''}${fmtNum(toDisplay(kg, u))} + ${fmtNum(toDisplay(ex.baseKg, u))} = ${fmtNum(toDisplay(total, u))} ${u}`;
}
