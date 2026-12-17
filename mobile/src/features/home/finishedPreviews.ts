import { useMemo } from 'react';
import {
  finishedWorkoutKey,
  readFinishedWorkouts,
} from '../../../../frontend/src/finishedWorkoutQueue';
import {
  dashboardWithPreviews,
  waitingWorkoutPreviews,
  workoutsWithPreviews,
  type FinishedPreview,
} from '../../../../frontend/src/homePendingWorkouts';
import type { DashboardData, TrackedWorkout } from '../../../../frontend/src/types';
import { localDate } from '../../../../frontend/src/utils';
import { DEFAULT_WORKOUT_TYPES } from '../../../../frontend/src/workoutTypes';
import { deviceStorage } from '../../data/deviceStorage';
import { useDashboard, useExercises, useWorkoutTypes } from '../../data/queries';
import { useUser } from '../../session/SessionProvider';
import { awaitingDashboard, useJustSavedWorkouts } from '../review/justSavedWorkouts';
import { useOptionalWorkout } from '../workout/WorkoutProvider';

const NONE: readonly FinishedPreview[] = [];

/**
 * Finished workouts this phone is still sending (not refused, not already sent) and ones saved
 * since `dashboard` loaded, as previews, so Home counts a workout finished offline straight away,
 * as the web's does (frontend/src/homePendingWorkouts.ts).
 */
function useFinishedPreviews(dashboard: unknown) {
  const user = useUser();
  const queue = useOptionalWorkout()?.queue ?? null;
  const justSaved = useJustSavedWorkouts();
  const exercises = useExercises().data;
  const types = useWorkoutTypes().data ?? DEFAULT_WORKOUT_TYPES;
  // Read again whenever the queue's status changes (a workout finished, sent or refused).
  return useMemo(() => {
    if (!queue || !exercises) return { previews: NONE, types };
    const sent = new Set(queue.sent ?? []);
    const saved = awaitingDashboard(justSaved, user.id, dashboard).map((item) => item.finished);
    const waiting = queue.waiting
      ? readFinishedWorkouts(deviceStorage).filter(
          (item) => item.pendingSave.userId === user.id && !sent.has(finishedWorkoutKey(item)),
        )
      : [];
    if (!saved.length && !waiting.length) return { previews: NONE, types };
    return {
      previews: [
        ...waitingWorkoutPreviews(saved, {}, exercises, types),
        ...waitingWorkoutPreviews(waiting, queue.refusals, exercises, types),
      ],
      types,
    };
  }, [queue, exercises, types, justSaved, user.id, dashboard]);
}

/** The dashboard with this phone's finished workouts counted until the server's figures have them. */
export function useDashboardWithFinished(
  dashboard: DashboardData | undefined,
): DashboardData | undefined {
  const { previews, types } = useFinishedPreviews(dashboard);
  return useMemo(
    () =>
      dashboard && previews.length
        ? dashboardWithPreviews(dashboard, previews, types, localDate())
        : dashboard,
    [dashboard, previews, types],
  );
}

/** Loaded history with this phone's finished workouts in place until the server's has them. */
export function useWorkoutsWithFinished(
  workouts: TrackedWorkout[] | undefined,
): TrackedWorkout[] | undefined {
  const { previews } = useFinishedPreviews(useDashboard().data);
  return useMemo(
    () => (workouts && previews.length ? workoutsWithPreviews(workouts, previews) : workouts),
    [workouts, previews],
  );
}
