import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { syncSetText } from './activeWorkoutSyncDiff';
import { api, isConnectionFailure } from './api';
import { exerciseLastDoneDates } from './exerciseLastDone';
import { ExercisePicker } from './ExercisePicker';
import {
  findMissingExercises,
  missingMovements,
  movementKind,
  storedExerciseOf,
  withReplacedExercises,
} from './missingExercises';
import { OverlayScreenHeader } from './OverlayScreenHeader';
import type { Exercise, ExerciseCreateInput, TrackedWorkout } from './types';
import { mergeUniqueById } from './utils';
import type { WeightUnit } from './weightUnits';
import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
  type StoredDraftMovement,
} from './workoutDraft';
import { WorkoutCloseDialog } from './WorkoutLoggerScreen';

const NOT_STORED =
  'Your choice could not be stored on this device. Free some device storage and try again.';

/** Stores a change to the workout as it is now: another tab may have changed or ended it. */
function changeDraft(
  draft: ActiveWorkoutDraft,
  change: (current: ActiveWorkoutDraft) => ActiveWorkoutDraft,
): boolean {
  const current = readActiveWorkoutDraft();
  if (!current || current.startedAt !== draft.startedAt) return true;
  return writeActiveWorkoutDraft(change(current));
}

/**
 * Shown instead of the logger while the workout holds an exercise that isn't in the library, or
 * the library itself hasn't loaded. It brings missing exercises back by itself; what it can't
 * bring back, the member replaces with another exercise, or discards the workout.
 */
