import { captureAccountCacheScope } from './accountCacheScope';
import { api, ApiError, isConnectionFailure } from './api';
import type { FinishedWorkout } from './finishedWorkoutQueue';
import {
  findMissingExercises,
  missingMovements,
  withReplacedExercises,
  type FoundExercises,
} from './missingExercises';
import type { StoredDraftMovement } from './workoutDraft';

/** Brings a workout's missing exercises back, in the account that is signed in now and no other. */
export function bringBackExercises(movements: StoredDraftMovement[]): Promise<FoundExercises> {
  const scope = captureAccountCacheScope();
  const ours =
    <Input extends unknown[], Answer>(ask: (...input: Input) => Promise<Answer>) =>
    async (...input: Input) => {
      if (!scope.isCurrent())
        throw new ApiError('The signed-in account changed.', 'account_changed');
      return ask(...input);
    };
  return findMissingExercises(movements, {
    list: ours(api.listServerExercises),
    create: ours(api.createExercise),
  });
}

/**
 * A refused workout can hold an exercise that no longer exists, such as one whose import was
 * undone on another device. It gets that exercise again, or the account's own of the same name:
 * `again` when it can be sent once more, otherwise what the member needs to know, if anything.
 * Null when the connection was lost: that says nothing about the workout.
 */
export async function withMissingExercises(
  item: FinishedWorkout,
): Promise<{ again: FinishedWorkout | null; missing: boolean } | null> {
  try {
    const { exercises, replacements, error } = await bringBackExercises(item.movements);
    if (isConnectionFailure(error)) return null;
    const next = withReplacedExercises(item, replacements);
    const missing = missingMovements(next.movements, exercises).length > 0;
    return { again: replacements.size > 0 && !missing ? next : null, missing };
  } catch (reason) {
    if (isConnectionFailure(reason)) return null;
    // The refusal stands; reviewing the workout tries again.
    return { again: null, missing: false };
  }
}
