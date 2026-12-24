import type { Exercise, TrackedWorkout, WorkoutSetInput } from './types';
import { localDateOf, workoutDurationMinutes } from './utils';
import type { WorkoutPause } from './workoutPause';

/** Only logged cardio contributes; suggested and unticked sets remain planned time. */
export function completedCardioDurationSeconds(
  movements: { exercise: Pick<Exercise, 'kind'>; sets: WorkoutSetInput[] }[],
): number {
  return movements.reduce(
    (total, movement) =>
      total +
      (movement.exercise.kind === 'cardio'
        ? movement.sets.reduce(
            (seconds, item) => seconds + (item.completed ? (item.duration_seconds ?? 0) : 0),
            0,
          )
        : 0),
    0,
  );
}

/** Keep a saved workout's time range consistent when its logged cardio runs longer. */
export function cardioAdjustedEndTime(start: string, end: string, cardioSeconds: number): string {
  const duration = workoutDurationMinutes(start, end);
  const cardioMinutes = Math.ceil(cardioSeconds / 60);
  if (duration === null || duration >= cardioMinutes) return end;
  const [hours, minutes] = start.split(':').map(Number);
  const endMinutes = (hours * 60 + minutes + cardioMinutes) % 1440;
  return `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
}

/**
 * A finished live workout's clock times: it ends when it was finished, and starts its saved
 * duration before that, so a clock corrected for a late start (or paused time) moves the start,
 * never the end into the future. The server derives the duration from the two times, so this
 * keeps it equal to the logged duration. None for a full day, whose times would read as zero.
 *
 * The server reads the times as starting on `workoutDate`, so a workout that started on another
 * day saves none, as a resumed workout doesn't: one dated the day it finished whose corrected
 * timer began before that midnight, one started at 00:20 for the evening before, or one logged
 * days after it was trained. Its date and duration stay as they are.
 */
export function liveWorkoutTimes(
  finishedAt: number,
  durationMinutes: number,
  workoutDate?: string,
): { start: string; end: string } | null {
  if (durationMinutes <= 0 || durationMinutes >= 1440) return null;
  const finished = new Date(finishedAt);
  const endMinutes = finished.getHours() * 60 + finished.getMinutes();
  if (workoutDate !== undefined) {
    const started = new Date(finishedAt - durationMinutes * 60_000);
    if (localDateOf(started.toISOString()) !== workoutDate) return null;
  }
  const clock = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return { start: clock((endMinutes - durationMinutes + 1440) % 1440), end: clock(endMinutes) };
}

export function completedWorkoutDurationMinutes(
  previousDurationMinutes: number,
  startedAt: number,
  endedAt: number,
  overrideMinutes: number | null,
  pausedMs = 0,
  cardioSeconds = 0,
): number {
  const elapsedSeconds = Math.max(0, Math.floor((endedAt - startedAt - pausedMs) / 1000));
  return Math.max(
    1,
    Math.ceil(cardioSeconds / 60),
    overrideMinutes ?? previousDurationMinutes + Math.round(elapsedSeconds / 60),
  );
}

/** How long after midnight a late session can still be resumed. */
export const RESUME_LATE_WORKOUT_MS = 6 * 60 * 60 * 1000;

/**
 * Whether the live clock timed the workout: it is dated the day it was started, or the evening
 * before when it was started within a few hours of midnight. Otherwise it is being logged after
 * its day, and the time spent typing it in says nothing about how long it took.
 */
export function clockTimedWorkout(startedAt: number, workoutDate: string): boolean {
  return [startedAt, startedAt - RESUME_LATE_WORKOUT_MS].some(
    (time) => localDateOf(new Date(time).toISOString()) === workoutDate,
  );
}

/**
 * Whether a live workout's running clock is its duration. A workout logged after its day has
 * none until the person sets its time.
 */
export function usesLiveClock(workout: {
  resumedWorkoutId: string | null;
  startedAt: number;
  workoutDate: string;
  durationOverrideMinutes: number | null;
  pause: WorkoutPause;
}): boolean {
  return (
    workout.resumedWorkoutId !== null ||
    workout.durationOverrideMinutes !== null ||
    workout.pause.adjustedMs !== undefined ||
    clockTimedWorkout(workout.startedAt, workout.workoutDate)
  );
}

/**
 * Resume continues a session, so it is offered for workouts from today, and for a few hours
 * after a late one that ran past midnight. Older workouts are changed with Edit instead.
 */
export function canResumeWorkout(
  workout: Pick<TrackedWorkout, 'workout_date' | 'created_at' | 'updated_at'>,
  now = Date.now(),
): boolean {
  const today = localDateOf(new Date(now).toISOString());
  if (workout.workout_date === today) return true;
  const savedAt = Math.max(Date.parse(workout.created_at), Date.parse(workout.updated_at) || 0);
  return (
    workout.workout_date === localDateOf(new Date(now - RESUME_LATE_WORKOUT_MS).toISOString()) &&
    Number.isFinite(savedAt) &&
    now - savedAt <= RESUME_LATE_WORKOUT_MS
  );
}
