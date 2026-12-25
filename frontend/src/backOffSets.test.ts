import { describe, expect, it } from 'vitest';
import { applySupersetSelection } from './workoutSupersets';
import { swapMovementExercise } from './exerciseSwap';
import { withSuggestedSets } from './exerciseHistory';
import type { SessionTemplate } from './trainingSummary';
import type { Exercise, RepRange, SetType, TrackedSet, TrackedWorkout } from './types';
import { KG_TO_LB, weightToKg, type WeightUnit } from './weightUnits';
import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';
import { movementWithAddedSet } from './workoutSetInsert';
import { movementAfterSetUpdate } from './workoutSetUpdate';
import { suggestedSetsForPickedExercise, templateDraftMovements } from './workoutStartMovements';

// Lighter sets keep their own weight, from the first screen of a workout to its last tick. Whole
// sessions run through the functions both apps use, so the start rule and the carry-over are
// checked together. Sets read `40x8`, with `w` for a warm-up, `d` for a drop set and `f` for one
// taken to failure.

const bench: Exercise = {
  id: 'bench',
  name: 'Bench Press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
};
const rowing: Exercise = { ...bench, id: 'row', name: 'Barbell Row', muscle_group: 'Back' };

/** The set type a letter stands for; a set taken to failure is a working set. */
const setTypeOf = (letter: string): SetType =>
  letter === 'w' ? 'warmup' : letter === 'd' ? 'drop' : 'normal';

let keyCount = 0;
const newKey = () => `key-${(keyCount += 1)}`;

/** Logged sets from a line such as `20x10w 40x8 35x10`; `-` is no weight. */
function logged(line: string, unit: WeightUnit = 'kg'): TrackedSet[] {
  return line.split(' ').map((text, index) => {
    const [, weight, reps, kind] = /^(-|[\d.]+)x(\d+)([wdf]?)$/.exec(text)!;
    const setType = setTypeOf(kind);
    return {
      id: `set-${index}`,
      order_index: index,
      reps: Number(reps),
      weight_kg: weight === '-' ? null : weightToKg(Number(weight), unit),
      rpe: null,
      rest_seconds: 120,
      duration_seconds: null,
      distance_km: null,
      incline_percent: null,
      speed_kph: null,
      bodyweight_kg: null,
      percentile: null,
      warmup: setType === 'warmup',
      set_type: setType,
      failed: kind === 'f',
      target_reps: null,
      notes: null,
      completed: true,
    };
  });
}

function session(date: string, exercises: [Exercise, TrackedSet[]][]): TrackedWorkout {
  return {
    id: `workout-${date}`,
    name: 'Push workout',
    workout_date: date,
    category: 'push',
    notes: null,
    duration_minutes: 60,
    start_time: null,
    end_time: null,
    is_sample: false,
    created_at: `${date}T08:00:00Z`,
    updated_at: `${date}T08:00:00Z`,
    movements: exercises.map(([exercise, sets], index) => ({
      id: `${date}-${exercise.id}`,
      order_index: index,
      notes: null,
      exercise,
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
      sets,
    })),
  };
}

type PlannedSet = NonNullable<SessionTemplate['exercises'][number]['plannedSets']>[number];

/** A planned set: `x8` leaves the weight blank, as a split usually does. */
function plan(line: string): PlannedSet[] {
  return line.split(' ').map((text) => {
    const [, weight, reps, kind] = /^([\d.]*)x(\d*)([wd]?)$/.exec(text)!;
    return {
      reps: reps ? Number(reps) : null,
      weight_kg: weight ? Number(weight) : null,
      duration_seconds: null,
      distance_km: null,
      rest_seconds: null,
      set_type: setTypeOf(kind),
    };
  });
}

function start(
  workouts: TrackedWorkout[],
  planned: PlannedSet[] | undefined,
  repRange: RepRange | undefined = { min: 8, max: 12 },
  weightUnit: WeightUnit = 'kg',
): WorkoutDraftMovement {
  return templateDraftMovements(
    [{ exercise: bench, topSet: null, summary: '', plannedSets: planned, repRange }],
    { workouts, date: '2026-12-01', weightUnit, defaultRest: 120, newKey },
  )[0];
}

/** Today's bench after `last` a week ago. */
const startAfter = (last: string, planned = 'x8 x8 x8', range?: RepRange) =>
  start([session('2026-11-24', [[bench, logged(last)]])], plan(planned), range);

