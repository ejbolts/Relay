import { useEffect, useState } from 'react';
import { api } from './api';
import { borderImpactWarning } from './borderImpact';
import { isPendingWorkoutId } from './pendingWorkoutPreview';

/**
 * The warning for a workout's delete confirmation, read while `workoutId` is set (while the
 * confirmation is open). It stays null until the server answers, and when it can't: the
 * confirmation never waits on it.
 */
export function useBorderImpactWarning(workoutId: string | null): string | null {
  const [read, setRead] = useState<{ workoutId: string; warning: string | null } | null>(null);

  useEffect(() => {
    // A workout the server hasn't confirmed yet has no history to cost.
    if (!workoutId || isPendingWorkoutId(workoutId)) return;
    let current = true;
    api.workoutBorderImpact(workoutId).then(
      (impact) => {
        if (current) setRead({ workoutId, warning: borderImpactWarning(impact) });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [workoutId]);

  return workoutId && read?.workoutId === workoutId ? read.warning : null;
}
