import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, isConnectionFailure, isWorkoutConflict } from './api';
import { isClientOutdated } from './clientVersion';
import { missingMovements, withReplacedExercises } from './missingExercises';
import { bringBackExercises } from './serverExercises';
import {
  finishedSaveFailure,
  finishedSaveRetryDelayMs,
  moveDraftToFinishedQueue,
  rebasedFinishedWorkout,
  reviewedFinishedWorkout,
} from './finishedWorkoutSend';
import {
  addFinishedWorkout,
  FINISHED_WORKOUTS_CHANGE_EVENT,
  FINISHED_WORKOUTS_KEY,
  finishedWorkoutKey,
  keepFinishedWorkoutsFor,
  moveLegacyFinishedWorkout,
  readFinishedWorkouts,
  removeFinishedWorkout,
  type FinishedWorkout,
} from './finishedWorkoutQueue';
import type { TrackedWorkout, WorkoutInput } from './types';
import { finishAfterOwnLostSave } from './unansweredDraftSaves';
import {
  ACTIVE_WORKOUT_DRAFT_KEY,
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
  type PendingWorkoutSave,
} from './workoutDraft';

export const WORKOUT_SAVE_TIMEOUT_MS = 20_000;
export const OUTDATED_CLIENT_MESSAGE = 'Saved on this device. Update Relay to sync it.';

const MISSING_EXERCISE_MESSAGE =
  'An exercise in this workout no longer exists. Your sets are safe: review the workout to choose another.';

export interface SavedFromQueue {
  /** The finished workout as it was stored on this device. */
  finished: FinishedWorkout;
  /** Finished workouts still waiting to send after this one. */
  remaining: number;
}

/**
 * A refused workout can hold an exercise that no longer exists, such as one whose import was
 * undone on another device. It gets that exercise again, or the account's own of the same name:
 * `again` when it can be sent once more, otherwise what the member needs to know, if anything.
 * Null when the connection was lost: that says nothing about the workout.
 */
