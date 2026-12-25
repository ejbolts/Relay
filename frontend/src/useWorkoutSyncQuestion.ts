import { useEffect, useRef, useState } from 'react';
import { savedWorkoutOf } from './activeWorkoutSyncDiff';
import type { WorkoutSyncConflict } from './activeWorkoutSynchronizer';
import type { TrackedWorkout } from './types';
import { savedWorkoutMatchesOldDraft, type ActiveWorkoutDraft } from './workoutDraft';

/** How long the question waits for the workouts before it is asked without them. */
const QUESTION_WAIT_MS = 5000;
/** The same while the app opens, when everything else is read too; never longer in all. */
const OPENING_WAIT_MS = 15_000;
/** The same once Finish needs the answer. */
const FINISH_WAIT_MS = 2000;

/** How long Finish waits at most until the app shows what the sync has just found. */
const SHOWN_WAIT_MS = 1000;

/** Shortens the wait of the question, if it waits, and resolves once it is asked. */
let hurry: (() => Promise<void>) | null = null;
let shown: WorkoutSyncConflict | null = null;
const onShown = new Set<() => void>();

/** For Finish, which needs the answer: a question still waiting comes sooner, this waits for it. */
export async function syncQuestionReady(conflict: WorkoutSyncConflict) {
  if (shown !== conflict)
    await new Promise<void>((resolve) => {
      onShown.add(resolve);
      window.setTimeout(resolve, SHOWN_WAIT_MS);
    });
  await hurry?.();
}

/** Whether `workouts` has what another device made of the workout open here. */
function isLoaded(open: ActiveWorkoutDraft, workouts: TrackedWorkout[]): boolean {
  const saved = savedWorkoutOf(open, workouts);
  if (!saved || !open.resumingWorkoutId) return saved !== null;
  return (saved.revision ?? 0) > (open.resumingWorkoutRevision ?? 0);
}

/**
 * The question about two devices once it can be asked, or null. When another device ended the
 * workout that is open here, the workout it saved is read first (`readWorkouts`, once the app has
 * `opened`), unless it is loaded: the question compares with it and never comes up when nothing is
 * missing, as the draft then goes by itself.
 */
export function useWorkoutSyncQuestion(
  conflict: WorkoutSyncConflict | null,
  workouts: TrackedWorkout[],
  opened: boolean,
  readWorkouts: () => Promise<unknown>,
): WorkoutSyncConflict | null {
  const local = conflict?.local;
  const ended = local && !conflict.remote.draft ? (local.clientSessionId ?? '') : null;
  const [read, setRead] = useState<string | null>(null);
  const waiting = local && ended !== null && read !== ended && !isLoaded(local, workouts);
  const latest = useRef(readWorkouts);
  latest.current = readWorkouts;
  const since = useRef(0);
  useEffect(() => {
    since.current = Date.now();
  }, [ended, waiting]);
  useEffect(() => {
    if (!waiting) return;
    let current = true;
    const ask = () => {
      if (current) setRead(ended);
    };
    const left = Math.max(0, since.current + OPENING_WAIT_MS - Date.now());
    let limit = window.setTimeout(ask, opened ? Math.min(left, QUESTION_WAIT_MS) : left);
    let done = () => undefined as void;
    const asked = new Promise<void>((resolve) => (done = resolve));
    hurry = () => {
      window.clearTimeout(limit);
      limit = window.setTimeout(ask, Math.min(left, FINISH_WAIT_MS));
      return asked;
    };
    if (opened) latest.current().then(ask, ask);
    return () => {
      current = false;
      hurry = null;
      window.clearTimeout(limit);
      done();
    };
  }, [ended, opened, waiting]);
  useEffect(() => {
    shown = conflict;
    for (const resolve of onShown) resolve();
    onShown.clear();
    return () => {
      shown = null;
    };
  }, [conflict]);
  // Ended on both, as in the moment after the draft went by itself: nothing left to choose.
  if (!conflict || (!local && !conflict.remote.draft)) return null;
  if (!local || ended === null) return conflict;
  if (waiting || workouts.some((item) => savedWorkoutMatchesOldDraft(local, item))) return null;
  return conflict;
}
