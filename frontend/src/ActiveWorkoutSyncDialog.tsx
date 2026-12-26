import { PopupDialog } from './PopupDialog';
import type { WorkoutSyncConflict } from './activeWorkoutSync';
import {
  endedWorkoutQuestion,
  savedWorkoutOf,
  workoutSyncDifferences,
} from './activeWorkoutSyncDiff';
import { useWeightUnit } from './trainingPreferencesContext';
import { finalizeWorkoutIdentity } from './workoutCategory';
import { useWorkoutTypes } from './workoutTypesContext';
import type { Exercise, TrackedWorkout } from './types';
import './activeWorkoutSync.css';

export function ActiveWorkoutSyncDialog({
  conflict,
  exercises,
  workouts,
  onResolve,
  onClose,
}: {
  conflict: WorkoutSyncConflict;
  exercises: Exercise[];
  /** The saved workouts, to compare with when one device has finished it. */
  workouts: TrackedWorkout[];
  onResolve: (useLocal: boolean) => void;
  onClose: () => void;
}) {
  const unit = useWeightUnit();
  const { types } = useWorkoutTypes();
  const remote = conflict.remote.draft;
  const named = conflict.local ?? remote;
  // Named as the logger shows it: typed, or from its exercises unless its type was chosen.
  const name = named
    ? finalizeWorkoutIdentity(
        named.movements
          .map((movement) => exercises.find((exercise) => exercise.id === movement.exerciseId))
          .filter((exercise): exercise is Exercise => exercise !== undefined),
        named.category,
        named.name,
        !named.workoutTypeExplicit,
      ).name
    : 'Workout';
  const exerciseName = (id: string) =>
    exercises.find((exercise) => exercise.id === id)?.name ?? 'Exercise';
  const saved = named ? savedWorkoutOf(named, workouts) : null;
  const machine = (id: string) =>
    workouts
      .flatMap((workout) => workout.movements.flatMap((movement) => movement.machine_photos))
      .find((photo) => photo.id === id || photo.images?.some((image) => image.id === id))?.caption;
  const names = { types, machine };
  const ended = endedWorkoutQuestion(conflict.local, remote, saved, exerciseName, unit, names);
  const differences =
    ended?.differences ?? workoutSyncDifferences(conflict.local, remote, exerciseName, unit);
  return (
    <PopupDialog
      title="Workout sync conflict"
      onClose={onClose}
      className="workout-sync-dialog"
      actions={
        <>
          <button type="button" onClick={() => onResolve(false)}>
            Use other device
          </button>
          <button type="button" className="popup-primary-action" onClick={() => onResolve(true)}>
            Keep this device
          </button>
        </>
      }
    >
      {ended ? (
        <div className="workout-sync-intro">
          <p>
            {ended.before}
            <strong>{name}</strong>
            {ended.after}
          </p>
          <p>
            <strong>Keep this device:</strong> {ended.keep}
          </p>
          <p>
            <strong>Use other device:</strong> {ended.other}
          </p>
        </div>
      ) : (
        <p className="workout-sync-intro">
          Both devices changed <strong>{name}</strong>. Choose which version to keep.
        </p>
      )}
      {differences.length > 0 && (
        <ul className={`workout-sync-differences ${ended ? 'has-ended' : ''}`}>
          {differences.map((difference) => (
            <li key={difference.key}>
              <b>{difference.label}</b>
              {(['local', 'remote'] as const)
                .filter((side) => difference[side])
                .map((side, _, shown) => (
                  <span key={side}>
                    <small>
                      {ended
                        ? ended.sides[side][shown.length > 1 ? 'both' : 'only']
                        : side === 'local'
                          ? 'This device'
                          : 'Other device'}
                    </small>
                    {difference[side]}
                  </span>
                ))}
            </li>
          ))}
        </ul>
      )}
    </PopupDialog>
  );
}
