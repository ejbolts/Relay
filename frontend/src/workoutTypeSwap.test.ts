import { describe, expect, it } from 'vitest';
import type { Exercise, Routine, RoutineMovement, TrackedWorkout, WorkoutType } from './types';
import {
  applyWorkoutTypeSwap,
  workoutTypeChange,
  workoutTypeSwap,
  workoutTypeSwapLines,
  workoutTypeTemplate,
} from './workoutTypeSwap';
import type { WorkoutDraftMovement } from './workoutMovements';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

const exercise = (id: string): Exercise =>
  ({ id, name: id, category: 'other', kind: 'strength', muscle_group: 'Biceps' }) as Exercise;
const planned = (id: string): RoutineMovement =>
  ({
    exercise_id: id,
    exercise: exercise(id),
    sets: [{ target_reps: 10 }],
  }) as unknown as RoutineMovement;
const row = (id: string, done = 0, supersetKey: string | null = null): WorkoutDraftMovement =>
  ({
    key: `row-${id}`,
    exercise: exercise(id),
    notes: '',
    supersetKey,
    sets: [0, 1, 2].map((index) => ({ key: `${id}-${index}`, completed: index < done })),
  }) as unknown as WorkoutDraftMovement;
const arms = { id: 'arms', name: 'Arms', is_custom: true, archived: false } as WorkoutType;
const lastArms = {
  id: 'w1',
  name: 'Arms',
  category: 'other',
  workout_type_id: 'arms',
  workout_date: '2026-12-01',
  movements: [
    { exercise: exercise('hammer-curl'), sets: [{ completed: true, reps: 10, weight_kg: 14 }] },
  ],
} as unknown as TrackedWorkout;
const routine = {
  id: 'r1',
  days: [
    { workout_type_id: 'upper', workout_type: null, movements: [planned('bench')] },
    { workout_type_id: 'arms', workout_type: null, movements: [] },
    { workout_type_id: 'arms', workout_type: null, movements: [planned('curl')] },
  ],
} as unknown as Routine;

const template = (options: Partial<Parameters<typeof workoutTypeTemplate>[0]> = {}) =>
  workoutTypeTemplate({
    type: arms,
    routine: null,
    workouts: [],
    savedExercises: {},
    today: '2026-12-23',
    weightUnit: 'kg',
    ...options,
  });
const ids = (items: { exercise: Exercise }[]) => items.map((item) => item.exercise.id);

describe('the exercises a new type brings', () => {
  it('uses the split’s day for it, then its saved exercises, then its last session', () => {
    const savedExercises = { arms: [planned('pushdown')] };
    const all = { routine, workouts: [lastArms], savedExercises };
    expect(ids(template(all)!.exercises)).toEqual(['curl']);
    expect(ids(template({ ...all, routine: null })!.exercises)).toEqual(['pushdown']);
    expect(ids(template({ workouts: [lastArms] })!.exercises)).toEqual(['hammer-curl']);
    expect(template()).toBeNull();
  });
});

