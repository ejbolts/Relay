import type { FinishedPreview } from './homePendingWorkouts';
import { alreadySaved } from './pendingWorkoutPreview';
import { followsWorkouts } from './trainingSplit';
import { addDays, shortDate } from './trainingSummary';
import type { DashboardData, TrackedWorkout, WorkoutRecommendation } from './types';

// Up next is the server's, so it can still name a workout that is already done: one this device
// has not sent yet, or on a By date split the rest of that day. Plain TypeScript with no browser
// APIs, so the native app can use the same rule.

/** The workout Up next names is done. */
export interface UpNextDone {
  /** The day it was done. */
  date: string;
  /** What comes after it is only known once the workout has synced. */
  nextAfterSync: boolean;
}

/** Every workout type Up next plans; a mixed split day has several, a rest day none. */
function plannedTypeIds(recommendation: WorkoutRecommendation): string[] {
  if (recommendation.is_rest_day || recommendation.needs_split_update) return [];
  return [
    recommendation.workout_type?.id ?? recommendation.category,
    ...(recommendation.extra_workout_types ?? []).map((type) => type.id),
  ];
}

/** A workout's type as the split counts it: its own type, or for a built-in one its category. */
function loggedTypeId(workout: TrackedWorkout): string {
  return workout.workout_type_id ?? workout.category;
}

/**
 * Whether the workout `recommendation` names is done, or null while it still has to be.
 *
 * A split that follows workouts, or no split, moves on with every workout, so only one the
 * server has not counted (`uncounted`) can have done it. It has to be the newest: a workout
 * added to an earlier day changes nothing about what comes next. As on the server, one type of a
 * mixed day is enough. A By date split plans the same day until midnight, whatever was logged:
 * it is done once `workouts`, saved or waiting, has every type of that day.
 */
export function upNextDone({
  recommendation,
  dashboard,
  uncounted,
  workouts,
  today,
}: {
  recommendation: WorkoutRecommendation | null | undefined;
  /** The server's own figures, which came with the recommendation. */
  dashboard: Pick<DashboardData, 'training_split' | 'history' | 'recent_workouts'>;
  uncounted: readonly FinishedPreview[];
  workouts: readonly TrackedWorkout[];
  today: string;
}): UpNextDone | null {
  const planned = recommendation ? plannedTypeIds(recommendation) : [];
  if (!recommendation || !planned.length) return null;
  const split = dashboard.training_split;
  const lastCountedDate = dashboard.history?.last_workout_date ?? '';
  // A save whose answer was lost can wait here while the server already counts it.
  const fresh = uncounted
    .filter(
      ({ isNew, workout }) => isNew && !alreadySaved(dashboard.recent_workouts ?? [], workout),
    )
    .map(({ workout }) => workout);

  if (recommendation.split_name && split?.enabled && !followsWorkouts(split)) {
    const date = recommendation.scheduled_date ?? today;
    if (date > today) return null;
    const logged = workouts.filter((workout) => workout.workout_date === date).map(loggedTypeId);
    if (!planned.every((typeId) => logged.includes(typeId))) return null;
    return {
      date,
      nextAfterSync: date < today && fresh.some((workout) => workout.workout_date === date),
    };
  }

  if (recommendation.split_name && split && split.start_date > today) return null;
  // The server replays a split from its start date, so an earlier workout does nothing for it.
  const since =
    recommendation.split_name && split && split.start_date > lastCountedDate
      ? split.start_date
      : lastCountedDate;
  const dates = fresh
    .filter(
      (workout) =>
        planned.includes(loggedTypeId(workout)) &&
        workout.workout_date <= today &&
        workout.workout_date >= since,
    )
    .map((workout) => workout.workout_date)
    .sort();
  const date = dates.at(-1);
  return date ? { date, nextAfterSync: true } : null;
}

/** What Home's card says under a done workout while the next one is not known yet. */
export const NEXT_AFTER_SYNC = 'Your next workout shows once this syncs.';

/** The line above a done workout's name: "Done today", "Done yesterday" or "Done Mon 21 Dec". */
export function upNextDoneLabel({ date }: UpNextDone, today: string): string {
  if (date === today) return 'Done today';
  return date === addDays(today, -1) ? 'Done yesterday' : `Done ${shortDate(date)}`;
}
