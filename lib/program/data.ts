/**
 * The 5-day lean and cut program (FITNESS-SPEC.md section 2), used to seed the
 * owner's program tables on first sign-in. Loads are total pounds including the
 * bar; dumbbell lifts are the number on one dumbbell.
 */
import type { Equipment, ExerciseDef, ProgramDayDef, ProgramExerciseDef } from './types';

const BIG = 120;
const SMALL = 75;

function ex(
  id: string,
  name: string,
  equipment: Equipment,
  opts: Partial<Omit<ExerciseDef, 'id' | 'name' | 'equipment'>> = {},
): ExerciseDef {
  return {
    id,
    name,
    equipment,
    is_tracked: false,
    increment_lb: equipment === 'dumbbell' ? 2.5 : 5,
    form_cue: null,
    default_alt_ids: [],
    start_weight_lb: null,
    start_note: null,
    ...opts,
  };
}

const OLDER = 'From older notes. Correct it after your first session.';

export const EXERCISES: ExerciseDef[] = [
  // Monday: Upper A
  ex('bench-press', 'Barbell bench press', 'barbell', {
    is_tracked: true,
    default_alt_ids: ['db-bench-press', 'chest-press-machine'],
    form_cue: 'Log the total including the bar. Use a spotter or safety arms; alone without them, use the chest press machine.',
    start_weight_lb: 115,
    start_note: 'Start 115 to 125 and build to 135 (your 135 was 45 per side).',
  }),
  ex('incline-press', 'Incline press (machine or barbell)', 'machine', {
    default_alt_ids: ['incline-db-press', 'standing-chest-press'],
  }),
  ex('shoulder-press', 'Seated shoulder press (machine)', 'machine', {
    default_alt_ids: ['seated-db-press', 'feet-elevated-push-up'],
    start_weight_lb: 90,
    start_note: 'Start 90 to 100 and build toward 120.',
  }),
  ex('lateral-raise', 'Lateral raise', 'dumbbell', {
    default_alt_ids: ['cable-lateral-raise', 'machine-lateral-raise'],
    start_weight_lb: 10,
    start_note: `10 to 12.5 each. ${OLDER}`,
  }),
  ex('triceps-pushdown', 'Triceps pushdown', 'cable', {
    default_alt_ids: ['assisted-dip', 'overhead-triceps-extension'],
  }),

  // Tuesday: Lower A
  ex('squat', 'Barbell squat', 'barbell', {
    is_tracked: true,
    default_alt_ids: ['smith-squat', 'goblet-squat'],
    form_cue: 'Total including the bar. Finish every set with about 2 reps left.',
    start_weight_lb: 95,
    start_note: 'Start 95 to 105 and build toward 135 (your 135 was for 6 to 8 reps).',
  }),
  ex('leg-press', 'Leg press', 'machine', {
    default_alt_ids: ['hack-squat', 'walking-lunge'],
    start_weight_lb: 170,
    start_note: 'About 170. You said about 200 max; an older log said 210 to 230. Confirm which is right.',
  }),
  ex('seated-leg-curl', 'Seated leg curl', 'machine', {
    default_alt_ids: ['lying-leg-curl', 'glute-bridge'],
    start_weight_lb: 90,
    start_note: OLDER,
  }),
  ex('seated-calf-raise', 'Seated calf raise', 'machine', {
    default_alt_ids: ['standing-calf-raise', 'leg-press-calf-raise'],
    start_weight_lb: 45,
    start_note: OLDER,
  }),

  // Thursday: Upper B
  ex('lat-pulldown', 'Lat pulldown', 'cable', {
    is_tracked: true,
    default_alt_ids: ['assisted-pull-up', 'db-pullover'],
    form_cue: 'Chest up, pull elbows to your back pockets.',
    start_weight_lb: 105,
    start_note: `105 to 110. ${OLDER}`,
  }),
  ex('seated-cable-row', 'Seated cable row', 'cable', {
    default_alt_ids: ['chest-supported-row', 'one-arm-db-row'],
    start_weight_lb: 100,
    start_note: `100 to 110. ${OLDER}`,
  }),
  ex('reverse-fly', 'Reverse fly', 'dumbbell', {
    default_alt_ids: ['face-pull', 'reverse-pec-deck'],
    start_weight_lb: 7.5,
    start_note: `7.5 to 10 each. ${OLDER}`,
  }),
  ex('ez-bar-curl', 'EZ-bar curl', 'barbell', {
    increment_lb: 2.5,
    default_alt_ids: ['db-curl', 'preacher-curl-machine'],
    start_weight_lb: 40,
    start_note: OLDER,
  }),
  ex('hammer-curl', 'Hammer curl', 'dumbbell', {
    default_alt_ids: ['cable-rope-hammer-curl', 'db-curl'],
    start_weight_lb: 15,
    start_note: OLDER,
  }),

  // Friday: Lower B
  ex('good-morning', 'Good morning', 'barbell', {
    is_tracked: true,
    default_alt_ids: ['db-rdl', 'weighted-back-extension'],
    form_cue: 'If your trainer has not checked your hinge, use the alternate until they do.',
    start_weight_lb: 75,
    start_note: OLDER,
  }),
  ex('romanian-deadlift', 'Romanian deadlift', 'barbell', {
    is_tracked: true,
    default_alt_ids: ['db-rdl', 'weighted-back-extension'],
    form_cue: 'Soft knees, push your hips back, bar slides down your thighs; stop when your back would round. If your trainer has not checked your hinge, use the alternate until they do.',
  }),
  ex('leg-press-feet-high', 'Leg press, feet high on the plate', 'machine', {
    default_alt_ids: ['hack-squat', 'goblet-squat'],
  }),
  ex('glute-bridge', 'Glute bridge', 'barbell', {
    default_alt_ids: ['back-extension', 'cable-pull-through'],
  }),
  ex('hip-thrust', 'Hip thrust', 'barbell', {
    default_alt_ids: ['back-extension', 'cable-pull-through'],
    form_cue: 'Upper back on the bench, chin tucked, drive through your heels and pause with ribs down at the top.',
  }),
  ex('leg-extension', 'Leg extension', 'machine', {
    default_alt_ids: ['walking-lunge', 'goblet-squat'],
  }),

  // Saturday: Shoulders, arms and abs
  ex('standing-chest-press', 'Standing chest press (machine)', 'machine', {
    default_alt_ids: ['pec-deck', 'push-up'],
  }),
  ex('overhead-triceps-extension', 'Overhead triceps extension', 'cable', {
    default_alt_ids: ['triceps-pushdown', 'close-grip-bench-press'],
  }),
  ex('preacher-curl', 'Preacher curl (machine) or EZ-bar curl', 'machine', {
    increment_lb: 2.5,
    default_alt_ids: ['db-curl', 'hammer-curl'],
  }),

  // Alternates
  ex('db-bench-press', 'Dumbbell bench press', 'dumbbell'),
  ex('chest-press-machine', 'Chest press machine', 'machine'),
  ex('incline-db-press', 'Incline dumbbell press', 'dumbbell'),
  ex('seated-db-press', 'Seated dumbbell press', 'dumbbell'),
  ex('feet-elevated-push-up', 'Feet-elevated push-ups', 'bodyweight', { start_weight_lb: 0 }),
  ex('cable-lateral-raise', 'Cable lateral raise', 'cable', { increment_lb: 2.5 }),
  ex('machine-lateral-raise', 'Machine lateral raise', 'machine', { increment_lb: 2.5 }),
  ex('assisted-dip', 'Assisted dips', 'machine'),
  ex('smith-squat', 'Smith machine squat', 'machine'),
  ex('goblet-squat', 'Goblet squat', 'dumbbell'),
  ex('hack-squat', 'Hack squat machine', 'machine'),
  ex('walking-lunge', 'Walking lunges', 'dumbbell'),
  ex('lying-leg-curl', 'Lying leg curl', 'machine'),
  ex('standing-calf-raise', 'Standing calf raise', 'machine'),
  ex('leg-press-calf-raise', 'Calf raise on the leg press', 'machine'),
  ex('assisted-pull-up', 'Assisted pull-up', 'machine'),
  ex('db-pullover', 'Dumbbell pullover', 'dumbbell'),
  ex('chest-supported-row', 'Chest-supported row machine', 'machine'),
  ex('one-arm-db-row', 'One-arm dumbbell row', 'dumbbell', { start_weight_lb: 25, start_note: OLDER, default_alt_ids: ['seated-cable-row', 'chest-supported-row'] }),
  ex('face-pull', 'Face pull', 'cable', { increment_lb: 2.5 }),
  ex('reverse-pec-deck', 'Reverse pec deck', 'machine', { increment_lb: 2.5 }),
  ex('db-curl', 'Dumbbell curl', 'dumbbell'),
  ex('preacher-curl-machine', 'Preacher curl machine', 'machine', { increment_lb: 2.5 }),
  ex('cable-rope-hammer-curl', 'Cable rope hammer curl', 'cable', { increment_lb: 2.5 }),
  ex('db-rdl', 'Dumbbell Romanian deadlift', 'dumbbell'),
  ex('weighted-back-extension', 'Weighted back extension', 'bodyweight'),
  ex('back-extension', 'Back extension', 'bodyweight'),
  ex('cable-pull-through', 'Cable pull-through', 'cable'),
  ex('pec-deck', 'Pec deck or cable fly', 'machine'),
  ex('push-up', 'Push-ups', 'bodyweight', { start_weight_lb: 0 }),
  ex('close-grip-bench-press', 'Close-grip bench press', 'barbell'),

  // Travel versions: a pair of dumbbells, a bench or chair, and bodyweight.
  ex('db-overhead-triceps', 'Dumbbell overhead triceps extension', 'dumbbell'),
  ex('split-squat', 'Bulgarian split squat (rear foot on a bench)', 'dumbbell', { start_weight_lb: 0, start_note: 'Bodyweight first; hold dumbbells once 12 reps is easy.' }),
  ex('sl-glute-bridge', 'Single-leg glute bridge', 'bodyweight', { start_weight_lb: 0 }),
  ex('sl-calf-raise', 'Single-leg calf raise on a step', 'dumbbell', { start_weight_lb: 0 }),
  ex('db-step-up', 'Dumbbell step-up', 'dumbbell'),

  // Home workout: a pull-up bar and bodyweight.
  ex('pull-up', 'Pull-ups', 'bodyweight', { start_weight_lb: 0, form_cue: 'Full hang at the bottom, chin over the bar. Use a band or slow negatives if you cannot reach 5.' }),
  ex('air-squat', 'Air squats', 'bodyweight', { start_weight_lb: 0 }),
  ex('reverse-lunge', 'Reverse lunges (each leg)', 'bodyweight', { start_weight_lb: 0 }),
  ex('hanging-knee-raise', 'Hanging knee raises', 'bodyweight', { start_weight_lb: 0 }),

  // Common extras to add to a workout.
  ex('dip', 'Triceps dips (bars or bench)', 'bodyweight', { start_weight_lb: 0 }),
  ex('cable-crunch', 'Cable crunch', 'cable'),
  ex('kettlebell-swing', 'Kettlebell swing', 'kettlebell'),
  ex('farmer-carry', "Farmer's carry (reps = steps)", 'dumbbell'),

  // Power and core (from the trainer session of Dec 22, 2026). The database has
  // no medicine-ball equipment type; 'kettlebell' gives the right "lb total" label.
  ex('med-ball-rotational-throw', 'Medicine ball rotational wall throw (each side)', 'kettlebell', {
    increment_lb: 2,
    default_alt_ids: ['cable-woodchop'],
    form_cue: 'Staggered stance side-on to the wall. Ball low by the back hip, then turn hips and torso and throw it into the wall. Fast and explosive; catch, reset, repeat. Log the ball weight. Superset 1: go straight to the slam, then rest.',
  }),
  ex('med-ball-slam', 'Kneeling-to-standing medicine ball slam', 'kettlebell', {
    increment_lb: 2,
    default_alt_ids: ['kettlebell-swing'],
    form_cue: 'Kneel tall, ball overhead, slam it in front of you. Stand up, rise onto your toes with the ball overhead and slam again. That pair is one rep.',
    start_weight_lb: 12,
    start_note: '12 lb ball in the trainer session.',
  }),
  ex('db-push-press', 'Dumbbell push press', 'dumbbell', {
    default_alt_ids: ['seated-db-press', 'shoulder-press'],
    form_cue: 'Dumbbells at the shoulders. Small dip at the hips and knees, then drive up hard and use that push to press the weights overhead. Lower under control. Superset 2: push press, pull-ups, negatives, crossover fly, then rest.',
    start_weight_lb: 25,
    start_note: '25 lb each hand in the trainer session.',
  }),
  ex('negative-pull-up', 'Negative pull-ups (slow lowering)', 'bodyweight', {
    start_weight_lb: 0,
    default_alt_ids: ['assisted-pull-up', 'pull-up'],
    form_cue: 'Jump or step up so your chin is over the bar, then lower yourself as slowly as you can, 3 to 5 seconds, to a full hang.',
  }),
  ex('low-cable-crossover', 'Low cable crossover fly (low to high)', 'cable', {
    increment_lb: 2.5,
    default_alt_ids: ['pec-deck', 'incline-db-press'],
    form_cue: 'Both pulleys low. Hold the opposite handle in each hand so your arms cross in front of your hips, then sweep up and out to shoulder height. Weight is per side.',
    start_weight_lb: 12,
    start_note: '12 lb per side in the trainer session.',
  }),
  ex('cable-woodchop', 'Cable woodchop, low to high (each side)', 'cable', {
    increment_lb: 2.5,
    default_alt_ids: ['med-ball-rotational-throw', 'cable-crunch'],
    form_cue: 'Hips back, chest toward the floor, both hands on one handle by the opposite knee. Turn the trunk and lift the handle diagonally to high on the other side, like a golf swing. Arms stay long; the turn comes from the trunk.',
  }),
  ex('rotational-back-extension', 'Rotational back extension (Roman chair)', 'bodyweight', {
    start_weight_lb: 0,
    default_alt_ids: ['back-extension', 'weighted-back-extension'],
    form_cue: 'Hips on the pad, upper body hanging. Lower with hands together, come up and turn to one side, lower, come up and turn to the other side. Each turn is one rep. Hold a light plate only once bodyweight is easy.',
  }),
];

