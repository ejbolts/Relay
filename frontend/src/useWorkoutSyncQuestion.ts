import { useEffect, useRef, useState } from 'react';
import type { WorkoutSyncConflict } from './activeWorkoutSynchronizer';
import type { TrackedWorkout } from './types';
import { savedWorkoutMatchesOldDraft } from './workoutDraft';

/** How long the question waits for the workouts before it is asked without them. */
const QUESTION_WAIT_MS = 5000;

/**
 * The question about two devices once it can be asked, or null. When another device ended the
 * workout that is open here, the workout it saved is read first (`readWorkouts`): the question
 * compares with it and never comes up when nothing is missing, as the draft then goes by itself.
 */
export function useWorkoutSyncQuestion(
  conflict: WorkoutSyncConflict | null,
  workouts: TrackedWorkout[],
  readWorkouts: () => Promise<unknown>,
): WorkoutSyncConflict | null {
  const local = conflict?.local;
  const ended = local && !conflict.remote.draft ? (local.clientSessionId ?? '') : null;
  const [read, setRead] = useState<string | null>(null);
  const latest = useRef(readWorkouts);
  latest.current = readWorkouts;
  useEffect(() => {
    if (ended === null) return;
    let current = true;
    const ask = () => {
      if (current) setRead(ended);
    };
    const limit = window.setTimeout(ask, QUESTION_WAIT_MS);
    latest.current().then(ask, ask);
    return () => {
      current = false;
      window.clearTimeout(limit);
    };
  }, [ended]);
  if (!conflict || !local || ended === null) return conflict;
  if (read !== ended || workouts.some((item) => savedWorkoutMatchesOldDraft(local, item)))
    return null;
  return conflict;
}
