import { useMemo, useRef, useState } from 'react';
import {
  afterServerAnswer,
  dashboardWithChanges,
  dashboardWithoutDeleted,
  deletedSave,
  ON_ITS_WAY,
  readConfirmedSaves,
  withConfirmedSave,
  workoutsWithoutDeleted,
  writeConfirmedSaves,
  type ConfirmedSave,
  type ConfirmingRead,
} from './confirmedSaves';
import type { DashboardData, Exercise, TrackedWorkout } from './types';
import { useWorkoutTypes } from './workoutTypesContext';

/** The saves the server confirmed that its lists or figures on this device may not hold yet. */
export function useConfirmedSaves(userId: string | null) {
  const [saves, setSaves] = useState<readonly ConfirmedSave[]>([]);
  // Read between renders: an answer can arrive before the last change is on screen.
  const savesRef = useRef(saves);
  // The reads the server answered during this visit, by the latest refresh that did.
  const answeredRef = useRef<Partial<Record<ConfirmingRead, number>>>({});
  // A deletion that can still be undone.
  const waitingRef = useRef<TrackedWorkout | null>(null);
  // One write at a time, after what an earlier visit left has been read.
  const storedRef = useRef<Promise<void>>(undefined);

  const actions = useMemo(() => {
    const store = () => {
      storedRef.current = (storedRef.current ?? Promise.resolve()).then(() =>
        writeConfirmedSaves(
          waitingRef.current
            ? [...savesRef.current, deletedSave(waitingRef.current, ON_ITS_WAY)]
            : savesRef.current,
          userId,
        ),
      );
    };
    const change = (next: readonly ConfirmedSave[]) => {
      if (next === savesRef.current) return;
      savesRef.current = next;
      setSaves(next);
      store();
    };
    const onItsWay = (workoutId: string) => (save: ConfirmedSave) =>
      save.workout.id === workoutId && save.refresh === ON_ITS_WAY;
    return {
      /** Adds what an earlier visit left, unless the server has included it meanwhile. */
      restore: (): Promise<void> => {
        const restored = readConfirmedSaves(userId).then((stored) => {
          const current = savesRef.current;
          const known = new Set(current.map((save) => save.workout.id));
          const earlier = stored.filter((save) => !known.has(save.workout.id));
          if (!earlier.length) return;
          change(
            Object.entries(answeredRef.current).reduce(
              (left, [read, refresh]) => afterServerAnswer(left, read as ConfirmingRead, refresh),
              [...earlier, ...current] as readonly ConfirmedSave[],
            ),
          );
        });
        storedRef.current = restored;
        return restored;
      },
      add: (save: ConfirmedSave) => change(withConfirmedSave(savesRef.current, save)),
      /**
       * A deletion whose Undo still shows, or null when there is none. It is only noted on this
       * device: closing the app sends it, and there is no time left to note it then.
       */
      awaitDeletion: (workout: TrackedWorkout | null) => {
        if (waitingRef.current === workout) return;
        waitingRef.current = workout;
        store();
      },
      /** The deletion is on its way: the workout is out of every screen until that has ended. */
      deleting: (workout: TrackedWorkout) => {
        waitingRef.current = null;
        change([...savesRef.current, deletedSave(workout, ON_ITS_WAY)]);
      },
      /** The server confirmed it. */
      confirmDeletion: (workout: TrackedWorkout, refresh: number) =>
        change(withConfirmedSave(savesRef.current, deletedSave(workout, refresh))),
      /** The server did not confirm it, so the workout shows again. False when it already had. */
      cancelDeletion: (workoutId: string): boolean => {
        const cancelled = onItsWay(workoutId);
        if (!savesRef.current.some(cancelled)) return false;
        change(savesRef.current.filter((save) => !cancelled(save)));
        return true;
      },
      /** The server itself answered `read` in this refresh. */
      serverAnswered: (read: ConfirmingRead, refresh: number) => {
        answeredRef.current[read] = refresh;
        change(afterServerAnswer(savesRef.current, read, refresh));
      },
      /** The confirmed saves the server has not listed yet, for a list that can be older. */
      unlisted: (): TrackedWorkout[] =>
        savesRef.current
          .filter((save) => save.unlisted && !save.deleted)
          .map((save) => save.workout),
    };
  }, [userId]);
  const [uncounted, deletions] = useMemo(() => {
    const deleted = saves.filter((save) => save.deleted);
    const gone = new Set(deleted.map((save) => save.workout.id));
    return [saves.filter((save) => save.uncounted && !gone.has(save.workout.id)), deleted];
  }, [saves]);
  return { ...actions, uncounted, deletions };
}

/** The dashboard and the workouts as read, with what was deleted or changed here since. */
export function useWithConfirmedSaves(
  dashboard: DashboardData | null,
  workouts: TrackedWorkout[],
  { deletions, uncounted }: Pick<ReturnType<typeof useConfirmedSaves>, 'deletions' | 'uncounted'>,
  exercises: readonly Exercise[],
) {
  const { types } = useWorkoutTypes();
  return {
    dashboard: useMemo(
      () =>
        dashboard &&
        dashboardWithChanges(
          dashboardWithoutDeleted(dashboard, deletions, exercises),
          uncounted,
          exercises,
          types,
        ),
      [dashboard, deletions, exercises, types, uncounted],
    ),
    workouts: useMemo(() => workoutsWithoutDeleted(workouts, deletions), [deletions, workouts]),
  };
}
