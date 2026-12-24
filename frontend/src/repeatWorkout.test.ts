import { describe, expect, it } from 'vitest';
import { sessionTemplateFor, sessionTemplateFromWorkout } from './trainingSummary';
import type { Exercise, TrackedSet, TrackedWorkout, WorkoutType } from './types';
import { templateDraftMovements } from './workoutStartMovements';
import { withTemplateSupersets } from './workoutSupersets';
import { DEFAULT_WORKOUT_TYPES, startUnderSavedType } from './workoutTypes';

// What Repeat workout fills in, in both apps: `sessionTemplateFromWorkout` for the exercises,
// `templateDraftMovements` for their sets.

const today = '2026-12-24';

function exercise(id: string, changes: Partial<Exercise> = {}): Exercise {
  return {
    id,
    name: id,
    category: 'push',
    kind: 'strength',
    muscle_group: 'Chest',
    equipment: 'Barbell',
    is_custom: false,
    is_favorite: false,
    muscle_contributions: [],
    ...changes,
  };
}

let nextSet = 0;
function set(values: Partial<TrackedSet>): TrackedSet {
  nextSet += 1;
  return {
    id: `set-${nextSet}`,
    order_index: nextSet,
    reps: null,
    weight_kg: null,
    rpe: null,
    rest_seconds: null,
    duration_seconds: null,
    distance_km: null,
    incline_percent: null,
    speed_kph: null,
    bodyweight_kg: null,
    percentile: null,
    warmup: values.set_type === 'warmup',
    set_type: 'normal',
    failed: false,
    target_reps: null,
    notes: null,
    completed: true,
    ...values,
  };
}

function session(
  date: string,
  movements: [Exercise, TrackedSet[]][],
  changes: Partial<TrackedWorkout> = {},
): TrackedWorkout {
  return {
    id: `workout-${date}`,
    name: 'Leg day',
    workout_date: date,
    category: 'other',
    notes: 'Tired',
    duration_minutes: 60,
    start_time: null,
    end_time: null,
    is_sample: false,
    created_at: `${date}T08:00:00Z`,
    updated_at: `${date}T08:00:00Z`,
    movements: movements.map(([item, sets], index) => ({
      id: `${date}-${index}`,
      order_index: index,
      notes: 'Slow on the way down',
      exercise: item,
      machine_photos: [],
      superset_group_id: null,
      superset_name: null,
      sets,
    })),
    ...changes,
  };
}

function repeat(workout: TrackedWorkout, history: TrackedWorkout[], baselines = new Map()) {
  let key = 0;
  return templateDraftMovements(sessionTemplateFromWorkout(workout, 'lb').exercises, {
    workouts: history,
    historyBaselines: { before: '2026-06-01', byExercise: baselines },
    date: today,
    weightUnit: 'lb',
    defaultRest: 120,
    newKey: () => `key-${++key}`,
  });
}

const squat = exercise('squat');
const press = exercise('press');
const row = exercise('row');

