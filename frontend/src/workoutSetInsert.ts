import { setKindOf, setKindUpdate } from './setFieldValues';
import type { WorkoutDraftMovement } from './workoutMovements';
import { emptyDraftSet } from './workoutStartMovements';

/**
 * The exercise with a set added at `position` (the end by default), copying the set above it, or
 * set 1 when it goes at the start. A set slotted in with "+" is marked like a suggested set for
 * older releases, which hide its rest until it is ticked (`restRevealed`).
 *
 * A new exercise starts with one warm-up. The set after a warm-up on its own is a working set with
 * its values: copying the type too would save a first session as warm-ups that count for nothing.
 * Cardio copies the type as it is: its rows don't show one, and beside a first set an older release
 * saved as a warm-up, only the added set would count.
 */
export function movementWithAddedSet(
  movement: WorkoutDraftMovement,
  defaultRest: number | null,
  key: string,
  position?: number,
): WorkoutDraftMovement {
  const at = Math.min(Math.max(position ?? movement.sets.length, 0), movement.sets.length);
  const copied = movement.sets[at === 0 ? 0 : at - 1];
  const added = emptyDraftSet(movement.exercise.kind, copied, defaultRest, key);
  if (position !== undefined) added.restRevealed = false;
  if (
    movement.exercise.kind !== 'cardio' &&
    at === 1 &&
    movement.sets.length === 1 &&
    setKindOf(copied) === 'warmup'
  )
    Object.assign(added, setKindUpdate('normal'));
  return {
    ...movement,
    isComplete: false,
    sets: [...movement.sets.slice(0, at), added, ...movement.sets.slice(at)],
  };
}
