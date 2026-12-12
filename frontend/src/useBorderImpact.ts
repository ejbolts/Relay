import { useEffect, useState } from 'react';
import { api } from './api';
import { workoutLoss, type WorkoutLoss } from './borderImpact';
import { isPendingWorkoutId } from './pendingWorkoutPreview';

/** An unanswered request must never be interpreted as permission to delete. */
export function useBorderImpact(workoutId: string | null) {
  const [attempt, setAttempt] = useState(0);
  const [read, setRead] = useState<{
    id: string;
    attempt: number;
    loss: WorkoutLoss | null;
  } | null>(null);
  const id = workoutId && !isPendingWorkoutId(workoutId) ? workoutId : null;
  // Forget a previous confirmation, even when the same workout is opened again.
  if (read && read.id !== id) setRead(null);
  useEffect(() => {
    if (!id) return;
    let current = true;
    api.workoutBorderImpact(id).then(
      (impact) => {
        if (current) setRead({ id, attempt, loss: workoutLoss(impact) });
      },
      () => {
        if (current) setRead({ id, attempt, loss: null });
      },
    );
    return () => {
      current = false;
    };
  }, [id, attempt]);
  const result = read?.id === id && read.attempt === attempt ? read : null;
  return {
    loss: result?.loss,
    pending: !!id && !result,
    failed: !!result && !result.loss,
    retry: () => setAttempt((n) => n + 1),
  };
}
