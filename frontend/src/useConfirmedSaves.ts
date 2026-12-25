import { useMemo, useRef, useState } from 'react';
import {
  afterServerAnswer,
  readConfirmedSaves,
  withConfirmedSave,
  writeConfirmedSaves,
  type ConfirmedSave,
  type ConfirmingRead,
} from './confirmedSaves';
import type { TrackedWorkout } from './types';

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
      /** The workout was deleted. */
      remove: (workoutId: string) => {
        const next = savesRef.current.filter((save) => save.workout.id !== workoutId);
        if (next.length !== savesRef.current.length) change(next);
      },
      /** The server itself answered `read` in this refresh. */
      serverAnswered: (read: ConfirmingRead, refresh: number) => {
        answeredRef.current[read] = refresh;
        change(afterServerAnswer(savesRef.current, read, refresh));
      },
      /** The confirmed saves the server has not listed yet, for a list that can be older. */
      unlisted: (): TrackedWorkout[] =>
        savesRef.current.filter((save) => save.unlisted).map((save) => save.workout),
    };
  }, [userId]);
  const uncounted = useMemo(() => saves.filter((save) => save.uncounted), [saves]);
  return { ...actions, uncounted };
}
