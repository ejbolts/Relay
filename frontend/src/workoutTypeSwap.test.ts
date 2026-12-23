import { describe, expect, it } from 'vitest';
import type { Exercise, Routine, RoutineMovement, TrackedWorkout, WorkoutType } from './types';
import {
  applyWorkoutTypeSwap,
  workoutTypeSwap,
  workoutTypeSwapLines,
  workoutTypeTemplate,
} from './workoutTypeSwap';
import type { WorkoutDraftMovement } from './workoutMovements';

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

  it('ends a superset that loses its partner', () => {
    const movements = [row('row', 1, 'pair'), row('bench', 0, 'pair')];
    const swap = workoutTypeSwap(movements, plan)!;
    const next = applyWorkoutTypeSwap(movements, swap, [row('curl'), row('pushdown')]);
    expect(next.every((movement) => movement.supersetKey === null)).toBe(true);
  });

  it('asks nothing when the workout is empty, already matches or the type has no exercises', () => {
    expect(workoutTypeSwap([], plan)).toBeNull();
    expect(workoutTypeSwap([row('bench')], null)).toBeNull();
    expect(workoutTypeSwap([row('bench', 2), row('pushdown'), row('curl')], plan)).toBeNull();
  });
});