describe('repeating a past workout', () => {
  it('brings the exercises in their order with nothing ticked, noted or grouped', () => {
    const past = session('2026-12-01', [
      [squat, [set({ reps: 5, weight_kg: 100, notes: 'Belt on', rpe: 9 })]],
      [press, [set({ reps: 8, weight_kg: 40 })]],
      [row, [set({ reps: 10, weight_kg: 60 })]],
    ]);
    // The server may send them in any order. Supersets are the template's to name: the web groups
    // the rows by them (withTemplateSupersets), and the native app starts them ungrouped.
    past.movements.reverse();
    past.movements.forEach((movement) => (movement.superset_group_id = 'pair'));
    const started = repeat(past, [past]);
    expect(started.map((movement) => movement.exercise.id)).toEqual(['squat', 'press', 'row']);
    expect(started.every((movement) => movement.notes === '' && !movement.supersetKey)).toBe(true);
    const sets = started.flatMap((movement) => movement.sets);
    expect(sets.map(({ weight_kg, reps }) => [weight_kg, reps])).toEqual([
      [100, 5],
      [40, 8],
      [60, 10],
    ]);
    expect(sets.every((item) => !item.completed && item.fromPrevious)).toBe(true);
    expect(sets[0]).toMatchObject({ notes: null, rpe: null });
  });

  it('fills each exercise in from its own latest session, not the one repeated', () => {
    const past = session('2026-10-01', [
      [squat, [set({ reps: 5, weight_kg: 100 })]],
      [press, [set({ reps: 8, weight_kg: 40 })]],
    ]);
    const newer = session('2026-12-20', [
      [squat, [set({ reps: 5, weight_kg: 120 }), set({ reps: 6, weight_kg: 105 })]],
    ]);
    const planned = session('2026-12-30', [[squat, [set({ reps: 1, weight_kg: 200 })]]]);
    const [first, second] = repeat(past, [planned, newer, past]);
    expect(first.sets.map((item) => [item.weight_kg, item.reps])).toEqual([
      [120, 5],
      [105, 6],
    ]);
    expect(second.sets.map((item) => [item.weight_kg, item.reps])).toEqual([[40, 8]]);
  });

  it('keeps warm-ups, drop sets, bodyweight and cardio, and clears a failed mark', () => {
    const pullUp = exercise('pull-up', { equipment: 'Bodyweight' });
    const run = exercise('run', { kind: 'cardio', category: 'cardio' });
    const past = session('2026-12-01', [
      [
        press,
        [
          set({ set_type: 'warmup', reps: 12, weight_kg: 20 }),
          set({ reps: 8, weight_kg: 40, rest_seconds: 150 }),
          set({ reps: 7, weight_kg: 42.5, failed: true }),
          set({ set_type: 'drop', reps: 10, weight_kg: 30 }),
        ],
      ],
      [pullUp, [set({ reps: 9, partial_reps: 2, assisted_reps: 1 })]],
      [run, [set({ duration_seconds: 1800, distance_km: 5, average_heart_rate_bpm: 150 })]],
    ]);
    const [pressed, pulled, ran] = repeat(past, [past]);
    expect(
      pressed.sets.map((item) => [item.set_type, item.warmup, item.weight_kg, item.reps]),
    ).toEqual([
      ['warmup', true, 20, 12],
      ['normal', false, 40, 8],
      ['normal', false, 42.5, 7],
      ['drop', false, 30, 10],
    ]);
    expect(pressed.sets.every((item) => !item.failed)).toBe(true);
    expect(pressed.sets[1].rest_seconds).toBe(150);
    expect(pulled.sets).toEqual([expect.objectContaining({ reps: 9, weight_kg: null })]);
    expect(pulled.sets[0].partial_reps ?? pulled.sets[0].assisted_reps ?? null).toBeNull();
    expect(ran.sets).toEqual([
      expect.objectContaining({ duration_seconds: 1800, distance_km: 5, reps: null }),
    ]);
  });

  it('uses older history for an exercise the loaded months lack, and blanks one never done', () => {
    const skipped = session('2025-02-01', [
      [squat, [set({ reps: 5, weight_kg: 90, completed: false })]],
      [press, [set({ reps: 5, weight_kg: 90, completed: false })]],
    ]);
    const latest = { workout_id: 'old', workout_date: '2025-01-01' };
    const [older, never] = repeat(
      skipped,
      [skipped],
      new Map([['squat', { latest: { ...latest, sets: [set({ reps: 3, weight_kg: 110 })] } }]]),
    );
    expect(older.sets.map((item) => [item.weight_kg, item.reps])).toEqual([[110, 3]]);
    expect(never.sets).toHaveLength(1);
    expect(never.sets[0]).toMatchObject({ weight_kg: null, reps: null, completed: false });
  });
});

