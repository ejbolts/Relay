import type { FinishedPreview } from './homePendingWorkouts';
import { alreadySaved } from './pendingWorkoutPreview';
import { followSplit, followsWorkouts, nextTrainingStep } from './trainingSplit';
import { addDays, shortDate } from './trainingSummary';
import type { DashboardData, TrackedWorkout, TrainingSplit, WorkoutRecommendation } from './types';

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
 * Whether a split that follows workouts moves on from the day Up next names, once the server has
 * the waiting workouts: `done`, of that day's types, are enough for it, and with all of `fresh`
 * the server doesn't name that day again. Neither is so for the other half of a mixed day done
 * the same day. The server's own, those of `saved` up to the day `seen` it answered for, brought
 * the split to `next_step`.
 */
function movesOn(
  split: TrainingSplit,
  seen: string,
  { done, fresh, saved }: Record<'done' | 'fresh' | 'saved', readonly TrackedWorkout[]>,
  today: string,
): boolean {
  const waiting = new Set(fresh.map((workout) => workout.id));
  // One whose answer was lost is in both lists, under this device's id and the server's. One that
  // was resumed is there under one id, but only the server's own copy names its session.
  const sessions = new Map(saved.map(({ id }) => [id, id]));
  for (const { id, client_session_id: session } of saved) if (session) sessions.set(id, session);
  const once = new Map(saved.map((workout) => [sessions.get(workout.id), workout]));
  const counted = [...once.values()]
    .filter((workout) => !workout.is_sample && !waiting.has(workout.id))
    .sort((left, right) => left.created_at.localeCompare(right.created_at));
  // The server's order: by start time, then as they reached it.
  const startTime = (workout: TrackedWorkout) => (workout.start_time ?? '').slice(0, 5);
  const inOrder = (items: readonly TrackedWorkout[]) =>
    [...items]
      .sort((left, right) => startTime(left).localeCompare(startTime(right)))
      .map((workout) => ({
        date: workout.workout_date,
        typeId: loggedTypeId(workout),
        timed: Boolean(workout.start_time),
      }));
  // Nothing before its latest skip matters. Without one it began on its first day or, with older
  // workouts not loaded here, on any day that leads to where the server says it stands.
  const { shift, start_date, steps } = split;
  const next = split.next_step!;
  const starts = shift
    ? [{ from: shift.from_date, step: shift.step }]
    : steps.map((_, step) => ({ from: start_date, step }));
  const start = starts.find(
    (item) => followSplit(split, { ...item, until: seen }, inOrder(counted)) === next,
  );
  // On a rest day, the Start menu names the training day after it.
  const isRest = (step: number) => steps[step].workout_type_id === null;
  const named = (step: number) =>
    isRest(next) && isRest(step) ? nextTrainingStep(split, step) : step;
  return [done, fresh].every((items) => {
    // Loaded workouts that don't lead there are older or newer than Up next: count on from it.
    const step = start
      ? followSplit(split, { ...start, until: today }, inOrder([...counted, ...items]))
      : followSplit(split, { from: start_date, step: next, until: today }, inOrder(items));
    return named(step) !== named(next);
  });
}

/**
 * Whether the workout `recommendation` names is done, or null while it still has to be.
 *
 * A split that follows workouts moves on with them, so only one the server has not counted
 * (`uncounted`) can have done it, and only if the server will name another day once it has. With
 * no split it has to be the newest: a workout added to an earlier day changes nothing about what
 * comes next. A By date split plans the same day until midnight, whatever was logged: it is done
 * once `workouts`, saved or waiting, has every type of that day.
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
  dashboard: Pick<
    DashboardData,
    'recommendation' | 'training_split' | 'history' | 'recent_workouts'
  >;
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

  const done = fresh.filter(
    (workout) => planned.includes(loggedTypeId(workout)) && workout.workout_date <= today,
  );
  const date = done
    .map((workout) => workout.workout_date)
    .sort()
    .at(-1);
  if (!date) return null;
  if (recommendation.split_name && split && split.start_date > today) return null;
  // Dashboards stored by an earlier release can lack where the split stands.
  if (recommendation.split_name && split?.next_step != null) {
    const seen = dashboard.recommendation?.scheduled_date ?? today;
    // The figures can be newer than the loaded list, as when the signal goes while Home opens.
    const saved = [...workouts, ...(dashboard.recent_workouts ?? [])];
    if (!movesOn(split, seen, { done, fresh, saved }, today)) return null;
  } else if (date < lastCountedDate) return null;
  return { date, nextAfterSync: true };
}

/** What Home's card says under a done workout while the next one is not known yet. */
export const NEXT_AFTER_SYNC = 'Your next workout shows once this syncs.';

/** The line above a done workout's name: "Done today", "Done yesterday" or "Done Mon 21 Dec". */
export function upNextDoneLabel({ date }: UpNextDone, today: string): string {
  if (date === today) return 'Done today';
  return date === addDays(today, -1) ? 'Done yesterday' : `Done ${shortDate(date)}`;
}