export function WorkoutRecovery({
  draft,
  exercises,
  loaded,
  error,
  workouts,
  weightUnit,
  onExercises,
  onReload,
  onExerciseFavorite,
  onCreateExercise,
  onDiscard,
  onBack,
}: {
  /** The workout in progress, or null when there is none to recover. */
  draft: ActiveWorkoutDraft | null;
  exercises: Exercise[];
  loaded: boolean;
  /** Why the exercises could not be loaded. */
  error: string | null;
  workouts: TrackedWorkout[];
  weightUnit: WeightUnit;
  /** The exercises after some came back; the workout opens when none are missing. */
  onExercises: (exercises: Exercise[]) => void;
  onReload: () => void;
  onExerciseFavorite: (exerciseId: string, isFavorite: boolean) => Promise<void>;
  onCreateExercise: (input: ExerciseCreateInput) => Promise<Exercise>;
  onDiscard: () => void;
  onBack: () => void;
}) {
  const missing = draft && loaded ? missingMovements(draft.movements, exercises) : [];
  const missingIds = missing.map((movement) => movement.exerciseId).join(' ');
  // Null while the exercises are being brought back.
  const [problem, setProblem] = useState<{ offline: boolean; message: string | null } | null>(null);
  const [choosing, setChoosing] = useState<StoredDraftMovement | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const discardRef = useRef<HTMLButtonElement>(null);
  const latest = useRef({ draft, onExercises });
  useEffect(() => {
    latest.current = { draft, onExercises };
  });
  const running = useRef(false);
  const recover = useCallback(async () => {
    const { draft: stuck } = latest.current;
    if (!stuck || running.current) return;
    running.current = true;
    setProblem(null);
    try {
      const found = await findMissingExercises(stuck.movements, {
        list: api.listServerExercises,
        create: api.createExercise,
      });
      const stored =
        found.replacements.size === 0 ||
        changeDraft(stuck, (current) => withReplacedExercises(current, found.replacements));
      latest.current.onExercises(found.exercises);
      setProblem({
        offline: false,
        message: !stored ? NOT_STORED : found.error instanceof Error ? found.error.message : null,
      });
    } catch (reason) {
      setProblem({
        offline: isConnectionFailure(reason),
        message: reason instanceof Error ? reason.message : null,
      });
    } finally {
      running.current = false;
    }
  }, []);
  useEffect(() => {
    if (!missingIds) return;
    void recover();
    const again = () => void recover();
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [missingIds, recover]);
  const lastDoneDates = useMemo(() => exerciseLastDoneDates(workouts, null, null), [workouts]);

  function choose(
    movement: StoredDraftMovement,
    picked: Exercise,
    machine: string | null | undefined,
  ) {
    setChoosing(null);
    if (!draft) return;
    const stored = changeDraft(draft, (current) =>
      withReplacedExercises(
        current,
        new Map([[movement.exerciseId, picked]]),
        machine === undefined ? {} : { [picked.id]: machine },
      ),
    );
    if (stored) onExercises(mergeUniqueById(exercises, [picked]));
    else setProblem({ offline: false, message: NOT_STORED });
  }

  return (
    <section className="logger-screen content-page" aria-live="polite">
      <OverlayScreenHeader
        title={draft ? 'Workout recovery' : 'Workout unavailable'}
        subtitle={
          draft ? 'Your workout is saved on this device' : 'Load your exercise library to start'
        }
        onBack={onBack}
      />
      {missing.length === 0 ? (
        <>
          <p>
            {error
              ? 'Your exercises could not be loaded.'
              : 'Some exercises in your saved workout are not available yet.'}{' '}
            {draft
              ? 'Your saved workout is safe on this device. Reload the exercises to resume it.'
              : 'Reload the exercises to start your workout.'}
          </p>
          {error && <p>{error}</p>}
          <button type="button" className="pulse-button secondary block" onClick={onReload}>
            Retry loading exercises
          </button>
        </>
      ) : problem === null ? (
        <p>Getting your workout ready…</p>
      ) : (
        <>
          <p>
            {problem.offline
              ? "There's no connection right now. Your workout is safe on this device. Once the connection is back, Relay looks for its exercises again."
              : `${missing.length === 1 ? 'An exercise' : 'Some exercises'} in this workout can't be found any more. Choose another to keep the sets.`}
          </p>
          {!problem.offline && problem.message && <p role="alert">{problem.message}</p>}
          <div className="movement-stack">
            {missing.map((movement) => (
              <section className="pulse-card" key={movement.key}>
                <strong>{nameOf(movement, draft)}</strong>
                <p>{setsText(movement, weightUnit)}</p>
                <button
                  type="button"
                  className="pulse-button secondary block"
                  onClick={() => setChoosing(movement)}
                >
                  Choose an exercise
                </button>
              </section>
            ))}
            <button
              type="button"
              className="pulse-button secondary block"
              onClick={() => void recover()}
            >
              Try again
            </button>
            <button
              ref={discardRef}
              type="button"
              className="pulse-button danger-soft block"
              onClick={() => setDiscarding(true)}
            >
              Discard workout
            </button>
          </div>
        </>
      )}
      {choosing && draft && (
        <ExercisePicker
          singleSelect
          exercises={exercises.filter(
            (exercise) => exercise.kind === (movementKind(choosing) ?? exercise.kind),
          )}
          excludedIds={draft.movements.map((movement) => movement.exerciseId)}
          recentExerciseIds={[
            ...new Set(
              workouts.flatMap((workout) => workout.movements.map((item) => item.exercise.id)),
            ),
          ]}
          lastDoneDates={lastDoneDates}
          workoutCategory={draft.category}
          onFavoriteChange={onExerciseFavorite}
          onCreateExercise={onCreateExercise}
          onChoose={([picked], machines) => {
            if (picked) choose(choosing, picked, machines[picked.id]);
          }}
          onClose={() => setChoosing(null)}
        />
      )}
      {discarding && draft && (
        <WorkoutCloseDialog
          editing={false}
          resuming={Boolean(draft.resumingWorkoutId)}
          onCancel={() => {
            setDiscarding(false);
            window.requestAnimationFrame(() => discardRef.current?.focus());
          }}
          onConfirm={onDiscard}
        />
      )}
    </section>
  );
}

/** The exercise's name, or its place in the workout when an earlier release didn't store one. */
function nameOf(movement: StoredDraftMovement, draft: ActiveWorkoutDraft | null): string {
  const place = (draft?.movements.findIndex((item) => item.key === movement.key) ?? 0) + 1;
  return storedExerciseOf(movement)?.name ?? `Exercise ${place} of ${draft?.movements.length}`;
}

function setsText(movement: StoredDraftMovement, unit: WeightUnit): string {
  return movement.sets.map((set) => syncSetText(set, unit)).join(', ') || 'No sets';
}
