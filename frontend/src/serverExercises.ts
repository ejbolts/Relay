import { captureAccountCacheScope } from './accountCacheScope';
import { api, ApiError } from './api';
import { findMissingExercises, type FoundExercises } from './missingExercises';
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
