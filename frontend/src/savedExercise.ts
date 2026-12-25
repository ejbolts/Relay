import type { Exercise, TrackedWorkout } from './types';

/** The changes that put a saved exercise into lists read before it was saved. */
export interface SavedExerciseChange {
  exercises: (current: Exercise[]) => Exercise[];
  workouts: (current: TrackedWorkout[]) => TrackedWorkout[];
}

/**
 * `exercise` as the server saved it, in the exercise list and in the workouts it was logged in.
 * `mergedId` is the exercise merged into it, which its sets now belong to.
 */
export function savedExerciseChange(exercise: Exercise, mergedId?: string): SavedExerciseChange {
  const replaced = (item: Exercise) => item.id === exercise.id || item.id === mergedId;
  return {
    exercises: (current) =>
      current
        .filter((item) => item.id !== mergedId)
        .map((item) => (item.id === exercise.id ? exercise : item)),
    workouts: (current) =>
      current.map((workout) =>
        workout.movements.some((movement) => replaced(movement.exercise))
          ? {
              ...workout,
              movements: workout.movements.map((movement) =>
                replaced(movement.exercise) ? { ...movement, exercise } : movement,
              ),
            }
          : workout,
      ),
  };
}
