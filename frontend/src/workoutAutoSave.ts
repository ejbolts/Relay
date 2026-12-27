import { hasExtraReps } from './extraReps';
import type { ExerciseKind, WorkoutSetInput } from './types';

type DraftSetForAutoSave = WorkoutSetInput & { fromPrevious?: boolean };

/**
 * Editing rest, notes or set type does not turn copied performance into a performed set, nor does
 * an update that puts the copied values back and says so with `fromPrevious`.
 */
export function workoutSetAfterEdit<T extends DraftSetForAutoSave>(set: T, update: Partial<T>): T {
  const performanceFields: (keyof WorkoutSetInput)[] = [
    'completed',
    'reps',
    'partial_reps',
    'assisted_reps',
    'weight_kg',
    'bodyweight_kg',
    'percentile',
    'duration_seconds',
    'distance_km',
    'calories_kcal',
    'average_heart_rate_bpm',
    'incline_percent',
    'steps_per_minute',
    'speed_kph',
  ];
  const enteredPerformance =
    update.fromPrevious === undefined &&
    performanceFields.some((field) => update[field] !== undefined);
  return { ...set, ...update, ...(enteredPerformance && { fromPrevious: false }) };
}

export function isWorkoutSetAutoSavable(kind: ExerciseKind, set: DraftSetForAutoSave): boolean {
  if (set.completed) return true;
  // Values copied from history are a plan until the user logs or edits the set.
  if (set.fromPrevious) return false;

  if (kind === 'cardio') {
    return (
      set.duration_seconds != null ||
      set.distance_km != null ||
      set.calories_kcal != null ||
      set.average_heart_rate_bpm != null ||
      set.incline_percent != null ||
      set.steps_per_minute != null ||
      set.speed_kph != null
    );
  }

  return (
    set.reps != null ||
    set.weight_kg != null ||
    set.bodyweight_kg != null ||
    set.percentile != null ||
    hasExtraReps(set)
  );
}

/** Whether a set was logged, for stored drafts whose exercise kind cannot be resolved. */
export function isStoredSetLogged(set: DraftSetForAutoSave): boolean {
  return isWorkoutSetAutoSavable('strength', set) || isWorkoutSetAutoSavable('cardio', set);
}

export function workoutSetForAutoSave(
  kind: ExerciseKind,
  set: DraftSetForAutoSave,
): DraftSetForAutoSave {
  return isWorkoutSetAutoSavable(kind, set) ? { ...set, completed: true } : set;
}

/** Sets a workout has logged, ticked or entered by hand, which an inactive workout would save. */
export function loggedSetCount(
  movements: { exercise: { kind: ExerciseKind }; sets: DraftSetForAutoSave[] }[],
): number {
  return movements.reduce(
    (total, movement) =>
      total +
      movement.sets.filter((item) => isWorkoutSetAutoSavable(movement.exercise.kind, item)).length,
    0,
  );
}
