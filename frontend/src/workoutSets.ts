import { hasExtraReps, withFullRepsCounted } from './extraReps';
import { setKindOf, setKindUpdate } from './setFieldValues';
import type { ExerciseKind, TrackedSet, TrackedWorkout, WorkoutSetInput } from './types';
import { sameWeightKg } from './weightUnits';

/** `defaultRest` is the user's default rest, for a strength set with no rest to copy. */
export function createWorkoutSet(
  kind: ExerciseKind,
  previous?: WorkoutSetInput,
  isFirstSet = previous === undefined,
  defaultRest: number | null = null,
): WorkoutSetInput {
  // A new strength exercise starts with a warm-up. Cardio rows don't show or offer a set type, so a
  // warm-up there would be one nobody can see, left out of records.
  const startsWithWarmup = isFirstSet && kind !== 'cardio';
  // A set flagged only as a warm-up (older records keep set_type "normal") stays a warm-up.
  const setType =
    startsWithWarmup || previous?.warmup ? 'warmup' : (previous?.set_type ?? 'normal');

  return {
    reps: kind === 'strength' ? (previous?.reps ?? null) : null,
    weight_kg: kind === 'strength' ? (previous?.weight_kg ?? null) : null,
    // Effort is logged only when picked; last time's RPE is shown as a hint instead.
    rpe: null,
    rest_seconds: kind === 'strength' ? (previous?.rest_seconds ?? defaultRest) : null,
    duration_seconds: kind === 'cardio' ? (previous?.duration_seconds ?? null) : null,
    distance_km: kind === 'cardio' ? (previous?.distance_km ?? null) : null,
    calories_kcal: kind === 'cardio' ? (previous?.calories_kcal ?? null) : null,
    average_heart_rate_bpm: kind === 'cardio' ? (previous?.average_heart_rate_bpm ?? null) : null,
    incline_percent: kind === 'cardio' ? (previous?.incline_percent ?? null) : null,
    steps_per_minute: kind === 'cardio' ? (previous?.steps_per_minute ?? null) : null,
    speed_kph: kind === 'cardio' ? (previous?.speed_kph ?? null) : null,
    notes: null,
    set_type: setType,
    failed: false,
    target_reps: previous?.target_reps ?? null,
    warmup: setType === 'warmup',
    completed: false,
  };
}

/** The weight and reps a set was suggested when its row was made. */
export type SuggestedValues = Pick<WorkoutSetInput, 'weight_kg' | 'reps'>;

/** A strength set that remembers the weight and reps it starts with as its suggestion. */
export function withSuggestedValues<T extends WorkoutSetInput>(
  kind: ExerciseKind,
  item: T,
): T & { suggested?: SuggestedValues } {
  return kind === 'strength'
    ? { ...item, suggested: { weight_kg: item.weight_kg, reps: item.reps } }
    : item;
}

export function createSuggestedWorkoutSet(
  kind: ExerciseKind,
  previous: WorkoutSetInput,
): WorkoutSetInput & { suggested?: SuggestedValues } {
  return withSuggestedValues(kind, {
    ...createWorkoutSet(kind, previous, false),
    rest_seconds: kind === 'strength' ? previous.rest_seconds : null,
    // Older releases saved the first cardio set as such a hidden warm-up: don't repeat it.
    ...(kind === 'cardio' && setKindUpdate('normal')),
  });
}

const isWorkingKind = (item: WorkoutSetInput) => ['normal', 'failure'].includes(setKindOf(item));

/** Whether two sets started with the same suggestion; a set without one (an older draft) did. */
function suggestedAlike(
  a: { suggested?: SuggestedValues },
  b: { suggested?: SuggestedValues },
  field: keyof SuggestedValues,
): boolean {
  if (!a.suggested || !b.suggested) return true;
  return field === 'weight_kg'
    ? sameWeightKg(a.suggested.weight_kg, b.suggested.weight_kg)
    : a.suggested.reps === b.suggested.reps;
}

/**
 * After a working set is logged, the next set takes its weight and reps while it is still an
 * untouched suggestion from the last workout, so it suggests repeating what was just lifted.
 * Only sets suggested the same weight pass it on, and their reps only when those were the same
 * too: 42.5 kg on the first of three equal sets reaches all three, while a lighter back-off set
 * keeps its own weight and reps, and planned reps of 10, 6 and 6 stay 10, 6 and 6.
 */
export function suggestNextSetFromLoggedSet<
  T extends WorkoutSetInput & { fromPrevious?: boolean; suggested?: SuggestedValues },
>(kind: ExerciseKind, sets: T[], loggedIndex: number): T[] {
  const logged = sets[loggedIndex];
  const next = sets[loggedIndex + 1];
  if (kind !== 'strength' || !logged?.completed || !next?.fromPrevious || next.completed) {
    return sets;
  }
  if (!isWorkingKind(logged) || !isWorkingKind(next)) return sets;
  if (next.machine_photo_id !== logged.machine_photo_id) return sets;
  // A load emptied since, as after a change of machine, is no suggestion to keep; a set that was
  // suggested without one, such as bodyweight after weighted sets, stays without.
  const emptied = next.weight_kg == null && next.suggested?.weight_kg != null;
  if (!emptied && !suggestedAlike(logged, next, 'weight_kg')) return sets;
  const { weight_kg } = logged;
  const reps = suggestedAlike(logged, next, 'reps') ? logged.reps : next.reps;
  if (next.weight_kg === weight_kg && next.reps === reps) return sets;

  return sets.map((item, index) =>
    index === loggedIndex + 1 ? { ...item, weight_kg, reps } : item,
  );
}