/** Ticks a set as the logger does, with any values typed first; a ticked set is corrected. */
function tick(
  movement: WorkoutDraftMovement,
  index: number,
  typed: Partial<WorkoutDraftSet> = {},
): WorkoutDraftMovement {
  const { key, completed } = movement.sets[index];
  const change = (
    current: WorkoutDraftMovement,
    update: Partial<WorkoutDraftSet>,
    suggestNext: boolean,
  ) =>
    movementAfterSetUpdate(current, key, update, {
      finishesExercise: false,
      suggestNext,
      addedByHand: false,
      workoutBodyweight: null,
    });
  const entered = Object.keys(typed).length ? change(movement, typed, completed) : movement;
  return completed ? entered : change(entered, { completed: true }, true);
}

function shown(movement: WorkoutDraftMovement, unit: WeightUnit = 'kg'): string {
  const letters = { warmup: 'w', drop: 'd', normal: '' };
  return movement.sets
    .map((item) => {
      const weight =
        item.weight_kg === null
          ? '-'
          : Math.round(item.weight_kg * (unit === 'lb' ? KG_TO_LB : 1) * 100) / 100;
      return `${weight}x${item.reps}${letters[item.set_type ?? 'normal']}`;
    })
    .join(' ');
}

describe('what a planned day starts with', () => {
  it.each<[string, string, string, string, RepRange?]>([
    ['a top set and back-offs', '40x8 35x10 35x10', 'x8 x8 x8', '40x8 35x10 35x10'],
    ['a last set lightened when tired', '80x10 80x8 77.5x8', 'x8 x8 x8', '80x10 80x8 77.5x8'],
    ['light weights, last set lighter', '15x10 15x8 12.5x9', 'x8 x8 x8', '15x10 15x8 12.5x9'],
    ['a ramp in wide steps', '60x10 70x10 80x8', 'x8 x8 x8', '60x10 70x10 80x8'],
    ['a ramp in small steps', '70x10 75x10 80x8', 'x8 x8 x8', '70x10 75x10 80x8'],
    ['a heavy ramp', '100x5 105x5 110x4', 'x3 x3 x3', '100x5 105x5 110x4', { min: 3, max: 5 }],
    ['a failed set, then a lighter one', '100x8 100x6f 85x8', 'x8 x8 x8', '100x8 100x6 85x8'],
    [
      'a plan with more sets than last time',
      '40x8 35x10 35x10',
      'x8 x8 x8 x8',
      '40x8 35x10 35x10 35x10',
    ],
    ['a drop set', '80x9 80x8 60x8d', 'x8 x8 x8d', '80x9 80x8 60x8d'],
    ['a 5% back-off', '100x8 95x10 95x10', 'x8 x8 x8', '100x8 95x10 95x10'],
    ['a 10% back-off', '70x8 63x10 63x10', 'x8 x8 x8', '70x8 63x10 63x10'],
    ['equal sets', '70x9 70x9 70x8', 'x8 x8 x8', '70x9 70x9 70x8'],
    // The top set earned more weight; the lighter ones stay the person's own choice.
    ['back-offs under an earned top set', '40x12 35x12 35x12', 'x8 x8 x8', '42.5x8 35x12 35x12'],
    ['a ramp to an earned top set', '60x12 70x12 80x12', 'x8 x8 x8', '60x12 70x12 82.5x8'],
    ['equal sets that earned more', '80x12 80x12 80x12', 'x8 x8 x8', '82.5x8 82.5x8 82.5x8'],
    // Weights and reps the plan names are the plan's.
    ['weights in the plan', '40x8 35x10 35x10', '50x5 45x6 x8', '50x5 45x6 35x10'],
    ['a drop set not done last time', '80x9 80x8', 'x8 x8 x8d', '80x9 80x8 80x8d'],
    ['added weight, then bodyweight alone', '10x8 -x10 -x9', 'x8 x8 x8', '10x8 -x10 -x9'],
    ['bodyweight throughout', '-x9 -x8 -x7', 'x8 x8 x8', '-x9 -x8 -x7'],
  ])('%s', (_, last, planned, expected, range) => {
    expect(shown(startAfter(last, planned, range))).toBe(expected);
  });

  it('works in pounds', () => {
    const inPounds = (last: string) =>
      shown(
        start(
          [session('2026-11-24', [[bench, logged(last, 'lb')]])],
          plan('x8 x8 x8'),
          { min: 8, max: 12 },
          'lb',
        ),
        'lb',
      );
    expect(inPounds('185x8 165x10 165x10')).toBe('185x8 165x10 165x10');
    expect(inPounds('150x12 135x12 135x12')).toBe('155x8 135x12 135x12');
    expect(inPounds('185x12 185x12 185x12')).toBe('190x8 190x8 190x8');
  });

  it('takes pounds from an import and pounds typed in the app as the same weight', () => {
    // The import stores 185 lb as 83.915 kg; typed, it is 83.91458 kg.
    const [first, second, third] = logged('185x12 185x12 185x12', 'lb');
    const imported = [first, second].map((item) => ({ ...item, weight_kg: 83.915 }));
    const movement = start(
      [session('2026-11-24', [[bench, [...imported, third]]])],
      plan('x8 x8 x8'),
      { min: 8, max: 12 },
      'lb',
    );
    expect(shown(movement, 'lb')).toBe('190x8 190x8 190x8');
    const raised = tick(movement, 0, { weight_kg: weightToKg(195, 'lb') });
    expect(shown(tick(raised, 1), 'lb')).toBe('195x8 195x8 195x8');
  });

  it.each<[string, [number, number][], string, WeightUnit?]>([
    // An imported 185 lb is 83.915 kg; typed, it is 83.91458 kg. One of them falling short is
    // enough to stay, whichever way it was entered and wherever it stands.
    [
      'a typed set short',
      [
        [83.915, 12],
        [83.915, 12],
        [83.91458, 8],
      ],
      '185x12 185x12 185x8',
    ],
    [
      'a typed first set short',
      [
        [83.91458, 8],
        [83.915, 12],
        [83.915, 12],
      ],
      '185x8 185x12 185x12',
    ],
    [
      'an imported set short',
      [
        [83.91458, 12],
        [83.915, 8],
        [83.91458, 12],
      ],
      '185x12 185x8 185x12',
    ],
    [
      'every set at the top',
      [
        [83.91458, 12],
        [83.915, 12],
        [83.91458, 12],
      ],
      '190x8 190x8 190x8',
    ],
    // 165 lb is a back-off, 184 lb a lighter set of its own: neither holds the top set back.
    [
      'a back-off',
      [
        [83.915, 12],
        [83.91458, 12],
        [74.843, 9],
      ],
      '190x8 190x8 165x9',
    ],
    [
      'a pound less',
      [
        [83.915, 12],
        [83.91458, 12],
        [83.461, 9],
      ],
      '190x8 190x8 184x9',
    ],
    [
      'an import read in kilograms',
      [
        [83.92, 12],
        [83.92, 12],
        [83.915, 8],
      ],
      '83.92x12 83.92x12 83.92x8',
      'kg',
    ],
    [
      'the smallest plates',
      [
        [80.25, 12],
        [80.25, 12],
        [80, 8],
      ],
      '82.75x8 82.75x8 80x8',
      'kg',
    ],
  ])('compares imported and typed weights alike: %s', (_, sets, expected, unit = 'lb') => {
    const [example] = logged('80x8');
    const last = sets.map(([weight_kg, reps], index) => ({
      ...example,
      id: `set-${index}`,
      order_index: index,
      weight_kg,
      reps,
    }));
    const movement = start(
      [session('2026-11-24', [[bench, last]])],
      plan('x8 x8 x8'),
      { min: 8, max: 12 },
      unit,
    );
    expect(shown(movement, unit)).toBe(expected);
    // What was logged is read, never rewritten.
    expect(last.map((item) => item.weight_kg)).toEqual(sets.map(([weight]) => weight));
  });

  it('follows a deload week as it was done: its heaviest set is that day’s own', () => {
    const afterDeload = (deload: string) =>
      shown(
        start(
          [
            session('2026-11-24', [[bench, logged(deload)]]),
            session('2026-11-17', [[bench, logged('100x9 90x10 90x10')]]),
          ],
          plan('x8 x8 x8'),
        ),
      );
    expect(afterDeload('70x8 70x8 70x8')).toBe('70x8 70x8 70x8');
    expect(afterDeload('70x8 60x10 60x10')).toBe('70x8 60x10 60x10');
  });

  it('brings warm-ups back as they were and leaves them out of the day’s heaviest', () => {
    expect(shown(startAfter('20x10w 30x5w 40x8 35x10 35x10'))).toBe(
      '20x10w 30x5w 40x8 35x10 35x10',
    );
    // A heavy single logged as a warm-up doesn't make the working sets back-offs.
    expect(shown(startAfter('90x1w 80x12 80x12', 'x8 x8'))).toBe('90x1w 82.5x8 82.5x8');
  });

  it('stays the same over several sessions ticked as shown', () => {
    let last = '100x8 95x10 95x10';
    for (let week = 0; week < 4; week += 1) {
      let movement = startAfter(last);
      for (const index of movement.sets.keys()) movement = tick(movement, index);
      last = shown(movement);
      expect(last).toBe('100x8 95x10 95x10');
    }
  });
});

