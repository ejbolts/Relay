import { describe, expect, it } from 'vitest';
import { refillStart, rememberStart, type StartedRows } from './startRefill';
import type { SessionTemplateExercise } from './trainingSummary';
import type { Exercise, RoutineSet, TrackedSet, TrackedWorkout } from './types';
import type { WorkoutDraftMovement } from './workoutMovements';
import { templateDraftMovements } from './workoutStartMovements';

const exercise = (id: string): Exercise => ({
  id,
  name: id,
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: 'barbell',
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
});
const bench = exercise('bench');
const press = exercise('press');
/** A planned set that leaves everything to last time. */
const blank: RoutineSet = {
  set_type: 'normal',
  reps: null,
  weight_kg: null,
  duration_seconds: null,
  distance_km: null,
  rest_seconds: null,
};

/** A workout with sets of `[weight, reps]` for each exercise. */
const workout = (day: string, ...done: [Exercise, [number, number][]][]) =>
  ({
    id: day,
    workout_date: day,
    category: 'push',
    movements: done.map(([item, sets], order_index) => ({
      order_index,
      exercise: item,
      machine_photos: [],
      sets: sets.map(
        ([weight_kg, reps], index) =>
          ({
            order_index: index,
            weight_kg,
            reps,
            set_type: 'normal',
            completed: true,
          }) as TrackedSet,
      ),
    })),
  }) as unknown as TrackedWorkout;

const planned = (item: Exercise, sets = 2): SessionTemplateExercise => ({
  exercise: item,
  plannedSets: Array.from({ length: sets }, () => blank),
  repRange: { min: 8, max: 12 },
  topSet: null,
  summary: '',
});
const asLastTime = (item: Exercise): SessionTemplateExercise => ({
  exercise: item,
  topSet: null,
  summary: '',
});

/** A workout started from `items` while only `known` was loaded; `arrive` brings other history. */
function start(items: SessionTemplateExercise[], known: TrackedWorkout[] = []) {
  let workouts = known;
  let next = 0;
  const fill = (wanted: SessionTemplateExercise[]) =>
    templateDraftMovements(wanted, {
      workouts,
      date: '2026-10-29',
      weightUnit: 'kg',
      defaultRest: null,
      newKey: () => `key-${++next}`,
    });
  const started: StartedRows = new WeakMap();
  const movements = fill(items);
  rememberStart(started, items, movements);
  return {
    movements,
    arrive(
      current: WorkoutDraftMovement[],
      history: TrackedWorkout[],
      inHand: string | null = null,
    ) {
      workouts = history;
      return refillStart(current, started, fill, inHand);
    },
  };
}
const rows = (movements: WorkoutDraftMovement[]) =>
  movements.map(({ sets }) =>
    sets.map((set) => `${set.weight_kg ?? '-'}x${set.reps ?? '-'}`).join(' '),
  );

const older = workout('2026-10-20', [bench, [[70, 8]]], [press, [[40, 10]]]);
const newest = workout(
  '2026-10-27',
  [
    bench,
    [
      [80, 10],
      [80, 9],
      [80, 8],
    ],
  ],
  [
    press,
    [
      [50, 10],
      [50, 9],
    ],
  ],
);

describe('a workout started before the newest history had arrived', () => {
  it('fills in the blank rows of a planned day', () => {
    const { movements, arrive } = start([planned(bench), planned(press)]);
    expect(rows(movements)).toEqual(['-x- -x-', '-x- -x-']);
    const filled = arrive(movements, [newest]);
    expect(rows(filled)).toEqual(['80x10 80x9', '50x10 50x9']);
    // The same rows on screen, so a field being used keeps its place.
    expect(filled.map(({ sets }) => sets.map((set) => set.key))).toEqual(
      movements.map(({ sets }) => sets.map((set) => set.key)),
    );
  });

  it('replaces the values of an older session, and its number of sets', () => {
    const { movements, arrive } = start([asLastTime(bench)], [older]);
    expect(rows(movements)).toEqual(['70x8']);
    const filled = arrive(movements, [newest, older]);
    expect(rows(filled)).toEqual(['80x10 80x9 80x8']);
    expect(new Set(filled[0].sets.map((set) => set.key)).size).toBe(3);
  });

  it('leaves an exercise alone once one of its rows was changed', () => {
    const { movements, arrive } = start([planned(bench), planned(press)]);
    const typed = movements.map((movement, index) =>
      index
        ? movement
        : { ...movement, sets: [{ ...movement.sets[0], reps: 5 }, movement.sets[1]] },
    );
    expect(rows(arrive(typed, [newest]))).toEqual(['-x5 -x-', '50x10 50x9']);
  });

  it('leaves a ticked, completed or swapped exercise, or one with a set added, alone', () => {
    const { movements, arrive } = start([planned(bench)]);
    const [movement] = movements;
    for (const current of [
      { ...movement, sets: movement.sets.map((set) => ({ ...set, completed: true })) },
      { ...movement, isComplete: true },
      { ...movement, exercise: press },
      { ...movement, sets: [...movement.sets, { ...movement.sets[0], key: 'added' }] },
    ])
      expect(arrive([current], [newest])[0]).toBe(current);
  });

  it('keeps notes and machine, which do not change the rows', () => {
    const { movements, arrive } = start([planned(bench)]);
    const [filled] = arrive([{ ...movements[0], notes: 'Pause' }], [newest]);
    expect(filled.notes).toBe('Pause');
    expect(rows([filled])).toEqual(['80x10 80x9']);
  });

  it('leaves the exercise somebody is typing in until it is let go', () => {
    const { movements, arrive } = start([planned(bench), planned(press)]);
    const waiting = arrive(movements, [newest], movements[0].key);
    expect(rows(waiting)).toEqual(['-x- -x-', '50x10 50x9']);
    expect(waiting[0]).toBe(movements[0]);
    expect(rows(arrive(waiting, [newest]))).toEqual(['80x10 80x9', '50x10 50x9']);
  });

  it('gives the same answer when React runs the update twice', () => {
    const { movements, arrive } = start([planned(bench)]);
    expect(rows(arrive(movements, [newest]))).toEqual(['80x10 80x9']);
    expect(rows(arrive(movements, [newest]))).toEqual(['80x10 80x9']);
  });

  it('leaves rows typed back to an earlier suggestion alone', () => {
    const { movements, arrive } = start([asLastTime(bench)], [older]);
    const [filled] = arrive(movements, [newest, older]);
    const typedBack = { ...filled, sets: movements[0].sets.map((set) => ({ ...set })) };
    expect(arrive([typedBack], [newest, older])[0]).toBe(typedBack);
  });

  it('changes nothing when the history says the same, and follows each newer one', () => {
    const { movements, arrive } = start([planned(bench)], [older]);
    expect(arrive(movements, [older])).toBe(movements);
    const once = arrive(movements, [newest, older]);
    expect(arrive(once, [newest, older])).toBe(once);
    const later = workout('2026-10-28', [bench, [[85, 9]]]);
    expect(rows(arrive(once, [later, newest, older]))).toEqual(['85x9 85x9']);
  });
});
