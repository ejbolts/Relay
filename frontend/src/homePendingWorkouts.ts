import { finishedWorkoutKey, type FinishedWorkout } from './finishedWorkoutQueue';
import {
  dashboardWithPreview,
  pendingWorkoutPreview,
  workoutsWithPreview,
} from './pendingWorkoutPreview';
import type { DashboardData, Exercise, TrackedWorkout, WorkoutType } from './types';

// Finished workouts this device is still sending count on Home and in History straight away, as
// if saved, so a workout finished offline is never missing from the week's figures. Plain
// TypeScript: the web (App.tsx) and the native app's Home both use it.

/** A finished workout as Home and History show it before the server's figures include it. */
export interface FinishedPreview {
  workout: TrackedWorkout;
  /** A new workout, rather than a saved one resumed and finished again. */
  isNew: boolean;
}

/**
 * The finished workouts waiting to be sent, as previews. One the server refused waits for review
 * and is not shown as saved; one whose exercises are not loaded is left out rather than shown in
 * part.
 */
export function waitingWorkoutPreviews(
  items: readonly FinishedWorkout[],
  refusals: Readonly<Record<string, unknown>>,
  exercises: Exercise[],
  workoutTypes: WorkoutType[],
): FinishedPreview[] {
  return items.flatMap((finished) => {
    if (finishedWorkoutKey(finished) in refusals) return [];
    const workout = pendingWorkoutPreview(finished.pendingSave, exercises, workoutTypes);
    return workout ? [{ workout, isNew: finished.pendingSave.workoutId === null }] : [];
  });
}

/** Loaded history with each preview in place, newest first. */
export function workoutsWithPreviews(
  workouts: TrackedWorkout[],
  previews: readonly FinishedPreview[],
): TrackedWorkout[] {
  return previews.reduce(
    (current, preview) => workoutsWithPreview(current, preview.workout),
    workouts,
  );
}

/**
 * Home's figures with each preview counted, until the server's dashboard includes it. A workout
 * the dashboard already has (its save's answer was lost) is not counted twice.
 */
export function dashboardWithPreviews(
  dashboard: DashboardData,
  previews: readonly FinishedPreview[],
  workoutTypes: WorkoutType[],
  today: string,
): DashboardData {
  return previews.reduce(
    (current, preview) =>
      dashboardWithPreview(current, preview.workout, workoutTypes, today, preview.isNew),
    dashboard,
  );
}