describe('what ticking a set passes on', () => {
  it('reaches every equal set with a weight changed on the first', () => {
    let movement = tick(startAfter('40x8 40x8 40x8'), 0, { weight_kg: 42.5 });
    expect(shown(movement)).toBe('42.5x8 42.5x8 40x8');
    movement = tick(movement, 1);
    expect(shown(movement)).toBe('42.5x8 42.5x8 42.5x8');
  });

  it('passes a new weight and reps between equal planned sets', () => {
    let movement = tick(startAfter('80x12 80x12 80x12'), 0, { reps: 9 });
    expect(shown(movement)).toBe('82.5x9 82.5x9 82.5x8');
    movement = tick(movement, 1, { weight_kg: 80 });
    expect(shown(movement)).toBe('82.5x9 80x9 80x9');
  });

  it('leaves back-off sets alone, and moves them together', () => {
    let movement = tick(startAfter('40x8 35x10 35x10'), 0, { weight_kg: 42.5, reps: 6 });
    expect(shown(movement)).toBe('42.5x6 35x10 35x10');
    movement = tick(movement, 1, { weight_kg: 37.5 });
    expect(shown(movement)).toBe('42.5x6 37.5x10 37.5x10');
    // Correcting the top set afterwards still doesn't reach them.
    expect(shown(tick(movement, 0, { weight_kg: 45 }))).toBe('45x6 37.5x10 37.5x10');
  });

  it('keeps a back-off set’s reps even when the top set was suggested as many', () => {
    const movement = tick(startAfter('40x10 35x10 35x10'), 0, { reps: 6 });
    expect(shown(movement)).toBe('40x6 35x10 35x10');
  });

  it('leaves a ramp’s next step alone', () => {
    let movement = startAfter('60x10 70x10 80x8');
    for (const index of [0, 1, 2]) movement = tick(movement, index);
    expect(shown(movement)).toBe('60x10 70x10 80x8');
  });

  it('keeps planned reps of 10, 6 and 6 while a new weight reaches all three', () => {
    // Never done before, so the plan's reps stand and the weight is typed on the first set.
    let movement = tick(start([], plan('x10 x6 x6')), 0, { weight_kg: 50 });
    expect(shown(movement)).toBe('50x10 50x6 -x6');
    movement = tick(movement, 1);
    expect(shown(movement)).toBe('50x10 50x6 50x6');
    const withWeights = start([], plan('50x10 50x6 50x6'));
    expect(shown(tick(withWeights, 0))).toBe('50x10 50x6 50x6');
    expect(shown(tick(tick(withWeights, 0, { weight_kg: 52.5 }), 1))).toBe('52.5x10 52.5x6 52.5x6');
  });

  it('works the same for an exercise added by hand and a day without a plan', () => {
    const history = [session('2026-11-24', [[bench, logged('20x10w 40x8 35x10 35x10')]])];
    const unplanned = start(history, undefined);
    const picked: WorkoutDraftMovement = {
      ...unplanned,
      sets: suggestedSetsForPickedExercise(
        history,
        bench,
        '2026-12-01',
        undefined,
        null,
        120,
        undefined,
        newKey,
      ),
    };
    for (const movement of [picked, unplanned]) {
      let next = tick(movement, 0, { weight_kg: 25 });
      expect(shown(next)).toBe('25x10w 40x8 35x10 35x10');
      next = tick(next, 1, { weight_kg: 42.5 });
      expect(shown(next)).toBe('25x10w 42.5x8 35x10 35x10');
      next = tick(next, 2, { weight_kg: 32.5 });
      expect(shown(next)).toBe('25x10w 42.5x8 32.5x10 32.5x10');
    }
  });

  it('counts a set added by hand as equal to the one it copies', () => {
    // At the end: one more back-off set.
    let movement = movementWithAddedSet(startAfter('40x8 35x10', 'x8 x8'), 120, 'added');
    expect(shown(movement)).toBe('40x8 35x10 35x10');
    movement = tick(tick(movement, 0, { weight_kg: 42.5 }), 1, { weight_kg: 37.5 });
    expect(shown(movement)).toBe('42.5x8 37.5x10 37.5x10');
    // In between: one more top set, which leaves the back-off set alone.
    const between = movementWithAddedSet(startAfter('40x8 35x10', 'x8 x8'), 120, 'between', 1);
    const raised = tick(tick(between, 0, { weight_kg: 42.5 }), 1);
    expect(shown(raised)).toBe('42.5x8 42.5x8 35x10');
    // Copied from a set already changed, it still follows a later correction.
    const late = movementWithAddedSet(tick(raised, 1, { weight_kg: 45 }), 120, 'late', 2);
    expect(shown(tick(late, 1, { weight_kg: 47.5 }))).toBe('42.5x8 47.5x8 47.5x8 35x10');
  });

  it('follows a new machine’s own back-off sets after a machine change', () => {
    const movement = tick(startAfter('40x8 35x10 35x10'), 0, { weight_kg: 42.5 });
    const changed: WorkoutDraftMovement = {
      ...movement,
      sets: withSuggestedSets(movement.sets, logged('60x8 50x10 50x10'), 'strength', newKey),
    };
    expect(shown(changed)).toBe('42.5x8 50x10 50x10');
    expect(shown(tick(changed, 0, { weight_kg: 45 }))).toBe('45x8 50x10 50x10');
    expect(shown(tick(changed, 1, { weight_kg: 52.5 }))).toBe('42.5x8 52.5x10 52.5x10');
  });

  it('fills sets whose loads were emptied, however far apart they were', () => {
    // A change of machine without its history leaves the planned sets without a load.
    const movement = startAfter('85x8 70x8 70x8');
    const emptied = {
      ...movement,
      sets: movement.sets.map((item) => ({ ...item, weight_kg: null })),
    };
    const first = tick(emptied, 0, { weight_kg: 50 });
    expect(shown(first)).toBe('50x8 50x8 -x8');
    expect(shown(tick(first, 1))).toBe('50x8 50x8 50x8');
  });

  it('leaves a set done without added weight as it was', () => {
    const movement = startAfter('20x5 -x8 -x8');
    expect(shown(movement)).toBe('20x5 -x8 -x8');
    expect(shown(tick(movement, 0, { weight_kg: 22.5 }))).toBe('22.5x5 -x8 -x8');
  });

  it('follows the replacement’s weights after a swap, with the plan’s reps', () => {
    const movement = start([], plan('50x10 50x6 50x6'));
    const suggested = withSuggestedSets([], logged('60x8 50x10 50x10'), 'strength', newKey);
    const [swapped] = swapMovementExercise(
      [movement],
      movement.key,
      rowing,
      suggested,
      undefined,
      newKey,
    );
    expect(shown(swapped)).toBe('60x10 50x6 50x6');
    const first = tick(swapped, 0, { weight_kg: 65 });
    expect(shown(first)).toBe('65x10 50x6 50x6');
    expect(shown(tick(first, 1, { weight_kg: 55, reps: 8 }))).toBe('65x10 55x8 55x8');
  });

  it('keeps the two exercises of a superset apart, each with its own back-off sets', () => {
    const planned = templateDraftMovements(
      [bench, rowing].map((exercise) => ({
        exercise,
        topSet: null,
        summary: '',
        plannedSets: plan('x8 x8 x8'),
        repRange: { min: 8, max: 12 },
      })),
      {
        workouts: [
          session('2026-11-24', [
            [bench, logged('40x8 35x10 35x10')],
            [rowing, logged('60x9 60x9 50x10')],
          ]),
        ],
        date: '2026-12-01',
        weightUnit: 'kg',
        defaultRest: 120,
        newKey,
      },
    );
    let [press, row] = applySupersetSelection(planned, planned[0].key, [planned[1].key], 'group');
    // A round at a time, as a superset is logged.
    press = tick(press, 0, { weight_kg: 42.5 });
    row = tick(row, 0, { weight_kg: 62.5 });
    press = tick(press, 1);
    row = tick(row, 1);
    expect(shown(press)).toBe('42.5x8 35x10 35x10');
    expect(shown(row)).toBe('62.5x9 62.5x9 50x10');
    expect([press.supersetKey, row.supersetKey]).toEqual(['group', 'group']);
  });
});

describe('workouts from an older release', () => {
  it('pass every logged set on to the next suggestion, as they did', () => {
    const movement = startAfter('40x8 35x10 35x10');
    const older = movement.sets.map((item) => ({ ...item, suggested: undefined }));
    expect(shown(tick({ ...movement, sets: older }, 0, { weight_kg: 42.5 }))).toBe(
      '42.5x8 42.5x8 35x10',
    );
    // One row the older release made is enough: what it was suggested is unknown.
    const mixed = { ...movement, sets: [movement.sets[0], older[1], movement.sets[2]] };
    expect(shown(tick(mixed, 0))).toBe('40x8 40x8 35x10');
  });
});
