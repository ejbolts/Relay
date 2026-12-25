import { withFullRepsCounted } from './extraReps';
import type { ExerciseKind, WorkoutSetInput } from './types';
import { workoutSetForAutoSave } from './workoutAutoSave';
import { isCardioTypeWithoutCardio } from './workoutCategory';
import type { WorkoutFinishState } from './workoutFinish';
import type { WorkoutDraftMovement } from './workoutMovements';
import { hasRecordedPerformance } from './workoutSets';

// What the stored draft needs of finishing a workout. The app opens with it; the rest of
// `workoutFinish.ts` comes with the logger.

/**
 * An explicit type keeps its identity in the live heading and the saved workout, except Cardio
 * on a workout with no cardio, which would file a strength session as cardio.
 */
export function infersWorkoutType(
  state: Pick<
    WorkoutFinishState,
    'editing' | 'resumedWorkoutId' | 'customTypeId' | 'workoutTypeExplicit' | 'category'
  > & { movements: Pick<WorkoutDraftMovement, 'exercise'>[] },
): boolean {
  return (
    !state.editing &&
    !state.resumedWorkoutId &&
    !state.customTypeId &&
    (!state.workoutTypeExplicit ||
      isCardioTypeWithoutCardio(
        state.category,
        state.movements.map((movement) => movement.exercise),
      ))
  );
}

/**
 * A set as finishing a live workout saves it. One left running (`inactive`) also ticks the sets
 * entered by hand. A ticked set with nothing in it (such as one ticked before this check existed)
 * is never recorded; it is kept as an unticked set instead.
 */
export function finishedSet(
  kind: ExerciseKind,
  item: WorkoutSetInput & { fromPrevious?: boolean },
  inactive = false,
) {
  const set = inactive ? workoutSetForAutoSave(kind, item) : item;
  return set.completed && !hasRecordedPerformance(kind, set)
    ? { ...set, completed: false }
    : withFullRepsCounted(kind, set);
}
