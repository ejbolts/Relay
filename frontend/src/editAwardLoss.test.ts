import { describe, expect, it } from 'vitest';
import { awardsAtStake, editCanCostAwards, type HeldWorkouts } from './editAwardLoss';
import type { Exercise, MachinePhoto, TrackedWorkout, WorkoutInput } from './types';
import { finishedWorkoutInput, type WorkoutFinishState } from './workoutFinish';
import { savedWorkoutMovements } from './workoutMovements';
import { createWorkoutSet } from './workoutSets';

type Movement = TrackedWorkout['movements'][number];
type SetFields = Partial<Movement['sets'][number]>;
type InputMovement = WorkoutInput['movements'][number];

function movement(id: string, sets: SetFields[], machines: string[] = []): Movement {
  return {
    id: `movement-${id}`,
    order_index: 0,
    exercise: { id, name: id, kind: 'strength' } as Exercise,
    notes: null,
    machine_photos: machines.map((machine) => ({ id: machine }) as MachinePhoto),
    superset_group_id: null,
    superset_name: null,
    sets: sets.map((fields, index) => ({
      ...createWorkoutSet('strength'),
      id: `${id}-${index}`,
      order_index: index,
      set_type: 'normal',
      warmup: false,
      failed: false,
      target_reps: null,
      bodyweight_kg: 80,
      completed: true,
      ...fields,
    })) as Movement['sets'],
  };
}

const saved: TrackedWorkout = {
  id: 'saved',
  name: 'Upper',
  workout_date: '2026-12-01',
  category: 'upper',
  notes: null,
  duration_minutes: 60,
  start_time: '06:30:20',
  end_time: '07:30:05',
  is_sample: false,
  revision: 2,
  created_at: '2026-12-01T07:30:00Z',
  updated_at: '2026-12-01T07:30:00Z',
  movements: [
    movement(
      'bench',
      [
        { reps: 8, weight_kg: 60, set_type: 'warmup', warmup: true },
        { reps: 5, weight_kg: 100 },
        { reps: 3, weight_kg: 145, rpe: 9 },
        { reps: 3, weight_kg: 145, completed: false },
      ],
      ['rack'],
    ),
    movement('run', [{ duration_seconds: 1500, distance_km: 5, incline_percent: 1 }]),
    movement('plank', [{ duration_seconds: 60 }]),
  ],
};

/** What the editor saves for it: through the same steps, untouched unless `change` does. */
function edited(
  change: (input: WorkoutInput) => void = () => undefined,
  workout: TrackedWorkout = saved,
): WorkoutInput {
  let key = 0;
  const movements = savedWorkoutMovements(workout, () => `key-${(key += 1)}`);
  const input = finishedWorkoutInput(
    {
      movements,
      name: saved.name,
      category: saved.category,
      customTypeId: null,
      workoutTypeExplicit: true,
      selectedType: { id: 'upper', name: 'Upper' },
      types: [],
      editing: true,
      resumedWorkoutId: null,
      startTime: '06:30',
      endTime: '07:30',
      baseRevision: 2,
      workoutDate: saved.workout_date,
      notes: '',
    } as unknown as WorkoutFinishState,
    {
      kind: 'ready',
      movementsToSave: movements,
      durationMinutes: 60,
      cardioDurationSeconds: 0,
      finishedAt: 0,
    },
  );
  change(input);
  return input;
}

const day = (workout_date: string, ...movements: Movement[]): TrackedWorkout => ({
  ...saved,
  id: `on-${workout_date}`,
  workout_date,
  movements,
});
/** Everything since October: the workout is the last time any of its exercises was done. */
const latest: HeldWorkouts = {
  since: '2026-10-01',
  workouts: [
    day('2026-12-03', movement('row', [{ reps: 5, weight_kg: 80 }])),
    saved,
    day('2026-11-20', movement('bench', [{ reps: 5, weight_kg: 95 }])),
  ],
};

const costs = (change?: (input: WorkoutInput) => void, held = latest) =>
  editCanCostAwards(saved, edited(change), held);
const inMovement = (index: number, change: (item: InputMovement) => void, held = latest) =>
  costs((input) => change(input.movements[index]), held);