/** Offered under "Add exercise" before you have added anything yourself. */
export const SUGGESTED_EXTRAS = ['dip', 'pull-up', 'face-pull', 'hammer-curl', 'hanging-knee-raise', 'cable-crunch', 'cable-woodchop', 'rotational-back-extension', 'farmer-carry'];

/** Cardio you can add to any workout. Ticked in the checklist. */
export const CARDIO_EXTRAS = [
  { id: 'cardio:run', title: 'Run' },
  { id: 'cardio:treadmill', title: 'Treadmill or incline walk' },
  { id: 'cardio:bike', title: 'Bike' },
  { id: 'cardio:rower', title: 'Rower' },
  { id: 'cardio:stairs', title: 'Stair climber' },
  { id: 'cardio:swim', title: 'Swim' },
  { id: 'cardio:walk', title: 'Walk outside' },
];

/**
 * Travel mode: what each gym exercise becomes in a hotel gym or room.
 * Exercises missing from this map already need only dumbbells.
 */
export const TRAVEL_SWAP: Record<string, string> = {
  'bench-press': 'db-bench-press',
  'incline-press': 'feet-elevated-push-up',
  'shoulder-press': 'seated-db-press',
  'triceps-pushdown': 'db-overhead-triceps',
  squat: 'goblet-squat',
  'leg-press': 'split-squat',
  'seated-leg-curl': 'sl-glute-bridge',
  'seated-calf-raise': 'sl-calf-raise',
  'lat-pulldown': 'db-pullover',
  'seated-cable-row': 'one-arm-db-row',
  'ez-bar-curl': 'db-curl',
  'good-morning': 'db-rdl',
  'romanian-deadlift': 'db-rdl',
  'leg-press-feet-high': 'db-step-up',
  'glute-bridge': 'sl-glute-bridge',
  'hip-thrust': 'sl-glute-bridge',
  'leg-extension': 'walking-lunge',
  'standing-chest-press': 'push-up',
  'overhead-triceps-extension': 'db-overhead-triceps',
  'preacher-curl': 'db-curl',
};

