import { cleanExerciseText, exerciseEditCredits } from './exerciseEdit';
import type { ExerciseMachineChoices } from './exerciseMachineChoices';
import { withMachinePins } from './setMachines';
import type {
  Exercise,
  ExerciseCreateInput,
  ExerciseKind,
  MachineSetting,
  WorkoutSetInput,
} from './types';
import type { ActiveWorkoutDraft, StoredDraftMovement } from './workoutDraft';
import { exerciseLookup, machineSelection } from './workoutMovements';

// A workout on this device can hold an exercise the server no longer has: the import that made it
// was undone on another device before the workout was ever sent. These rules bring the exercise
// back, or swap in another, without touching what was logged. Plain functions with no React or
// browser APIs.

/** What it takes to make a workout's exercise again, kept with it in the draft. */
export type StoredExercise = ExerciseCreateInput & {
  /** The exercise described. An older release can swap the exercise and leave this behind. */
  id: string;
};

export function storedExercise(exercise: Exercise): StoredExercise {
  const strength = exercise.kind !== 'cardio' && exercise.category !== 'cardio';
  const credits = strength ? exerciseEditCredits(exercise) : [];
  return {
    id: exercise.id,
    name: exercise.name,
    category: exercise.category,
    kind: exercise.kind,
    muscle_group: exercise.muscle_group,
    equipment: exercise.equipment,
    ...(credits.length > 0 && { muscle_set_credits: credits }),
  };
}

/** The movement's exercise as it was stored, or null: older drafts have none. */
export function storedExerciseOf(movement: StoredDraftMovement): StoredExercise | null {
  const stored = movement.exercise;
  return stored?.id === movement.exerciseId && typeof stored.name === 'string' ? stored : null;
}

/** The movements whose exercise is not in the list, not even merged into another. */
export function missingMovements(
  movements: StoredDraftMovement[],
  exercises: Exercise[],
): StoredDraftMovement[] {
  const known = exerciseLookup(exercises);
  return movements.filter((movement) => !known.has(movement.exerciseId));
}

/** The kind of exercise the movement's sets were logged for; null when nothing says. */
export function movementKind(movement: StoredDraftMovement): ExerciseKind | null {
  const stored = storedExerciseOf(movement);
  if (stored) return stored.kind;
  if (movement.sets.some((set) => set.reps != null || set.weight_kg != null)) return 'strength';
  if (movement.sets.some((set) => set.duration_seconds != null || set.distance_km != null))
    return 'cardio';
  return null;
}

const nameKey = (name: string) => cleanExerciseText(name).toLowerCase();

function sameExercise(wanted: StoredExercise, exercises: Exercise[]): Exercise | undefined {
  return exercises.find(
    (exercise) => exercise.kind === wanted.kind && nameKey(exercise.name) === nameKey(wanted.name),
  );
}

export interface FoundExercises {
  /** The server's exercises now, with any made again. */
  exercises: Exercise[];
  /** The exercise to use for each missing one, by the missing one's id. */
  replacements: Map<string, Exercise>;
  /** Why an exercise could not be made again. */
  error: unknown;
}

/**
 * Finds the account's exercise of the same name for each missing one, or makes it again. Safe to
 * repeat: the server refuses a second exercise of the same name, so another tab, a lost answer or
 * a reload halfway ends with the one that was made. `list` must read the server, never a saved
 * copy. An exercise the draft doesn't describe is left missing.
 */
export async function findMissingExercises(
  movements: StoredDraftMovement[],
  server: {
    list: () => Promise<Exercise[]>;
    create: (input: ExerciseCreateInput) => Promise<Exercise>;
  },
): Promise<FoundExercises> {
  let exercises = await server.list();
  const replacements = new Map<string, Exercise>();
  let error: unknown = null;
  // A workout can't hold the same exercise twice.
  const known = exerciseLookup(exercises);
  const used = new Set(movements.map((movement) => known.get(movement.exerciseId)?.id));
  for (const movement of missingMovements(movements, exercises)) {
    const wanted = storedExerciseOf(movement);
    if (!wanted || replacements.has(wanted.id)) continue;
    let found = sameExercise(wanted, exercises);
    if (!found) {
      try {
        found = await server.create({
          name: wanted.name,
          category: wanted.category,
          kind: wanted.kind,
          muscle_group: wanted.muscle_group,
          equipment: wanted.equipment,
          muscle_set_credits: wanted.muscle_set_credits,
        });
        exercises = [...exercises, found];
      } catch (reason) {
        // Another tab, or an attempt whose answer was lost, may have made it.
        exercises = await server.list();
        found = sameExercise(wanted, exercises);
        if (!found) error = reason;
      }
    }
    if (!found || used.has(found.id)) continue;
    used.add(found.id);
    replacements.set(wanted.id, found);
  }
  return { exercises, replacements, error };
}

/**
 * The workout with exercises replaced, by the id they are stored under. Sets, notes, order,
 * supersets and rests stay as they are; photos of the old exercise's machines go, as they do in a
 * swap. `picked` is the machine choice when the member chose the exercise, whose machine settings
 * then no longer apply either. A finished workout's waiting save changes with it.
 */
export function withReplacedExercises<T extends ActiveWorkoutDraft>(
  draft: T,
  replacements: ReadonlyMap<string, Exercise>,
  picked?: ExerciseMachineChoices,
): T {
  const machinesFor = (exercise: Exercise) =>
    picked ? machineSelection(exercise.id, picked).machinePhotoIds : [];
  const settingsOf = (settings: MachineSetting[] | undefined, photoIds: string[]) =>
    picked || photoIds.length ? undefined : settings;
  const setsFor = <S extends WorkoutSetInput>(sets: S[], exercise: Exercise) =>
    withMachinePins(sets, machinesFor(exercise));
  const { pendingSave } = draft;
  return {
    ...draft,
    movements: draft.movements.map((movement) => {
      const exercise = replacements.get(movement.exerciseId);
      return exercise
        ? {
            ...movement,
            exerciseId: exercise.id,
            exercise: storedExercise(exercise),
            machinePhotoIds: machinesFor(exercise),
            machineSettings: settingsOf(movement.machineSettings, movement.machinePhotoIds),
            sets: setsFor(movement.sets, exercise),
          }
        : movement;
    }),
    ...(pendingSave && {
      pendingSave: {
        ...pendingSave,
        payload: {
          ...pendingSave.payload,
          movements: pendingSave.payload.movements.map((movement) => {
            const exercise = replacements.get(movement.exercise_id);
            return exercise
              ? {
                  ...movement,
                  exercise_id: exercise.id,
                  machine_photo_ids: machinesFor(exercise),
                  machine_settings: settingsOf(
                    movement.machine_settings,
                    movement.machine_photo_ids,
                  ),
                  sets: setsFor(movement.sets, exercise),
                }
              : movement;
          }),
        },
      },
    }),
  };
}
