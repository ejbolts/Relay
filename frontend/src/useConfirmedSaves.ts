import { useMemo, useRef, useState } from 'react';
import {
  afterServerAnswer,
  deletedSave,
  ON_ITS_WAY,
  readConfirmedSaves,
  withConfirmedSave,
  writeConfirmedSaves,
  type ConfirmedSave,
  type ConfirmingRead,
} from './confirmedSaves';
import type { TrackedWorkout } from './types';
import { keepConfirmedSaves } from './workoutHistory';

/** The saves the server confirmed that its lists or figures on this device may not hold yet. */
export function useConfirmedSaves(userId: string | null) {
  const [saves, setSaves] = useState<readonly ConfirmedSave[]>([]);
  // Read between renders: an answer can arrive before the last change is on screen.
  const savesRef = useRef(saves);
  // The reads the server answered during this visit, by the latest refresh that did.
  const answeredRef = useRef<Partial<Record<ConfirmingRead, number>>>({});
  // One write at a time, after what an earlier visit left has been read.
  const storedRef = useRef<Promise<void>>(undefined);

  const actions = useMemo(() => {
    const change = (next: readonly ConfirmedSave[]) => {
      if (next === savesRef.current) return;
      savesRef.current = next;
      setSaves(next);
      storedRef.current = (storedRef.current ?? Promise.resolve()).then(() =>
        writeConfirmedSaves(savesRef.current, userId),
      );
    };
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
       * Keeps a workout out of sight while its deletion is on its way. Call the answer once that
       * has ended: with the refresh under way, or with null when the server did not confirm it.
       */
      deleting: (workout: TrackedWorkout): ((refresh: number | null) => void) => {
        const note = deletedSave(workout, ON_ITS_WAY);
        change([...savesRef.current, note]);
        return (refresh) => {
          const others = savesRef.current.filter((save) => save !== note);
          change(
            refresh === null ? others : withConfirmedSave(others, deletedSave(workout, refresh)),
          );
        };
      },
      /** The server itself answered `read` in this refresh. */
      serverAnswered: (read: ConfirmingRead, refresh: number) => {
        answeredRef.current[read] = refresh;
        change(afterServerAnswer(savesRef.current, read, refresh));
      },
      /** A list that can be older than these saves, with the saved and without the deleted. */
      keptIn: (list: TrackedWorkout[]): TrackedWorkout[] => {
        const unlisted = savesRef.current.filter((save) => save.unlisted);
        // One still on its way can be refused, so only the screens leave it out.
        const gone = unlisted.filter((save) => save.deleted && save.refresh !== ON_ITS_WAY);
        return keepConfirmedSaves(
          gone.length
            ? list.filter((workout) => !gone.some((save) => save.workout.id === workout.id))
            : list,
          unlisted.filter((save) => !save.deleted).map((save) => save.workout),
        );
      },
    };
  }, [userId]);
  const uncounted = useMemo(() => saves.filter((save) => save.uncounted && !save.deleted), [saves]);
  const deleted = useMemo(() => saves.filter((save) => save.deleted), [saves]);
  return { ...actions, uncounted, deleted };
}