describe('editCanCostAwards', () => {
  it('lets a save go straight through when nothing got smaller', () => {
    expect(costs()).toBe(false);
    expect(
      costs((input) => {
        input.name = 'Upper body';
        input.notes = 'Slept badly';
        input.category = 'push';
        input.workout_type_id = 'custom';
        input.duration_minutes = 75;
      }),
    ).toBe(false);
  });

  it.each<[string, (item: InputMovement) => void]>([
    ['a note and an effort', ({ sets }) => Object.assign(sets[2], { notes: 'Easy', rpe: 7 })],
    ['a heavier set', ({ sets }) => Object.assign(sets[2], { weight_kg: 150 })],
    ['more reps', ({ sets }) => Object.assign(sets[1], { reps: 6 })],
    ['a set added at the end', ({ sets }) => sets.push({ ...sets[1], weight_kg: 60 })],
    ['a set added in between', ({ sets }) => sets.splice(2, 0, { ...sets[1], weight_kg: 60 })],
    ['the unticked set gone', ({ sets }) => sets.pop()],
    ['the unticked set ticked', ({ sets }) => Object.assign(sets[3], { completed: true })],
  ])('does not ask for %s', (_, change) => {
    expect(inMovement(0, change)).toBe(false);
  });

  it.each<[string, (item: InputMovement) => void]>([
    ['a lighter set', ({ sets }) => Object.assign(sets[2], { weight_kg: 90 })],
    ['fewer reps', ({ sets }) => Object.assign(sets[1], { reps: 4 })],
    ['an emptied weight', ({ sets }) => Object.assign(sets[1], { weight_kg: null })],
    ['a set removed', ({ sets }) => sets.splice(1, 1)],
    ['a set unticked', ({ sets }) => Object.assign(sets[2], { completed: false })],
    [
      'a set made a warm-up',
      ({ sets }) => Object.assign(sets[2], { set_type: 'warmup', warmup: true }),
    ],
    ['a set made a drop set', ({ sets }) => Object.assign(sets[2], { set_type: 'drop' })],
    ['a missed rep', ({ sets }) => Object.assign(sets[2], { failed: true })],
    ['another body weight', ({ sets }) => Object.assign(sets[2], { bodyweight_kg: 95 })],
    ['another machine', ({ sets }) => Object.assign(sets[2], { machine_photo_id: 'other' })],
  ])('asks for %s', (_, change) => {
    expect(inMovement(0, change)).toBe(true);
  });

  it('asks for another weight either way on a lift that logs help', () => {
    const pullUp = movement('pull-up', [
      { reps: 8, weight_kg: 20 },
      { reps: 8, weight_kg: 0 },
    ]);
    pullUp.exercise = { ...pullUp.exercise, name: 'Assisted pull-up' };
    const workout = { ...saved, movements: [pullUp] };
    const asks = (index: number, fields: SetFields) =>
      editCanCostAwards(
        workout,
        edited((input) => Object.assign(input.movements[0].sets[index], fields), workout),
        { ...latest, workouts: [workout, day('2026-11-20', pullUp)] },
      );
    // More help can cost a record, less of it lowers the volume, and an empty weight says nothing.
    expect(asks(0, { weight_kg: 60 })).toBe(true);
    expect(asks(0, { weight_kg: 10 })).toBe(true);
    expect(asks(1, { weight_kg: null })).toBe(true);
    expect(asks(0, { reps: 9 })).toBe(false);
    expect(asks(0, { notes: 'Strict' })).toBe(false);
  });

  it('asks for more reps than records compare, but not once they were past it', () => {
    const reps = (from: number, to: number) => {
      const workout = { ...saved, movements: [movement('bench', [{ reps: from, weight_kg: 20 }])] };
      const more = edited(
        (input) => Object.assign(input.movements[0].sets[0], { reps: to }),
        workout,
      );
      return editCanCostAwards(workout, more, latest);
    };
    expect(reps(28, 32)).toBe(true);
    expect(reps(28, 30)).toBe(false);
    expect(reps(32, 40)).toBe(false);
  });

  it('asks for a distance that makes a run too fast to count', () => {
    const over = (distance_km: number) =>
      inMovement(1, ({ sets }) => Object.assign(sets[0], { distance_km }));
    // 25 minutes: 10 km is 2:30 per km.
    expect(over(10)).toBe(false);
    expect(over(11)).toBe(true);
    expect(over(52)).toBe(true);
  });

  it('asks for less cardio, and for a slower time over the same distance', () => {
    expect(inMovement(1, ({ sets }) => Object.assign(sets[0], { distance_km: 4 }))).toBe(true);
    expect(inMovement(1, ({ sets }) => Object.assign(sets[0], { incline_percent: 0 }))).toBe(true);
    expect(inMovement(1, ({ sets }) => Object.assign(sets[0], { duration_seconds: 1200 }))).toBe(
      true,
    );
    expect(inMovement(1, ({ sets }) => Object.assign(sets[0], { duration_seconds: 1800 }))).toBe(
      true,
    );
    // Held for longer, without a distance, is only more.
    expect(inMovement(2, ({ sets }) => Object.assign(sets[0], { duration_seconds: 90 }))).toBe(
      false,
    );
  });

  it('asks when an exercise goes or comes, but not when they change places', () => {
    expect(costs((input) => input.movements.pop())).toBe(true);
    expect(
      costs((input) => input.movements.push({ ...input.movements[2], exercise_id: 'curl' })),
    ).toBe(true);
    expect(costs((input) => input.movements.reverse())).toBe(false);
  });

  it('asks for another day, another start and a shorter workout', () => {
    expect(costs((input) => (input.workout_date = '2026-12-02'))).toBe(true);
    expect(costs((input) => (input.start_time = '09:30'))).toBe(true);
    expect(costs((input) => (input.start_time = null))).toBe(true);
    expect(costs((input) => (input.duration_minutes = 45))).toBe(true);
    // Times added to a workout that had none take nothing away.
    expect(
      editCanCostAwards({ ...saved, start_time: null, end_time: null }, edited(), latest),
    ).toBe(false);
  });
});