/** Travel mode: abs without cables or machines, by weekday and item id. */
export const TRAVEL_ABS: Record<number, Record<string, string>> = {
  1: { 'abs-1': 'Crunch 3 × 15–20' },
  2: { 'abs-1': 'Lying leg raise 3 × 12' },
  6: { 'abs-1': 'Crunch 3 × 20', 'abs-2': 'Lying leg raise 3 × 12' },
};

type Row = [id: string, exercise: string, sets: number, repMin: number, repMax: number, rest: number, extra?: Partial<ProgramExerciseDef>];

function day(weekday: number, rows: Row[]): ProgramExerciseDef[] {
  return rows.map(([id, exercise_id, sets, rep_min, rep_max, rest_seconds, extra], i) => ({
    id,
    weekday,
    exercise_id,
    position: i + 1,
    sets,
    rep_min,
    rep_max,
    rest_seconds,
    active_from_week: 1,
    active_to_week: null,
    swap_key: null,
    ...extra,
  }));
}

export const PROGRAM_EXERCISES: ProgramExerciseDef[] = [
  ...day(1, [
    ['mon-bench', 'bench-press', 4, 8, 10, BIG],
    ['mon-incline', 'incline-press', 3, 8, 10, BIG],
    ['mon-shoulder', 'shoulder-press', 3, 8, 10, BIG],
    ['mon-lateral', 'lateral-raise', 3, 12, 15, SMALL],
    // Back twice a week: a row here, a dumbbell row on Upper B.
    ['mon-row', 'seated-cable-row', 3, 10, 12, BIG],
  ]),
  ...day(2, [
    ['tue-squat', 'squat', 4, 8, 10, BIG],
    ['tue-leg-press', 'leg-press', 3, 10, 12, BIG],
    ['tue-leg-curl', 'seated-leg-curl', 3, 10, 12, SMALL],
    ['tue-calf', 'seated-calf-raise', 4, 12, 15, SMALL],
  ]),
  ...day(4, [
    ['thu-pulldown', 'lat-pulldown', 4, 8, 12, BIG],
    ['thu-row', 'one-arm-db-row', 3, 10, 10, BIG],
    ['thu-reverse-fly', 'reverse-fly', 3, 12, 15, SMALL],
    ['thu-ez-curl', 'ez-bar-curl', 3, 8, 10, SMALL],
    ['thu-hammer', 'hammer-curl', 2, 12, 12, SMALL],
  ]),
  // Position 1 and 3 on Friday change by week; both rows share the slot.
  ...day(5, [
    ['fri-hinge-gm', 'good-morning', 4, 8, 10, BIG, { active_to_week: 2, swap_key: 'rdl' }],
    ['fri-leg-press', 'leg-press-feet-high', 3, 10, 12, BIG],
    ['fri-bridge', 'glute-bridge', 3, 10, 12, BIG, { active_to_week: 6, swap_key: 'hip-thrust' }],
    ['fri-leg-ext', 'leg-extension', 3, 12, 15, SMALL],
  ]),
  {
    id: 'fri-hinge-rdl', weekday: 5, exercise_id: 'romanian-deadlift', position: 1, sets: 4, rep_min: 8, rep_max: 10,
    rest_seconds: BIG, active_from_week: 3, active_to_week: null, swap_key: 'rdl',
  },
  {
    id: 'fri-hip-thrust', weekday: 5, exercise_id: 'hip-thrust', position: 3, sets: 3, rep_min: 10, rep_max: 12,
    rest_seconds: BIG, active_from_week: 7, active_to_week: null, swap_key: 'hip-thrust',
  },
  ...day(8, [
    ['home-pullup', 'pull-up', 4, 5, 10, BIG],
    ['home-pushup', 'push-up', 3, 10, 20, SMALL],
    ['home-squat', 'air-squat', 3, 20, 25, SMALL],
    ['home-lunge', 'reverse-lunge', 3, 10, 12, SMALL],
    ['home-knee-raise', 'hanging-knee-raise', 3, 10, 15, SMALL],
  ]),
  // Power and core: two supersets, then rotation and lower back.
  ...day(10, [
    ['pow-wall-throw', 'med-ball-rotational-throw', 3, 5, 5, SMALL],
    ['pow-slam', 'med-ball-slam', 3, 5, 8, SMALL],
    ['pow-push-press', 'db-push-press', 3, 6, 8, BIG],
    ['pow-pull-up', 'pull-up', 3, 4, 6, BIG],
    ['pow-negative', 'negative-pull-up', 2, 2, 3, BIG],
    ['pow-crossover', 'low-cable-crossover', 3, 12, 15, SMALL],
    ['pow-woodchop', 'cable-woodchop', 3, 10, 12, SMALL],
    ['pow-back-ext', 'rotational-back-extension', 2, 10, 12, SMALL],
  ]),
  ...day(6, [
    ['sat-chest-press', 'standing-chest-press', 3, 10, 12, BIG],
    ['sat-lateral', 'lateral-raise', 4, 12, 15, SMALL],
    ['sat-overhead-ext', 'overhead-triceps-extension', 3, 10, 12, SMALL],
    ['sat-preacher', 'preacher-curl', 3, 10, 12, SMALL],
  ]),
];