describe('supersets of the workout repeated', () => {
  /** The exercises that start together, by name, after a workout with these groups. */
  function started(...exercises: [string, string | null, 'archived'?][]) {
    const past = session(
      '2026-12-01',
      exercises.map(([id]) => [exercise(id), [set({ reps: 5 })]]),
    );
    past.movements.forEach((movement, index) => {
      movement.superset_group_id = exercises[index][1];
    });
    let key = 0;
    const { exercises: items } = sessionTemplateFromWorkout(past);
    const movements = withTemplateSupersets(
      repeat(past, [past]),
      items,
      new Set(exercises.filter((item) => item[2]).map(([id]) => id)),
      () => `new-${++key}`,
    );
    return movements.map(({ exercise: { id }, supersetKey }) => `${id}:${supersetKey ?? '-'}`);
  }

  it('keeps each group together under a key of its own', () => {
    expect(started(['squat', null], ['press', 'a'], ['row', 'a'])).toEqual([
      'squat:-',
      'press:new-1',
      'row:new-1',
    ]);
    expect(
      started(['press', 'a'], ['row', 'a'], ['curl', 'a'], ['squat', 'b'], ['lunge', 'b']),
    ).toEqual(['press:new-1', 'row:new-1', 'curl:new-1', 'squat:new-2', 'lunge:new-2']);
  });

  it('never makes a group of one', () => {
    // Its partner is gone, for example merged into this exercise.
    expect(started(['press', 'a'], ['row', null])).toEqual(['press:-', 'row:-']);
    // An archived exercise starts on its own, and leaves the rest of its group together.
    expect(started(['press', 'a'], ['row', 'a', 'archived'])).toEqual(['press:-', 'row:-']);
    expect(started(['press', 'a'], ['row', 'a', 'archived'], ['curl', 'a'])).toEqual([
      'press:new-1',
      'row:-',
      'curl:new-1',
    ]);
  });

  it('are named by the last workout Up next starts from too', () => {
    const past = session('2026-12-01', [
      [press, [set({ reps: 5 })]],
      [row, [set({ reps: 5 })]],
    ]);
    past.movements.forEach((movement) => (movement.superset_group_id = 'pair'));
    const template = sessionTemplateFor([past], 'other', today);
    expect(template?.exercises.map((item) => item.supersetGroup)).toEqual(['pair', 'pair']);
  });
});

describe('two exercises merged into one since', () => {
  const past = session('2026-12-01', [
    [press, [set({ weight_kg: 30, reps: 10 }), set({ weight_kg: 32, reps: 8 })]],
    [row, [set({ weight_kg: 60, reps: 10 })]],
    [press, [set({ weight_kg: 34, reps: 5 })]],
  ]);
  const started = (workout: TrackedWorkout) =>
    repeat(workout, [workout]).map(({ exercise: { id }, sets }) => [
      id,
      ...sets.map((item) => item.weight_kg),
    ]);

  it('start once, where the first one was, with the sets of both', () => {
    expect(started(past)).toEqual([
      ['press', 30, 32, 34],
      ['row', 60],
    ]);
    const [first] = sessionTemplateFromWorkout(past).exercises;
    expect(first.topSet?.weight_kg).toBe(34);
  });

  it('start once from Up next too', () => {
    const template = sessionTemplateFor([past], 'other', today);
    expect(template?.exercises.map((item) => item.exercise.id)).toEqual(['press', 'row']);
  });

  it('count sets only the second one had', () => {
    const [first, , second] = past.movements;
    const warmedUp = {
      ...past,
      movements: [{ ...first, sets: [set({ set_type: 'warmup', weight_kg: 20 })] }, second],
    };
    expect(started(warmedUp)).toEqual([['press', 20, 34]]);
  });

  it('are no superset any more', () => {
    const group = (...groups: (string | null)[]) => {
      const { exercises: items } = sessionTemplateFromWorkout({
        ...past,
        movements: past.movements.map((item, index) => ({
          ...item,
          superset_group_id: groups[index],
        })),
      });
      return withTemplateSupersets(repeat(past, [past]), items, new Set(), () => 'new').map(
        (item) => item.supersetKey,
      );
    };
    expect(group('a', null, 'a')).toEqual([null, null]);
    expect(group(null, 'a', 'a')).toEqual([null, null]);
    expect(group('a', 'a', 'a')).toEqual(['new', 'new']);
  });
});

