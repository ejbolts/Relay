import { isRepRange } from './repProgression';
import type {
  Exercise,
  MachineSetting,
  RepRange,
  TrackedWorkout,
  WorkoutCardioMetrics,
  WorkoutSetInput,
} from './types';
import type { ExerciseMachineChoices } from './exerciseMachineChoices';
import type { StoredDraftMovement } from './workoutDraft';
import type { SuggestedValues } from './workoutSets';
import { hasUnassignedMachineSets } from './setMachines';
import { reorder } from './utils';
import { dissolveLoneSupersets } from './workoutSupersets';

export type WorkoutDraftSet = WorkoutSetInput & {
  key: string;
  fromPrevious?: boolean;
  /**
   * What the row was suggested when it was made. Logging a set changes the next one only when both
   * were suggested the same (`suggestNextSetFromLoggedSet`). It stays in the draft and is never
   * saved with the workout; rows from older releases have none.
   */
  suggested?: SuggestedValues;
  /**
   * Whether a set still to come shows its rest, for older releases, which hide a suggestion's
   * rest until it is logged. The logger now shows every rest and doesn't read it; it still writes
   * it so a draft synced to an older release looks as it did there.
   */
  restRevealed?: boolean;
  restConfirmed?: boolean;
};

export type WorkoutDraftMovement = {
  key: string;
  exercise: Exercise;
  notes: string;
  machinePhotoIds: string[];
  machinePhotosInitialized: boolean;
  machineSettings?: MachineSetting[];
  supersetKey: string | null;
  isComplete: boolean;
  /** Target reps from the plan this exercise came from. */
  repRange?: RepRange;
  /** See `StoredDraftMovement`; the logger shows and changes nothing of it. */
  cardioMetrics?: WorkoutCardioMetrics;
  sets: WorkoutDraftSet[];
};

/**
 * Restore a draft only when every exercise is available; never return a partial workout. Two
 * phones, or a partner training together, can leave one exercise of a superset: that ends it.
 */
export function restoreWorkoutDraftMovements(
  stored: StoredDraftMovement[],
  exercises: Exercise[],
): WorkoutDraftMovement[] | null {
  const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  for (const exercise of exercises) {
    for (const id of exercise.merged_from_ids ?? []) exerciseById.set(id, exercise);
  }
  if (stored.some((movement) => !exerciseById.has(movement.exerciseId))) return null;
  return dissolveLoneSupersets(stored).map((movement) => ({
    key: movement.key,
    exercise: exerciseById.get(movement.exerciseId)!,
    notes: movement.notes,
    machinePhotoIds: movement.machinePhotoIds,
    machinePhotosInitialized: true,
    machineSettings: movement.machineSettings,
    supersetKey: movement.supersetKey,
    isComplete:
      Boolean(movement.isComplete) &&
      movement.sets.every((set) => set.completed) &&
      !hasUnassignedMachineSets(movement.machinePhotoIds, movement.sets),
    ...(isRepRange(movement.repRange) && { repRange: movement.repRange }),
    ...(movement.cardioMetrics && { cardioMetrics: movement.cardioMetrics }),
    sets: movement.sets,
  }));
}

/**
 * The workout's exercises with one moved into another's place, as the reorder sheet drops it:
 * the exercises between them shift up or down one. An unknown key leaves the order as it is.
 */
export function moveMovementTo<T extends { key: string }>(
  movements: T[],
  movementKey: string,
  targetKey: string,
): T[] {
  const from = movements.findIndex((movement) => movement.key === movementKey);
  const to = movements.findIndex((movement) => movement.key === targetKey);
  return from < 0 || to < 0 ? movements : reorder(movements, from, to);
}

export function replaceMovementExercise(
  movements: WorkoutDraftMovement[],
  movementKey: string,
  exercise: Exercise,
): WorkoutDraftMovement[] {
  return movements.map((movement) =>
    movement.key === movementKey
      ? {
          ...movement,
          exercise,
          machinePhotoIds: [],
          machinePhotosInitialized: false,
          machineSettings: undefined,
          sets: movement.sets.map((set) => ({ ...set, machine_photo_id: null })),
          isComplete: false,
        }
      : movement,
  );
}

/**
 * The machine for a movement added from the exercise picker. A picked machine, or the baseline
 * exercise (`null`), is final; without a choice the logger restores the last-used machine.
 */
export function machineSelection(
  exerciseId: string,
  choices: ExerciseMachineChoices,
): Pick<WorkoutDraftMovement, 'machinePhotoIds' | 'machinePhotosInitialized' | 'machineSettings'> {
  if (!Object.hasOwn(choices, exerciseId)) {
    return { machinePhotoIds: [], machinePhotosInitialized: false, machineSettings: undefined };
  }
  const machineId = choices[exerciseId];
  return {
    machinePhotoIds: machineId ? [machineId] : [],
    machinePhotosInitialized: true,
    machineSettings: undefined,
  };
}

/**
 * A saved workout's exercises and sets as editable rows, for editing it or resuming it. Every
 * saved field is carried, so a save sends back everything it loaded. `newKey` makes row keys
 * (crypto.randomUUID on the web).
 */
export function savedWorkoutMovements(
  workout: TrackedWorkout,
  newKey: () => string,
): WorkoutDraftMovement[] {
  return workout.movements.map((movement) => ({
    key: newKey(),
    exercise: movement.exercise,
    notes: movement.notes ?? '',
    machinePhotoIds: movement.machine_photos.map((photo) => photo.id),
    machinePhotosInitialized: true,
    machineSettings: movement.machine_settings ?? [],
    supersetKey: movement.superset_group_id,
    isComplete: false,
    sets: movement.sets.map((item) => ({
      key: newKey(),
      reps: item.reps,
      partial_reps: item.partial_reps ?? null,
      assisted_reps: item.assisted_reps ?? null,
      machine_photo_id: item.machine_photo_id,
      weight_kg: item.weight_kg,
      rpe: item.rpe,
      rest_seconds: item.rest_seconds,
      duration_seconds: item.duration_seconds,
      distance_km: item.distance_km,
      calories_kcal: item.calories_kcal,
      average_heart_rate_bpm: item.average_heart_rate_bpm,
      incline_percent: item.incline_percent,
      steps_per_minute: item.steps_per_minute,
      speed_kph: item.speed_kph,
      bodyweight_kg: item.bodyweight_kg,
      percentile: item.percentile,
      warmup: item.warmup,
      set_type: item.set_type,
      failed: item.failed,
      target_reps: item.target_reps,
      notes: item.notes,
      completed: item.completed,
      // Saved rows have no suggestion provenance. Keep unfinished performance planned
      // when resuming; logging or editing its values will mark it as entered.
      fromPrevious: !item.completed,
    })),
  }));
}
