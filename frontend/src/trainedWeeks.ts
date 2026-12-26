import { weekStartFor } from './trainingSummary';
import type { TrackedWorkout } from './types';

/** Weeks of training before the first block is worth offering at all. */
export const WEEKS_BEFORE_FIRST_BLOCK = 4;

/** The person's own workouts, without the samples. */
export const ownWorkouts = (workouts: TrackedWorkout[]) =>
  workouts.filter((workout) => !workout.is_sample);

/**
 * How many different weeks hold at least one of the person's own workouts. Weeks start on
 * `weekStartDay` (Date#getDay numbering), so they match the weeks the rest of the app shows.
 */
export function trainedWeeks(workouts: TrackedWorkout[], weekStartDay = 1): number {
  return new Set(
    ownWorkouts(workouts).map((workout) => weekStartFor(workout.workout_date, weekStartDay)),
  ).size;
}
