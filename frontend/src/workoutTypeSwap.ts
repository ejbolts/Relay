import { categoryForType } from './plannedDay';
import {
  sessionTemplateFromWorkout,
  type SessionTemplate,
  type SessionTemplateExercise,
} from './trainingSummary';
import type {
  Routine,
  RoutineMovement,
  TrackedWorkout,
  WorkoutCategory,
  WorkoutType,
} from './types';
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

/** The exercise categories each built-in type trains, for a type with nothing planned or logged. */
const TYPE_CATEGORIES: Partial<Record<string, WorkoutCategory[]>> = {
  push: ['push'],
  pull: ['pull'],
  lower: ['lower'],
  upper: ['push', 'pull', 'upper'],
  full_body: ['lower', 'push', 'pull', 'full_body', 'upper'],
  cardio: ['cardio'],
};
const LOGGED_EXERCISE_LIMIT = 6;

/**
 * A stand-in for a built-in type never planned or trained under its own name: the exercises
 * logged most recently that fit it, taking turns between the areas it trains. Null for Other, a
 * custom type or an account with nothing suitable.
 */
export function loggedExercisesTemplate(
  type: WorkoutType,
  workouts: TrackedWorkout[],
  today: string,
  weightUnit: WeightUnit,
): SessionTemplate | null {
  const categories = type.is_custom ? undefined : TYPE_CATEGORIES[type.id];
  if (!categories) return null;
  const seen = new Set<string>();
  const groups = new Map(categories.map((key) => [key, [] as SessionTemplateExercise[]]));
  let source: TrackedWorkout | null = null;
  const newestFirst = workouts
    .filter((workout) => workout.workout_date <= today)
    .sort(
      (left, right) =>
        right.workout_date.localeCompare(left.workout_date) ||
        right.created_at.localeCompare(left.created_at),
    );
  for (const workout of newestFirst) {
    for (const item of sessionTemplateFromWorkout(workout, weightUnit).exercises) {
      const group = groups.get(item.exercise.category);
      if (!group || !item.topSet || seen.has(item.exercise.id)) continue;
      seen.add(item.exercise.id);
      // A pick from several workouts, not a session: none of their supersets.
      group.push({ ...item, supersetGroup: null });
      source ??= workout;
    }
  }
  if (!source) return null;
  // One cardio machine is a session; strength types get a session's worth of exercises.
  const limit = type.id === 'cardio' ? 1 : LOGGED_EXERCISE_LIMIT;
  const longest = Math.max(...[...groups.values()].map((group) => group.length));
  const exercises = Array.from({ length: longest }, (_, turn) =>
    [...groups.values()].flatMap((group) => group[turn] ?? []),
  )
    .flat()
    .slice(0, limit);
  return { category: categoryForType(type), sourceWorkout: source, exercises };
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
 * them all and nothing else. Without a template the unlogged exercises make way for a fresh
 * start. An exercise with a completed set is never touched.
 */
export function workoutTypeSwap(
  movements: WorkoutDraftMovement[],
  template: SessionTemplate | null,
): WorkoutTypeSwap | null {
  const exercises = template?.exercises ?? [];
  const planned = exercises.map((item) => item.exercise.id);
  const here = new Set(movements.map((movement) => movement.exercise.id));
  const added = exercises.filter((item) => !here.has(item.exercise.id));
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

/** The question a type change asks, in the words both apps show. */
export interface WorkoutTypeOffer {
  swap: WorkoutTypeSwap;
  title: string;
  /** Where the exercises come from, or why there are none, when that isn't obvious. */
  note: string | null;
  lines: { label: string; text: string }[];
  confirmLabel: string;
  keepLabel: string;
  /** The toast after it is accepted, beside Undo. */
  doneMessage: string;
}

/**
 * What to say after a live workout changes type. Every change that could alter the exercises asks
 * first, whether or not the type has exercises of its own. When there is nothing to add or remove
 * there is no question, only a `message` saying why, or neither for a workout still empty.
 */
export function workoutTypeChange({
  type,
  movements,
  workouts,
  today,
  weightUnit,
  ...plans
}: Parameters<typeof workoutTypeTemplate>[0] & { movements: WorkoutDraftMovement[] }): {
  offer: WorkoutTypeOffer | null;
  message: string | null;
} {
  const own = workoutTypeTemplate({ type, workouts, today, weightUnit, ...plans });
  const template = own?.exercises.length
    ? own
    : loggedExercisesTemplate(type, workouts, today, weightUnit);
  const swap = workoutTypeSwap(movements, template);
  const { name } = type;
  if (!swap) {
    if (!movements.length) return { offer: null, message: null };
    return {
      offer: null,
      message: template
        ? `This workout already has your ${name} exercises`
        : `No ${name} exercises to add. Your logged exercises stay.`,
    };
  }
  const shared = { swap, lines: workoutTypeSwapLines(swap) };
  if (!template)
    return {
      message: null,
      offer: {
        ...shared,
        title: `Clear exercises for ${name}?`,
        note: `There are no ${name} exercises to bring in yet. Clear the ones you haven’t logged and add your own, or keep them.`,
        confirmLabel: 'Clear exercises',
        keepLabel: 'Keep current',
        doneMessage: `Cleared for ${name}`,
      },
    };
  const note = template === own ? null : `Based on ${name} exercises you’ve logged before.`;
  return {
    message: null,
    offer: movements.length
      ? {
          ...shared,
          note,
          title: `Switch to your ${name} exercises?`,
          confirmLabel: 'Switch exercises',
          keepLabel: 'Keep current',
          doneMessage: `Swapped to your ${name} exercises`,
        }
      : {
          ...shared,
          note,
          title: `Add your ${name} exercises?`,
          confirmLabel: 'Add exercises',
          keepLabel: 'Start empty',
          doneMessage: `Added your ${name} exercises`,
        },
  };
}