describe('swapping them in', () => {
  const plan = template({ savedExercises: { arms: [planned('curl'), planned('pushdown')] } });

  it('keeps logged exercises, drops the rest and adds the new type’s in order', () => {
    const movements = [row('row', 1), row('bench'), row('pushdown')];
    const swap = workoutTypeSwap(movements, plan)!;
    expect(ids(swap.kept)).toEqual(['row']);
    expect(ids(swap.removed)).toEqual(['bench']);
    expect(ids(swap.added)).toEqual(['curl']);
    expect(workoutTypeSwapLines(swap)).toEqual([
      { label: 'Adds', text: 'curl' },
      { label: 'Keeps (already logged)', text: 'row' },
      { label: 'Removes', text: 'bench' },
    ]);
    const next = applyWorkoutTypeSwap(movements, swap, [row('curl')]);
    expect(ids(next)).toEqual(['row', 'curl', 'pushdown']);
    // The row already in the workout is the same one, with its sets.
    expect(next[2]).toBe(movements[2]);
    expect(next[0]).toBe(movements[0]);
  });

  it('keeps a set logged, and an exercise added, after the question was asked', () => {
    const movements = [row('bench'), row('dips')];
    const swap = workoutTypeSwap(movements, plan)!;
    const later = [row('bench', 1), row('dips'), row('face-pull')];
    expect(ids(applyWorkoutTypeSwap(later, swap, [row('curl'), row('pushdown')]))).toEqual([
      'bench',
      'curl',
      'pushdown',
      'face-pull',
    ]);
  });

  it('does not bring in an exercise added after the question was asked', () => {
    const movements = [row('bench')];
    const swap = workoutTypeSwap(movements, plan)!;
    const added = row('curl', 1);
    const next = applyWorkoutTypeSwap([...movements, added], swap, [
      { ...row('curl'), key: 'draft-curl' },
      row('pushdown'),
    ]);
    expect(ids(next)).toEqual(['curl', 'pushdown']);
    expect(next[0]).toBe(added);
  });

  it('ends a superset that loses its partner', () => {
    const movements = [row('row', 1, 'pair'), row('bench', 0, 'pair')];
    const swap = workoutTypeSwap(movements, plan)!;
    const next = applyWorkoutTypeSwap(movements, swap, [row('curl'), row('pushdown')]);
    expect(next.every((movement) => movement.supersetKey === null)).toBe(true);
  });

  it('changes nothing when the workout already matches', () => {
    expect(workoutTypeSwap([row('bench', 2), row('pushdown'), row('curl')], plan)).toBeNull();
    expect(workoutTypeSwap([row('bench', 2)], null)).toBeNull();
    expect(workoutTypeSwap([], null)).toBeNull();
  });
});

