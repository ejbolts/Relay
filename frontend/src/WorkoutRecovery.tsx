import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { syncSetText } from './activeWorkoutSyncDiff';
import { isConnectionFailure } from './api';
import { exerciseLastDoneDates } from './exerciseLastDone';
import { ExercisePicker } from './ExercisePicker';
import { finishedSaveRetryDelayMs } from './finishedWorkoutSend';
import {
  missingMovements,
  movementKind,
  storedExerciseOf,
  withReplacedExercises,
} from './missingExercises';
import { OverlayScreenHeader } from './OverlayScreenHeader';
import { bringBackExercises } from './serverExercises';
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
 * Shown instead of the logger while the workout holds an exercise that isn't in the library. It
 * brings missing exercises back by itself; what it can't bring back, the member replaces with
 * another exercise, or discards the workout.
 */
export function WorkoutRecovery({
  draft,
  exercises,
  workouts,
  weightUnit,
  onExercises,
  onExerciseFavorite,
  onCreateExercise,
  onDiscard,
  onBack,
}: {
  draft: ActiveWorkoutDraft;
  exercises: Exercise[];
  workouts: TrackedWorkout[];
  weightUnit: WeightUnit;
  /** The exercises after some came back; the workout opens when none are missing. */
  onExercises: (exercises: Exercise[]) => void;
  onExerciseFavorite: (exerciseId: string, isFavorite: boolean) => Promise<void>;
  onCreateExercise: (input: ExerciseCreateInput) => Promise<Exercise>;
  onDiscard: () => void;
  onBack: () => void;
}) {
  const missing = missingMovements(draft.movements, exercises);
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
  const failures = useRef(0);
  // `quiet` leaves the screen as it is until there is an answer.
  const recover = useCallback(async (quiet = false) => {
    const { draft: stuck } = latest.current;
    if (!quiet) setProblem(null);
    if (running.current) return;
    running.current = true;
    try {
      const found = await bringBackExercises(stuck.movements);
      const stored =
        found.replacements.size === 0 ||
        changeDraft(stuck, (current) => withReplacedExercises(current, found.replacements));
      latest.current.onExercises(found.exercises);
      setProblem({
        offline: stored && isConnectionFailure(found.error),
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
    if (missingIds) void recover();
  }, [missingIds, recover]);
  // The phone can call itself online on a line that carries nothing, so it is also tried by time.
  useEffect(() => {
    if (!problem?.offline) return;
    const again = () => void recover(true);
    const timer = window.setTimeout(again, finishedSaveRetryDelayMs(failures.current++));
    window.addEventListener('online', again);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', again);
    };
  }, [problem, recover]);
  const lastDoneDates = useMemo(() => exerciseLastDoneDates(workouts, null, null), [workouts]);

  function choose(
    movement: StoredDraftMovement,
    picked: Exercise,
    machine: string | null | undefined,
  ) {
    setChoosing(null);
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
        title="Workout recovery"
        subtitle="Your workout is saved on this device"
        onBack={onBack}
      />
      {problem === null ? (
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
      {choosing && (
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
      {discarding && (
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
function nameOf(movement: StoredDraftMovement, draft: ActiveWorkoutDraft): string {
  const place = draft.movements.findIndex((item) => item.key === movement.key) + 1;
  return storedExerciseOf(movement)?.name ?? `Exercise ${place} of ${draft.movements.length}`;
}

function setsText(movement: StoredDraftMovement, unit: WeightUnit): string {
  return movement.sets.map((set) => syncSetText(set, unit)).join(', ') || 'No sets';
}