describe('a workout from before the loaded months', () => {
  const weights = (...args: Parameters<typeof repeat>) =>
    repeat(...args).map((movement) => movement.sets.map((item) => item.weight_kg));
  /** What the server condenses `history` to, by the exercise ids it had when it answered. */
  function condensed(...history: TrackedWorkout[]) {
    const ids = new Set(history.flatMap((item) => item.movements.map((row) => row.exercise.id)));
    const working = ({ sets }: { sets: TrackedSet[] }) => sets.filter((item) => !item.warmup);
    const sessions = (id: string) =>
      history
        .map((item) => ({
          workout_id: item.id,
          workout_date: item.workout_date,
          sets: item.movements.filter((row) => row.exercise.id === id).flatMap((row) => row.sets),
        }))
        .filter((item) => item.sets.length);
    return new Map(
      [...ids].map((id) => {
        const [latest] = sessions(id);
        const [last, before] = sessions(id).filter((item) => working(item).length);
        const more = before && working(before).length > working(last).length;
        return [
          id,
          {
            latest,
            latest_working: last === latest ? null : (last ?? null),
            working_sets_before: more ? working(before).length : null,
          },
        ];
      }),
    );
  }
  const lift = (weight_kg: number, reps = 5) => set({ weight_kg, reps });
  const warmup = () => set({ weight_kg: 20, reps: 10, set_type: 'warmup' });
  const old = session('2025-03-10', [
    [press, [warmup(), lift(100, 6)]],
    [row, [lift(70)]],
    [press, [lift(80, 8)]],
    [press, [lift(60, 12)]],
  ]);

  it('starts with the same sets as a loaded one, all of the merged exercises included', () => {
    const before = session('2025-03-01', [
      [press, [lift(90), lift(90), lift(90), lift(90), lift(90)]],
      [row, [lift(65), lift(65), lift(65)]],
    ]);
    const warmedUp = session('2025-03-20', [[row, [warmup()]]]);
    for (const history of [[old], [old, before], [warmedUp, old, before]]) {
      const loaded = weights(old, history);
      expect(weights(old, [], condensed(...history))).toEqual(loaded);
      expect(loaded[0].slice(0, 4)).toEqual([20, 100, 80, 60]);
    }
    expect(weights(old, [], condensed(old, before))).toEqual([
      [20, 100, 80, 60, 60, 60],
      [70, 70, 70],
    ]);
  });

  it('gives way to a newer session, loaded or condensed', () => {
    const newer = session('2025-06-01', [[press, [lift(110)]]]);
    expect(weights(old, [], condensed(newer, old))).toEqual([[110, 110, 110], [70]]);
    expect(weights(old, [newer], condensed(old))).toEqual([[110], [70]]);
  });

  it('starts with its own sets while the older history is missing', () => {
    expect(weights(old, [])).toEqual([[20, 100, 80, 60], [70]]);
    // Newer loaded training still comes first.
    const newer = session('2026-12-01', [[row, [lift(75)]]]);
    expect(weights(old, [newer])).toEqual([[20, 100, 80, 60], [75]]);
  });

  it('is not cut short by a copy of the older history from before the merge', () => {
    const [first, , second] = old.movements;
    const unmerged = { ...old, movements: [{ ...first, exercise: squat }, second] };
    expect(weights(old, [], condensed(unmerged))[0]).toEqual([20, 100, 80, 60]);
    const earlier = session('2025-01-01', [[press, [lift(50)]]]);
    expect(weights(old, [], condensed(earlier))[0]).toEqual([20, 100, 80, 60]);
  });

  it('has no sets to start with when none were ticked, or only warm-ups', () => {
    const empty = session('2025-03-10', [
      [press, [set({ weight_kg: 100, reps: 5, completed: false })]],
      [row, [warmup()]],
    ]);
    expect(weights(empty, [])).toEqual([[null], [null]]);
  });
});

describe('the type a repeated workout starts under', () => {
  const arms: WorkoutType = {
    id: 'arms',
    name: 'Arms',
    color: '#000000',
    is_custom: true,
    archived: false,
  };
  const types = [...DEFAULT_WORKOUT_TYPES, arms];
  const start = (changes: Partial<TrackedWorkout>, list: WorkoutType[], loaded = true) => {
    const past = session('2026-12-01', [[press, [set({ reps: 5 })]]], changes);
    const { template, category } = startUnderSavedType(
      sessionTemplateFromWorkout(past),
      list,
      loaded,
    );
    return [category, template.sourceWorkout.workout_type_id ?? null];
  };
  const custom = { category: 'other', workout_type_id: 'arms', workout_type: arms } as const;
  const archive = (id: string) =>
    types.map((type) => (type.id === id ? { ...type, archived: true } : type));

  it('is the one it was saved as', () => {
    expect(start({ category: 'push' }, types)).toEqual(['push', null]);
    expect(start(custom, types)).toEqual(['other', 'arms']);
  });

  it('is left to the exercises once that type is archived or removed', () => {
    expect(start({ category: 'push' }, archive('push'))).toEqual([null, null]);
    expect(start(custom, archive('arms'))).toEqual([null, null]);
    expect(start(custom, DEFAULT_WORKOUT_TYPES)).toEqual([null, null]);
  });

  it("is the workout's own while the account's types have not loaded", () => {
    expect(start(custom, DEFAULT_WORKOUT_TYPES, false)).toEqual(['other', 'arms']);
    const archived = { ...custom, workout_type: { ...arms, archived: true } };
    expect(start(archived, DEFAULT_WORKOUT_TYPES, false)).toEqual([null, null]);
  });
});