describe('the question after a type change', () => {
  const library = {
    bench: 'push',
    dips: 'push',
    row: 'pull',
    curl: 'pull',
    squat: 'lower',
    'leg-curl': 'lower',
    crunch: 'full_body',
    bike: 'cardio',
  } as const;
  const logged = (id: keyof typeof library) => ({
    exercise: {
      ...exercise(id),
      category: library[id],
      kind: library[id] === 'cardio' ? 'cardio' : 'strength',
    },
    order_index: 0,
    sets: [
      library[id] === 'cardio'
        ? { completed: true, set_type: 'normal', duration_seconds: 600 }
        : { completed: true, set_type: 'normal', reps: 8, weight_kg: 60 },
    ],
  });
  const session = (
    date: string,
    type: Pick<TrackedWorkout, 'category'> & { workout_type_id?: string },
    items: (keyof typeof library)[],
  ) =>
    ({
      id: date,
      name: '',
      workout_type_id: null,
      workout_date: date,
      created_at: `${date}T10:00:00Z`,
      movements: items.map((id, index) => ({ ...logged(id), order_index: index })),
      ...type,
    }) as unknown as TrackedWorkout;
  // Trained as Upper and Lower only: Push, Pull, Full body and Cardio have no session of their own.
  const workouts = [
    session('2026-12-20', { category: 'upper' }, ['bench', 'row', 'curl']),
    session('2026-12-18', { category: 'lower' }, ['squat', 'leg-curl', 'bike']),
    session('2026-12-10', { category: 'upper' }, ['dips', 'row', 'crunch']),
  ];
  const custom = (id: string, name: string) =>
    ({ id, name, is_custom: true, archived: false }) as WorkoutType;
  const stretching = custom('stretching', 'Stretching');
  const types = [...DEFAULT_WORKOUT_TYPES, arms, stretching];
  const change = (
    type: WorkoutType,
    movements: WorkoutDraftMovement[],
    options: Partial<Parameters<typeof workoutTypeChange>[0]> = {},
  ) =>
    workoutTypeChange({
      type,
      movements,
      routine: null,
      workouts,
      savedExercises: { arms: [planned('curl'), planned('pushdown')] },
      today: '2026-12-23',
      weightUnit: 'kg',
      ...options,
    });
  const typeNamed = (id: string) => types.find((type) => type.id === id)!;

  it('asks for every type, whatever type the workout holds', () => {
    for (const from of types)
      for (const to of types) {
        if (from === to) continue;
        // The workout as switching to `from` would leave it, or one plain exercise.
        const had = change(from, [row('plank')]).offer!;
        const movements = applyWorkoutTypeSwap(
          [row('plank')],
          had.swap,
          had.swap.added.map((item) => row(item.exercise.id)),
        );
        const held = movements.length ? movements : [row('plank')];
        const { offer, message } = change(to, held);
        expect(offer, `${from.name} to ${to.name}`).not.toBeNull();
        expect(message).toBeNull();
        expect(offer!.title).toContain(to.name);
        expect(offer!.lines.length).toBeGreaterThan(0);
      }
  });

  it('brings in logged exercises that fit a type never trained by name', () => {
    const added = (id: string) => ids(change(typeNamed(id), [row('plank')]).offer!.swap.added);
    expect(added('push')).toEqual(['bench', 'dips']);
    expect(added('pull')).toEqual(['row', 'curl']);
    expect(added('cardio')).toEqual(['bike']);
    // Full body takes turns between areas, newest first.
    expect(added('full_body')).toEqual(['squat', 'bench', 'row', 'crunch', 'leg-curl', 'dips']);
    const offer = change(typeNamed('push'), [row('plank')]).offer!;
    expect(offer.title).toBe('Switch to your Push exercises?');
    expect(offer.note).toBe('Based on Push exercises you’ve logged before.');
    // A type's own last session needs no explaining.
    expect(change(typeNamed('upper'), [row('plank')]).offer!.note).toBeNull();
    // A workout dated in the past looks no further ahead.
    expect(
      ids(change(typeNamed('push'), [row('plank')], { today: '2026-12-15' }).offer!.swap.added),
    ).toEqual(['dips']);
  });

  it('names the supersets of its own last session, and none for a pick from several', () => {
    const grouped = workouts.map((workout) => ({
      ...workout,
      movements: workout.movements.map((item) => ({ ...item, superset_group_id: workout.id })),
    }));
    const groups = (id: string) =>
      change(typeNamed(id), [row('plank')], { workouts: grouped }).offer!.swap.added.map(
        (item) => item.supersetGroup,
      );
    expect(groups('upper')).toEqual(['2026-12-20', '2026-12-20', '2026-12-20']);
    expect(groups('full_body')).toEqual([null, null, null, null, null, null]);
  });

  it('offers a fresh start when there is nothing to bring in', () => {
    const { offer } = change(stretching, [row('bench', 1), row('squat')]);
    expect(offer).toMatchObject({
      title: 'Clear exercises for Stretching?',
      confirmLabel: 'Clear exercises',
      lines: [
        { label: 'Keeps (already logged)', text: 'bench' },
        { label: 'Removes', text: 'squat' },
      ],
    });
    expect(offer!.note).toContain('no Stretching exercises to bring in yet');
    expect(ids(applyWorkoutTypeSwap([row('bench', 1), row('squat')], offer!.swap, []))).toEqual([
      'bench',
    ]);
    // A new account has nothing logged for the built-in types either.
    expect(change(typeNamed('push'), [row('squat')], { workouts: [] }).offer!.title).toBe(
      'Clear exercises for Push?',
    );
  });

  it('offers to fill a workout still empty', () => {
    expect(change(arms, []).offer).toMatchObject({
      title: 'Add your Arms exercises?',
      confirmLabel: 'Add exercises',
      keepLabel: 'Start empty',
      lines: [{ label: 'Adds', text: 'curl, pushdown' }],
    });
    expect(change(stretching, [])).toEqual({ offer: null, message: null });
  });

  it('says so when there is nothing to change', () => {
    expect(change(arms, [row('curl'), row('pushdown')])).toEqual({
      offer: null,
      message: 'This workout already has your Arms exercises',
    });
    expect(change(stretching, [row('bench', 1)])).toEqual({
      offer: null,
      message: 'No Stretching exercises to add. Your logged exercises stay.',
    });
  });
});
