// Which drawn shape belongs to which muscle region. The drawing is finer than its own labels in places
// (lats, side of the hip) and coarser in others: `clip` splits the shoulder and the trapezius.
import { FRONT, BACK } from '../../vendor/react-native-body-highlighter/body.js';

// Clip polygons in drawing coordinates. Front shoulders: outer part = side delts, inner part = front delts.
// Back trapezius: top = upper traps, the rest counts as mid back (middle and lower traps).
export const CLIPS = {
  'side-l': '180,290 243,290 227,420 180,420', 'front-l': '250,290 300,290 300,420 234,420',
  'side-r': '549,290 486,290 502,420 549,420', 'front-r': '479,290 429,290 429,420 495,420',
  'trap-up': '990,280 1175,280 1175,352 1083,372 990,352', 'trap-low': '990,360 1083,380 1175,360 1175,490 990,490',
};

const all = (region, paths) => paths.map((d) => ({ region, d }));
const pick = (region, paths, idx) => idx.map((i) => ({ region, d: paths[i] }));
const neutral = (view, slugs) => slugs.flatMap((s) => all(null, view[s]));

export const SHAPES = [
  // Front
  ...neutral(FRONT, ['head', 'hair', 'neck', 'hands', 'knees', 'tibialis', 'ankles', 'feet']),
  ...all('chest', FRONT.chest), ...all('obliques', FRONT.obliques), ...all('abs', FRONT.abs),
  ...all('biceps', FRONT.biceps), ...all('triceps', FRONT.triceps), ...all('forearms', FRONT.forearm),
  ...all('upper_traps', FRONT.trapezius), ...all('adductors', FRONT.adductors),
  ...all('quads', FRONT.quadriceps), ...all('calves', FRONT.calves),
  { region: 'side_delts', d: FRONT.deltoids[0], clip: 'side-l' }, { region: 'front_delts', d: FRONT.deltoids[0], clip: 'front-l' },
  { region: 'side_delts', d: FRONT.deltoids[1], clip: 'side-r' }, { region: 'front_delts', d: FRONT.deltoids[1], clip: 'front-r' },
  // Back
  ...neutral(BACK, ['head', 'hair', 'neck', 'hands', 'ankles', 'feet']),
  ...BACK.trapezius.flatMap((d) => [{ region: 'upper_traps', d, clip: 'trap-up' }, { region: 'mid_back', d, clip: 'trap-low' }]),
  ...all('rear_delts', BACK.deltoids),
  ...pick('mid_back', BACK['upper-back'], [0, 2, 3, 4]), ...pick('lats', BACK['upper-back'], [1, 5]),
  ...all('triceps', BACK.triceps), ...all('forearms', BACK.forearm),
  ...pick('obliques', BACK['lower-back'], [0, 3]), ...pick('lower_back', BACK['lower-back'], [1, 2]),
  ...pick('abductors', BACK.gluteal, [0, 2]), ...pick('glutes', BACK.gluteal, [1, 3]),
  ...all('adductors', BACK.adductors), ...all('hamstrings', BACK.hamstring), ...all('calves', BACK.calves),
];

export const VIEW_BOX = '40 85 1370 1270'; // both figures side by side