describe('editCanCostAwards for more in an earlier session', () => {
  const again = (workout_date: string, ...sets: SetFields[]): HeldWorkouts => ({
    ...latest,
    workouts: [day(workout_date, movement('bench', sets)), ...latest.workouts],
  });
  const later = again('2026-12-08', { reps: 5, weight_kg: 105 });
  const more: [string, (item: InputMovement) => void][] = [
    ['a heavier set', ({ sets }) => Object.assign(sets[2], { weight_kg: 150 })],
    ['more reps', ({ sets }) => Object.assign(sets[1], { reps: 6 })],
    ['a set added', ({ sets }) => sets.push({ ...sets[1], weight_kg: 60 })],
    ['a set ticked', ({ sets }) => Object.assign(sets[3], { completed: true })],
  ];

  it.each(more)('asks for %s once the exercise was done again', (_, change) => {
    expect(inMovement(0, change, later)).toBe(true);
    // Another workout on the same day can come after it too.
    expect(inMovement(0, change, again('2026-12-01', { reps: 5, weight_kg: 105 }))).toBe(true);
  });

  it('asks about cardio in the same way', () => {
    const further = ({ sets }: InputMovement) => Object.assign(sets[0], { distance_km: 6 });
    const longer = ({ sets }: InputMovement) => Object.assign(sets[0], { duration_seconds: 90 });
    const held: HeldWorkouts = {
      ...latest,
      workouts: [day('2026-12-08', saved.movements[1], saved.movements[2]), ...latest.workouts],
    };
    expect(inMovement(1, further, held)).toBe(true);
    expect(inMovement(2, longer, held)).toBe(true);
    expect(inMovement(1, further)).toBe(false);
  });

  it('does not ask when the exercise has not been done since, or nothing more was done', () => {
    const change = more[0][1];
    // Only planned in a later workout, not ticked.
    expect(
      inMovement(0, change, again('2026-12-08', { reps: 5, weight_kg: 105, completed: false })),
    ).toBe(false);
    expect(inMovement(1, ({ sets }) => Object.assign(sets[0], { distance_km: 6 }), later)).toBe(
      false,
    );
    expect(costs(undefined, later)).toBe(false);
    expect(
      inMovement(0, ({ sets }) => Object.assign(sets[2], { notes: 'Easy', rpe: 7 }), later),
    ).toBe(false);
  });

  it('asks when workouts after it may not be on this device', () => {
    const change = more[0][1];
    expect(inMovement(0, change, { workouts: [saved], since: '2026-12-02' })).toBe(true);
    expect(
      costs((input) => (input.notes = 'Easy'), { workouts: [saved], since: '2026-12-02' }),
    ).toBe(false);
  });
});