export const PROGRAM_DAYS: ProgramDayDef[] = [
  {
    weekday: 1, name: 'Upper A: chest, shoulders and back', kind: 'lift',
    finisher_json: [{ id: 'walk', kind: 'walk', minutes: 15 }],
    abs_json: [
      { id: 'abs-1', label: 'Cable crunch 3 × 12–15' },
      { id: 'abs-2', label: 'Plank Tabata: 8 rounds, 20 s on / 10 s off' },
    ],
  },
  {
    weekday: 2, name: 'Lower A: quads', kind: 'lift',
    finisher_json: [{ id: 'walk', kind: 'walk', minutes: 15, incline: '4–8%' }],
    abs_json: [
      { id: 'abs-1', label: 'Lying leg raise 3 × 12' },
      { id: 'abs-2', label: 'Side crunch 3 × 12 each side' },
    ],
  },
  {
    weekday: 3, name: 'Run or cardio', kind: 'cardio',
    finisher_json: [
      { id: 'run', kind: 'run', minutes: '20–30', detail: 'Easy, conversational pace. Outside when it is not too cold; otherwise the treadmill.' },
      { id: 'walk', kind: 'walk', minutes: '30–40', easy: true, optional: true },
    ],
    abs_json: [],
  },
  {
    weekday: 4, name: 'Upper B: back and biceps', kind: 'lift',
    finisher_json: [
      { id: 'hiit', kind: 'hiit', minutes: 8, detail: '8 rounds of 30 seconds hard, 30 seconds easy, on any machine: bike, rower, stair climber or treadmill. Hard means breathing heavily and able to say only a few words, about 8 out of 10, not a flat-out sprint. Easy means slow pedalling or walking.' },
      { id: 'walk', kind: 'walk', minutes: 12 },
    ],
    abs_json: [
      { id: 'abs-1', label: 'Crunch 3 × 25' },
      { id: 'abs-2', label: 'Dead bug 3 × 10 each side' },
    ],
  },
  {
    weekday: 5, name: 'Lower B: hamstrings and glutes', kind: 'lift',
    finisher_json: [{ id: 'walk', kind: 'walk', minutes: 15, incline: '4–8%' }],
    abs_json: [],
  },
  {
    weekday: 6, name: 'Shoulders, arms and abs', kind: 'lift',
    finisher_json: [
      // HIIT here starts in week 3; weeks 1–2 are a longer walk instead.
      { id: 'hiit', kind: 'hiit', minutes: 10, from_week: 3, detail: '10 rounds on the treadmill: run fast for 30 seconds, then walk for 30 seconds. Fast means about 8 out of 10 effort, not a flat-out sprint. A bike works too.' },
      { id: 'walk', kind: 'walk', minutes: 10, early_minutes: 20 },
    ],
    abs_json: [
      { id: 'abs-1', label: 'Cable crunch 3 × 15' },
      { id: 'abs-2', label: 'Leg raise 3 × 12' },
    ],
  },
  {
    weekday: 7, name: 'Rest', kind: 'rest',
    finisher_json: [{ id: 'walk', kind: 'walk', minutes: '20–30', easy: true, optional: true }],
    abs_json: [],
  },
  {
    weekday: 8, name: 'Home: bodyweight', kind: 'lift',
    finisher_json: [{ id: 'cindy', kind: 'hiit', minutes: 20, optional: true, title: 'Cindy: 20 min', detail: 'As many rounds as you can: 5 pull-ups, 10 push-ups, 15 air squats.' }],
    abs_json: [
      { id: 'abs-1', label: 'Plank 3 × 45 s' },
      { id: 'abs-2', label: 'Hollow hold 3 × 20–30 s' },
    ],
  },
  {
    weekday: 9, name: 'Core: at home', kind: 'cardio',
    finisher_json: [],
    abs_json: [
      { id: 'core-1', label: 'Plank 3 × 45 s' },
      { id: 'core-2', label: 'Dead bug 3 × 10 each side' },
      { id: 'core-3', label: 'Hanging knee raise or lying leg raise 3 × 12' },
      { id: 'core-4', label: 'Side plank 2 × 30 s each side' },
      { id: 'core-5', label: 'Bicycle crunch 3 × 20' },
    ],
  },
  {
    weekday: 10, name: 'Power and core: med ball, push press, pull-ups', kind: 'lift',
    finisher_json: [{ id: 'walk', kind: 'walk', minutes: 10, incline: '4–8%' }],
    // The woodchop and rotational back extension are the core work here.
    abs_json: [],
  },
];