export function latestExerciseSet(
  workouts: TrackedWorkout[],
  exerciseId: string,
  onOrBeforeDate: string,
  excludedWorkoutId?: string,
): TrackedSet | undefined {
  return latestExerciseSets(workouts, exerciseId, onOrBeforeDate, excludedWorkoutId)[0];
}

/**
 * The logged sets of the exercise's latest session with working sets, to suggest and progress
 * from. A session cut short to warm-ups says nothing about working weights and is skipped. When
 * the latest session logged fewer working sets than the one before it, its last working set is
 * repeated up to that count, so one short day does not shrink the next workout. A session holds
 * the exercise twice when two of its exercises were merged; the sets of both count, in order.
 */
export function latestExerciseSets(
  workouts: TrackedWorkout[],
  exerciseId: string,
  onOrBeforeDate: string,
  excludedWorkoutId?: string,
): TrackedSet[] {
  const newestFirst = [...workouts].sort(
    (left, right) =>
      right.workout_date.localeCompare(left.workout_date) ||
      right.created_at.localeCompare(left.created_at),
  );
  const sessions: TrackedSet[][] = [];

  for (const workout of newestFirst) {
    if (workout.id === excludedWorkoutId || workout.workout_date > onOrBeforeDate) continue;
    const completedSets = workout.movements
      .filter((item) => item.exercise.id === exerciseId)
      .sort((left, right) => left.order_index - right.order_index)
      .flatMap((item) =>
        item.sets
          .filter((logged) => logged.completed)
          .sort((left, right) => left.order_index - right.order_index),
      );
    if (!completedSets.some(isLoggedWorkingSet)) continue;
    sessions.push(completedSets);
    if (sessions.length === 2) break;
  }

  const [latest, before] = sessions;
  if (!latest) return [];
  return withWorkingSetsOf(latest, before?.filter(isLoggedWorkingSet).length ?? 0);
}

/** A session's sets, its last working set repeated until there are `count` working sets. */
export function withWorkingSetsOf(latest: TrackedSet[], count: number): TrackedSet[] {
  const working = latest.filter(isLoggedWorkingSet);
  const missing = count - working.length;
  if (missing <= 0 || !working.length) return latest;
  const last = working[working.length - 1];
  const lastIndex = latest.lastIndexOf(last);
  const repeats = Array.from({ length: missing }, (_, offset) => ({
    ...last,
    id: `${last.id}-repeat-${offset + 1}`,
    notes: null,
  }));
  return [...latest.slice(0, lastIndex + 1), ...repeats, ...latest.slice(lastIndex + 1)];
}

/** A ticked set that counts as training, rather than a warm-up. */
export function isLoggedWorkingSet(
  item: Pick<WorkoutSetInput, 'completed' | 'set_type' | 'warmup'>,
): boolean {
  return item.completed && item.set_type !== 'warmup' && !item.warmup;
}

export function isCompletedWorkingSet(item: WorkoutSetInput): boolean {
  return (
    item.completed &&
    item.set_type !== 'warmup' &&
    !item.warmup &&
    (!item.failed || (item.reps ?? 0) > 0)
  );
}

export function restTimerSecondsAfterSetUpdate(
  kind: ExerciseKind,
  current: Pick<WorkoutSetInput, 'completed' | 'rest_seconds'>,
  update: Partial<Pick<WorkoutSetInput, 'completed' | 'rest_seconds'>>,
): number | null {
  if (kind === 'cardio' || current.completed || update.completed !== true) return null;

  const seconds = update.rest_seconds !== undefined ? update.rest_seconds : current.rest_seconds;
  return seconds !== null && seconds > 0 ? seconds : null;
}

/**
 * Whether a set has something to log: reps for strength (weight is optional for bodyweight
 * lifts), full, partial or assisted, or any measurement for cardio. Bodyweight and percentile
 * are attached automatically, so they do not count as an entry.
 */
export function hasRecordedPerformance(
  kind: ExerciseKind,
  item: Pick<
    WorkoutSetInput,
    | 'reps'
    | 'partial_reps'
    | 'assisted_reps'
    | 'duration_seconds'
    | 'distance_km'
    | 'calories_kcal'
    | 'average_heart_rate_bpm'
    | 'incline_percent'
    | 'steps_per_minute'
    | 'speed_kph'
  >,
): boolean {
  if (kind === 'cardio') {
    return [
      item.duration_seconds,
      item.distance_km,
      item.calories_kcal,
      item.average_heart_rate_bpm,
      item.incline_percent,
      item.steps_per_minute,
      item.speed_kph,
    ].some((value) => value != null);
  }
  return item.reps != null || hasExtraReps(item);
}

/**
 * Finishing an exercise logs its remaining sets as shown, including suggestions from the last
 * workout. Blank sets stay unticked so no empty set is recorded.
 */
export function completeRemainingSets<T extends WorkoutSetInput & { fromPrevious?: boolean }>(
  kind: ExerciseKind,
  sets: T[],
): T[] {
  return sets.map((item) =>
    item.completed || !hasRecordedPerformance(kind, item)
      ? item
      : withFullRepsCounted(kind, { ...item, completed: true, fromPrevious: false }),
  );
}
