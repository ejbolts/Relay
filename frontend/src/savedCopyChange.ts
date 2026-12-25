import { captureAccountCacheScope } from './accountCacheScope';
import { readOffline, writeOffline } from './offlineStore';
import type { SavedExerciseChange } from './savedExercise';
import type { Exercise } from './types';
import { WORKOUT_CACHE_KEY, type CachedWorkoutSnapshot } from './workoutCache';

/**
 * Puts a change the server confirmed into the signed-in account's saved copy of an answer, so the
 * copy shows it too until the server has answered again. The copy stays as old as it was and
 * loses its label, so the next read still asks for the server's own answer.
 */
export async function changeSavedCopy<T>(key: string, change: (copy: T) => T): Promise<void> {
  const scope = captureAccountCacheScope();
  if (!scope.owner) return;
  const copy = await readOffline<T>(key, scope.owner);
  if (!copy) return;
  const { value, savedAt } = copy;
  await writeOffline(key, change(value), scope.owner, scope.isCurrent, false, null, savedAt);
}

/** The same for an exercise that was changed or merged, which the saved workouts name too. */
export async function changeSavedExercise(change: SavedExerciseChange): Promise<void> {
  await Promise.all([
    changeSavedCopy<Exercise[]>('response:/api/exercises', change.exercises),
    changeSavedCopy<CachedWorkoutSnapshot>(WORKOUT_CACHE_KEY, (snapshot) => ({
      ...snapshot,
      workouts: change.workouts(snapshot.workouts),
    })),
  ]);
}
