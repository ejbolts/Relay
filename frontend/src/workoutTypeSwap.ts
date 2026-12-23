import { categoryForType } from './plannedDay';
import type { SessionTemplate, SessionTemplateExercise } from './trainingSummary';
import type { Routine, RoutineMovement, TrackedWorkout, WorkoutType } from './types';
import { splitDayTemplate } from './upNextSession';
import type { WeightUnit } from './weightUnits';
import type { WorkoutDraftMovement } from './workoutMovements';

// Changing a live workout's type part-way through. Plain functions with no React or browser APIs:
// the web logger and the native app (mobile/) both use them.

/**
 * The exercises a workout of this type would start with: the split's day for it, then the ones
 * saved to the type, then its last session. Null when there is nothing to bring in.
 */
export function workoutTypeTemplate({
  type,
  routine,
  workouts,
  savedExercises,
  today,
  weightUnit,
}: {
  type: WorkoutType;
  /** The active split's plan, when it has one. */
  routine: Routine | null | undefined;
  workouts: TrackedWorkout[];
  savedExercises: Record<string, RoutineMovement[]>;
  today: string;
  weightUnit: WeightUnit;
}): SessionTemplate | null {
  const day = routine?.days.find(
    (item) => item.workout_type_id === type.id && item.movements.length > 0,
  );
  return splitDayTemplate({
    routineDay: day && (day.workout_type ? day : { ...day, workout_type: type }),
    type,
    category: categoryForType(type),
    name: `${type.name} workout`,
    workouts,
    savedExercises,
    today,
    weightUnit,
  });
}

export interface WorkoutTypeSwap {
  /** Logged exercises, which always stay as they are. */
  kept: WorkoutDraftMovement[];
  /** Exercises with nothing logged that the new type doesn't use. */
  removed: WorkoutDraftMovement[];
  /** The new type's exercises that the workout doesn't have yet. */
  added: SessionTemplateExercise[];
  /** The new type's exercises in order, for placing the ones already in the workout. */
  planned: string[];
}

const logged = (movement: WorkoutDraftMovement) => movement.sets.some((set) => set.completed);

/**
 * What swapping the new type's exercises in would change, or null when the workout already holds
 * them all and nothing else. An exercise with a completed set is never touched.
 */
export function workoutTypeSwap(
  movements: WorkoutDraftMovement[],
  template: SessionTemplate | null,
): WorkoutTypeSwap | null {
  if (!movements.length || !template?.exercises.length) return null;
  const planned = template.exercises.map((item) => item.exercise.id);
  const here = new Set(movements.map((movement) => movement.exercise.id));
  const added = template.exercises.filter((item) => !here.has(item.exercise.id));
  const removed = movements.filter(
    (movement) => !logged(movement) && !planned.includes(movement.exercise.id),
  );
  if (!added.length && !removed.length) return null;
  return { kept: movements.filter(logged), removed, added, planned };
}

/**
 * The workout after the swap: logged exercises first, as they were, then the new type's in its
 * order. `drafts` are the rows made from `swap.added`. A superset left with one exercise ends.
 */
export function applyWorkoutTypeSwap(
  movements: WorkoutDraftMovement[],
  swap: WorkoutTypeSwap,
  drafts: WorkoutDraftMovement[],
): WorkoutDraftMovement[] {
  const removed = new Set(swap.removed.map((movement) => movement.key));
  // Work logged or added since the question was asked stays too.
  const stays = movements.filter((movement) => logged(movement) || !removed.has(movement.key));
  const waiting = [...stays.filter((movement) => !logged(movement)), ...drafts];
  const place = (movement: WorkoutDraftMovement) => {
    const index = swap.planned.indexOf(movement.exercise.id);
    return index < 0 ? swap.planned.length : index;
  };
  const next = [
    ...stays.filter(logged),
    ...waiting.sort((first, second) => place(first) - place(second)),
  ];
  const groupSize = (key: string) => next.filter((item) => item.supersetKey === key).length;
  return next.map((movement) =>
    movement.supersetKey && groupSize(movement.supersetKey) < 2
      ? { ...movement, supersetKey: null }
      : movement,
  );
}

const names = (items: { exercise: { name: string } }[]) =>
  items.map((item) => item.exercise.name).join(', ');

/** The question's lines: what comes in, what stays because it is logged, and what goes. */
export function workoutTypeSwapLines(swap: WorkoutTypeSwap): { label: string; text: string }[] {
  return [
    { label: 'Adds', text: names(swap.added) },
    { label: 'Keeps (already logged)', text: names(swap.kept) },
    { label: 'Removes', text: names(swap.removed) },
  ].filter((line) => line.text);
}
