import { expect, it } from 'vitest';
import { savedExerciseChange } from './savedExercise';
import type { Exercise, TrackedWorkout } from './types';

const exercise = (id: string, name = id) => ({ id, name }) as Exercise;
const workout = (id: string, ...exercises: Exercise[]) =>
  ({
    id,
    movements: exercises.map((item) => ({ id: `${id}-${item.id}`, exercise: item, sets: [] })),
  }) as unknown as TrackedWorkout;
const names = (workouts: TrackedWorkout[]) =>
  workouts.map((item) => item.movements.map((movement) => movement.exercise.name));

it('puts a merged exercise’s sets under the one it was merged into', () => {
  const change = savedExerciseChange(exercise('press', 'Chest press'), 'old-press');
  expect(
    change
      .exercises([exercise('old-press'), exercise('press'), exercise('squat')])
      .map((item) => item.name),
  ).toEqual(['Chest press', 'squat']);
  const untouched = workout('two', exercise('squat'));
  const workouts = change.workouts([
    workout('one', exercise('squat'), exercise('old-press')),
    untouched,
    workout('three', exercise('press')),
  ]);
  expect(names(workouts)).toEqual([['squat', 'Chest press'], ['squat'], ['Chest press']]);
  expect(workouts[0].movements[1].id).toBe('one-old-press');
  expect(workouts[1]).toBe(untouched);
});

it('changes only the edited exercise, and never adds one the list does not have', () => {
  const change = savedExerciseChange(exercise('press', 'Chest press'));
  expect(change.exercises([exercise('press'), exercise('squat')]).map((item) => item.name)).toEqual(
    ['Chest press', 'squat'],
  );
  expect(change.exercises([exercise('squat')])).toEqual([exercise('squat')]);
});
