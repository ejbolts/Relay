import type { SavedExerciseSession } from './trainingSummary';
import type { ExerciseHistoryBaseline, TrackedSet } from './types';
import { isLoggedWorkingSet, withWorkingSetsOf } from './workoutSets';

/**
 * An exercise's latest sets from before the loaded workouts, by the same rules as
 * `latestExerciseSets`. They are the condensed older history's, or the repeated workout's own when
 * that is newer or the history is missing: still loading, not answered, or saved here before two
 * exercises were merged. No React or browser APIs: the web and the native app both use it.
 */
export function olderSessionSets(
  baseline: ExerciseHistoryBaseline | undefined,
  onOrBeforeDate: string,
  excludedWorkoutId?: string,
  saved?: SavedExerciseSession,
): TrackedSet[] {
  const latest = baseline?.latest_working ?? baseline?.latest;
  const older =
    latest?.sets.some(isLoggedWorkingSet) &&
    latest.workout_id !== excludedWorkoutId &&
    latest.workout_date <= onOrBeforeDate
      ? latest
      : null;
  const own = saved?.sets.length && saved.workoutDate <= onOrBeforeDate ? saved : null;
  if (own && (!older || own.workoutDate > older.workout_date)) return own.sets;
  if (!older) return [];
  return withWorkingSetsOf(
    own?.workoutId === older.workout_id ? own.sets : older.sets,
    baseline?.working_sets_before ?? 0,
  );
}