describe('editCanCostAwards for more in the first session of an exercise', () => {
  // Nothing before it: its first set is the best that its second one beat.
  const first: HeldWorkouts = { ...latest, workouts: [saved] };
  const heavier = ({ sets }: InputMovement) => Object.assign(sets[1], { weight_kg: 150 });

  it.each<[string, (item: InputMovement) => void]>([
    ['a heavier set ahead of another', heavier],
    ['more reps ahead of another', ({ sets }) => Object.assign(sets[1], { reps: 12 })],
    ['a set added ahead of another', ({ sets }) => sets.splice(1, 0, { ...sets[2] })],
  ])('asks for %s', (_, change) => {
    expect(inMovement(0, change, first)).toBe(true);
    expect(inMovement(0, change)).toBe(false);
  });

  it.each<[string, (item: InputMovement) => void]>([
    ['a heavier last set', ({ sets }) => Object.assign(sets[2], { weight_kg: 150 })],
    ['a set added after the others', ({ sets }) => sets.push({ ...sets[1], weight_kg: 160 })],
    ['a note', ({ sets }) => Object.assign(sets[1], { notes: 'Easy', rpe: 7 })],
  ])('does not ask for %s', (_, change) => {
    expect(inMovement(0, change, first)).toBe(false);
  });

  it.each<[string, SetFields]>([
    ['no body weight', { bodyweight_kg: null }],
    ['only a warm-up', { set_type: 'warmup', warmup: true }],
    ['only a drop set', { set_type: 'drop' }],
    ['a missed set', { failed: true }],
    ['an unticked set', { completed: false }],
    ['no weight', { weight_kg: null }],
    ['too many reps to compare', { reps: 40 }],
  ])('asks when an earlier session with %s may have left no best', (_, fields) => {
    const before = day('2026-11-20', movement('bench', [{ reps: 5, weight_kg: 95, ...fields }]));
    expect(inMovement(0, heavier, { ...latest, workouts: [saved, before] })).toBe(true);
  });

  it('asks when only some of its sets have a body weight, whatever came before', () => {
    const sets = [
      { reps: 5, weight_kg: 60 },
      { reps: 5, weight_kg: 105, bodyweight_kg: null },
    ];
    const workout = { ...saved, movements: [movement('bench', sets)] };
    const more = edited(({ movements }) => {
      movements[0].sets[0].weight_kg = 110;
    }, workout);
    expect(editCanCostAwards(workout, more, latest)).toBe(true);
    // One that isn't ticked was never compared, so it doesn't matter.
    workout.movements[0].sets[1].completed = false;
    more.movements[0].sets[1].completed = false;
    expect(editCanCostAwards(workout, more, latest)).toBe(false);
  });

  it.each<[string, Partial<Exercise>, number | null, boolean]>([
    ['an empty weight is a best', { equipment: 'Bodyweight' }, null, false],
    ['help is a best', { name: 'Assisted pull-up' }, 20, false],
    ['as much help as the body is none', { name: 'Assisted pull-up' }, 80, true],
  ])('knows a best on pull-ups: %s', (_, exercise, weight_kg, asks) => {
    const pullUp = (...reps: number[]) => {
      const item = movement(
        'pull-up',
        reps.map((count) => ({ reps: count, weight_kg })),
      );
      return { ...item, exercise: { ...item.exercise, ...exercise } };
    };
    const workout = { ...saved, movements: [pullUp(5, 8)] };
    const more = edited(({ movements }) => {
      movements[0].sets[0].reps = 9;
    }, workout);
    const held = { ...latest, workouts: [workout, day('2026-11-20', pullUp(5))] };
    expect(editCanCostAwards(workout, more, held)).toBe(asks);
  });
});

describe('awardsAtStake', () => {
  it('reads the list from that refusal only', () => {
    const awards = { borders: [], badges: [] };
    expect(awardsAtStake({ status: 409, code: 'awards_at_stake', awards })).toBe(awards);
    expect(awardsAtStake({ status: 409, code: 'awards_at_stake' })).toEqual(awards);
    expect(awardsAtStake({ status: 409, code: 'workout_conflict' })).toBeNull();
    expect(awardsAtStake(new TypeError('Failed to fetch'))).toBeNull();
    expect(awardsAtStake(null)).toBeNull();
  });
});
