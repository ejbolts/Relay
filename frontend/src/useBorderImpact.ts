import { useEffect, useState } from 'react';
import { api } from './api';
import { lostBorders, type LostBorder } from './borderImpact';
import { isPendingWorkoutId } from './pendingWorkoutPreview';

/**
 * The borders deleting a workout would take away, read while `workoutId` is set (while its delete
 * confirmation is open). It stays null until the server answers, and when it can't: the
 * confirmation never waits on it. An answer is kept, so asking again shows it straight away while
 * it is read again.
 */
export function useBorderImpact(workoutId: string | null): LostBorder[] | null {
  const [read, setRead] = useState<{ workoutId: string; borders: LostBorder[] } | null>(null);

  useEffect(() => {
    // A workout the server hasn't confirmed yet has no history to cost.
    if (!workoutId || isPendingWorkoutId(workoutId)) return;
    let current = true;
    api.workoutBorderImpact(workoutId).then(
      (impact) => {
        if (current) setRead({ workoutId, borders: lostBorders(impact) });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [workoutId]);

  return workoutId && read?.workoutId === workoutId ? read.borders : null;
}