export const ABS_ALTERNATES: Record<number, string> = {
  1: 'Alts: weighted crunch; forearm plank',
  2: 'Alts: lying leg raise; side plank 3 × 30 s',
  4: 'Alts: decline crunch; hollow body hold',
  6: 'Alts: weighted crunch; reverse crunch',
};

/** Scheduled one-at-a-time exercise changes (section 2). */
export const SCHEDULED_CHANGES = [
  {
    key: 'rdl', week: 3, title: 'Romanian deadlift replaces good morning',
    cue: 'Lower B. Start light. Soft knees, push your hips back, flat back, bar close to your legs. If your lower back rounds or aches, stay on good mornings for now.',
  },
  {
    key: 'hip-thrust', week: 7, title: 'Hip thrust replaces glute bridge',
    cue: 'Lower B. Upper back on the bench, chin tucked, drive through your heels and pause at the top with ribs down.',
  },
] as const;

/** The four lifts whose top set is logged explicitly and charted. */
export const TRACKED_LIFTS = [
  { key: 'bench', label: 'Bench press', exerciseIds: ['bench-press'] },
  { key: 'squat', label: 'Squat', exerciseIds: ['squat'] },
  { key: 'pulldown', label: 'Lat pulldown', exerciseIds: ['lat-pulldown'] },
  { key: 'hinge', label: 'Good morning / RDL', exerciseIds: ['good-morning', 'romanian-deadlift'] },
] as const;