async function withMissingExercises(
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

function ownedBy(userId: string | null) {
  return (items: FinishedWorkout[]) => items.filter((item) => item.pendingSave.userId === userId);
}

/**
 * Finished workouts wait on this device and are sent one at a time, oldest first, until the
 * server confirms each. A workout the server refuses is held for review without blocking the
 * others; connection failures retry with backoff. New workouts can start meanwhile.
 */
export function useFinishedWorkoutQueue(
  userId: string | null,
  onSaved: (workout: TrackedWorkout, resumedId: string | null, saved: SavedFromQueue) => void,
) {
  // Reading also lists a finished workout an older release left in the draft; it moves on mount.
  const [items, setItems] = useState<FinishedWorkout[]>(() =>
    ownedBy(userId)(readFinishedWorkouts()),
  );
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  // Refused saves, by key, with the server's reason. Kept in a ref as well so the send loop sees
  // a refusal before the next render.
  const [refusals, setRefusals] = useState<Record<string, string>>({});
  const refusalsRef = useRef(refusals);
  // Refusals caused by the workout having changed on another device since it was resumed.
  const [conflicts, setConflicts] = useState<ReadonlySet<string>>(new Set());
  const conflictsRef = useRef(conflicts);
  const [outdated, setOutdated] = useState(false);
  const outdatedRef = useRef(false);
  const savedCallback = useRef(onSaved);
  savedCallback.current = onSaved;
  const wakeRef = useRef<() => void>(() => undefined);

  const reload = useCallback(() => {
    setItems((current) => {
      const next = ownedBy(userId)(readFinishedWorkouts());
      return JSON.stringify(next) === JSON.stringify(current) ? current : next;
    });
  }, [userId]);

  const setRefusal = useCallback((key: string, message: string | null, conflict = false) => {
    const next = { ...refusalsRef.current };
    if (message === null) delete next[key];
    else next[key] = message;
    refusalsRef.current = next;
    setRefusals(next);
    if (conflictsRef.current.has(key) === (conflict && message !== null)) return;
    const nextConflicts = new Set(conflictsRef.current);
    if (conflict && message !== null) nextConflicts.add(key);
    else nextConflicts.delete(key);
    conflictsRef.current = nextConflicts;
    setConflicts(nextConflicts);
  }, []);

  useEffect(() => {
    let stopped = false;
    let running = false;
    let controller: AbortController | null = null;
    let retryTimer: number | undefined;
    let failures = 0;
    // Acknowledged in this run; never resent even if storage could not drop them.
    const sent = new Set<string>();
    // Refused as changed elsewhere and already checked for this device's own lost save.
    const checked = new Set<string>();
    // Refused and already checked for an exercise that no longer exists.
    const remade = new Set<string>();
    const waiting = () =>
      ownedBy(userId)(readFinishedWorkouts()).filter((item) => {
        const key = finishedWorkoutKey(item);
        return !(key in refusalsRef.current) && !sent.has(key);
      });
    const stillQueued = (key: string) =>
      readFinishedWorkouts().some((item) => finishedWorkoutKey(item) === key);

    const retryLater = () => {
      retryTimer = window.setTimeout(() => void drain(), finishedSaveRetryDelayMs(failures++));
    };

    async function drain() {
      if (running) return;
      running = true;
      try {
        while (!stopped && !outdatedRef.current && navigator.onLine) {
          const next = waiting()[0];
          if (!next) return;
          const key = finishedWorkoutKey(next);
          const { payload, workoutId } = next.pendingSave;
          window.clearTimeout(retryTimer);
          controller = new AbortController();
          const requestController = controller;
          const timeout = window.setTimeout(
            () => requestController.abort(),
            WORKOUT_SAVE_TIMEOUT_MS,
          );
          setSendingKey(key);
          try {
            const workout = workoutId
              ? await api.updateWorkout(workoutId, payload, requestController.signal)
              : await api.createWorkout(payload, requestController.signal);
            if (stopped) return;
            failures = 0;
            sent.add(key);
            // Another tab may have discarded it, or already sent and acknowledged it.
            const acknowledge = stillQueued(key);
            removeFinishedWorkout(key);
            reload();
            if (acknowledge)
              savedCallback.current(workout, workoutId, {
                finished: next,
                remaining: waiting().length,
              });
          } catch (reason) {
            if (stopped) return;
            if (!stillQueued(key)) {
              reload();
              continue;
            }
            const failure = finishedSaveFailure(
              reason instanceof ApiError ? reason.status : undefined,
              reason instanceof ApiError && isClientOutdated(reason.status, reason.code),
            );
            if (failure === 'outdated') {
              // Every waiting workout stays on this device; the updated app sends them.
              outdatedRef.current = true;
              setOutdated(true);
              return;
            }
            if (failure === 'refused' && reason instanceof ApiError) {
              if (reason.code === 'active_workout_changed' && !checked.has(key)) {
                // Only this device's own save, whose answer was lost, changed it: send again.
                checked.add(key);
                const again = await finishAfterOwnLostSave(next, api.activeWorkout);
                if (stopped) return;
                if (again) {
                  reload();
                  continue;
                }
              }
              let message = reason.message;
              if (reason.status === 422 && !remade.has(key)) {
                const found = await withMissingExercises(next);
                if (stopped) return;
                if (!found) {
                  retryLater();
                  return;
                }
                remade.add(key);
                if (found.again && stillQueued(key) && addFinishedWorkout(found.again)) continue;
                if (found.missing) message = MISSING_EXERCISE_MESSAGE;
              }
              setRefusal(key, message, isWorkoutConflict(reason));
              continue;
            }
            retryLater();
            return;
          } finally {
            window.clearTimeout(timeout);
            controller = null;
            if (!stopped) setSendingKey(null);
          }
        }
      } finally {
        running = false;
      }
    }

    const wake = () => {
      window.clearTimeout(retryTimer);
      void drain();
    };
    wakeRef.current = () => {
      failures = 0;
      wake();
    };
    const storageChanged = (event: StorageEvent) => {
      if (
        event.key !== FINISHED_WORKOUTS_KEY &&
        event.key !== ACTIVE_WORKOUT_DRAFT_KEY &&
        event.key !== null
      )
        return;
      // An older release in another tab may still finish into the active draft.
      moveLegacyFinishedWorkout();
      reload();
      wake();
    };
    // Storage changes wait for mount: other components may be listening for them.
    moveLegacyFinishedWorkout();
    // Another account's finished workouts never send from this one: they wait for their own.
    keepFinishedWorkoutsFor(userId);
    reload();
    wake();
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);
    // Try before the page freezes as well as when it returns. An in-flight save is left alone;
    // eligible requests use keepalive, and every unconfirmed save remains in durable storage.
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pagehide', wake);
    window.addEventListener('pageshow', wake);
    window.addEventListener('storage', storageChanged);
    window.addEventListener(FINISHED_WORKOUTS_CHANGE_EVENT, reload);
    return () => {
      stopped = true;
      controller?.abort();
      window.clearTimeout(retryTimer);
      wakeRef.current = () => undefined;
      window.removeEventListener('online', wake);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pagehide', wake);
      window.removeEventListener('pageshow', wake);
      window.removeEventListener('storage', storageChanged);
      window.removeEventListener(FINISHED_WORKOUTS_CHANGE_EVENT, reload);
    };
  }, [userId, reload, setRefusal]);

  /** Moves the finished active workout into the queue before any network request. */
  function queue(payload: WorkoutInput): PendingWorkoutSave {
    const completion = moveDraftToFinishedQueue(payload, userId, Date.now());
    reload();
    wakeRef.current();
    return completion;
  }

  /** Reopens a refused workout in the logger. Needs the active workout slot to be free. */
  function review(key: string): ActiveWorkoutDraft | null {
    const finished = readFinishedWorkouts().find((item) => finishedWorkoutKey(item) === key);
    if (!finished || !(key in refusalsRef.current) || readActiveWorkoutDraft()) return null;
    const restored = reviewedFinishedWorkout(finished, Date.now());
    if (!writeActiveWorkoutDraft(restored)) {
      setRefusal(
        key,
        'Could not open the workout for review. Free some device storage and try again.',
      );
      return null;
    }
    removeFinishedWorkout(key);
    setRefusal(key, null);
    reload();
    return restored;
  }

  /**
   * Resolves a conflict in favour of this device: the waiting save is rebased onto the version
   * now on the server and sent again, replacing the other device's changes.
   */
  async function keepMine(key: string): Promise<boolean> {
    const finished = readFinishedWorkouts().find((item) => finishedWorkoutKey(item) === key);
    const workoutId = finished?.pendingSave.workoutId;
    if (!finished || !workoutId || !conflictsRef.current.has(key)) return false;
    let revision: number | undefined;
    try {
      revision = (await api.getWorkout(workoutId)).revision;
    } catch (reason) {
      setRefusal(
        key,
        reason instanceof ApiError && reason.status === 404
          ? 'This workout was deleted on another device.'
          : 'Could not check the latest version. Try again.',
        !(reason instanceof ApiError && reason.status === 404),
      );
      return false;
    }
    const rebased = rebasedFinishedWorkout(finished, revision);
    if (!addFinishedWorkout(rebased)) return false;
    setRefusal(key, null);
    reload();
    wakeRef.current();
    return true;
  }

  /** Drops a finished workout that has not synced, such as one saved by mistake. */
  function discard(key: string): boolean {
    if (sendingKey === key) return false;
    if (!readFinishedWorkouts().some((item) => finishedWorkoutKey(item) === key)) return false;
    removeFinishedWorkout(key);
    setRefusal(key, null);
    reload();
    return true;
  }

  function retry() {
    outdatedRef.current = false;
    setOutdated(false);
    wakeRef.current();
  }

  return {
    items,
    sendingKey,
    saving: sendingKey !== null,
    refusals,
    conflicts,
    outdated,
    queue,
    review,
    keepMine,
    discard,
    retry,
  };
}
