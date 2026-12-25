import type { Exercise, TrackedWorkout, WorkoutSetInput } from './types';
import { localDateOf, workoutDurationMinutes } from './utils';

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
 * The server reads the times as starting on `workoutDate`, and the order of a day's workouts goes
 * by the start (see `workoutOrder.ts`). So a workout that didn't start on its date saves no clock
 * times, as a resumed workout doesn't; its date and duration stay as they are. That is one typed in
 * for another day, whose clock only says when it was typed, and one whose timer started at 00:10
 * and was corrected to begin at 23:45.
 *
 * Time that was paused or taken off can move the start of a workout past midnight. It then keeps
 * the start its timer had, `startedAt`, and ends its duration after that.
 */
export function liveWorkoutTimes(
  finishedAt: number,
  durationMinutes: number,
  workoutDate?: string,
  startedAt = finishedAt,
): { start: string; end: string } | null {
  if (durationMinutes <= 0 || durationMinutes >= 1440) return null;
  const finished = new Date(finishedAt);
  let start = finished.getHours() * 60 + finished.getMinutes() - durationMinutes;
  const day = new Date(finished.getFullYear(), finished.getMonth(), finished.getDate());
  if (start < 0) day.setDate(day.getDate() - 1);
  if (workoutDate !== undefined && workoutDate !== localDateOf(day.toISOString())) {
    const timer = new Date(startedAt);
    if (timer >= day || workoutDate !== localDateOf(timer.toISOString())) return null;
    start = timer.getHours() * 60 + timer.getMinutes();
  }
  const clock = (minutes: number) => {
    const time = (minutes + 1440) % 1440;
    return `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
  };
  return { start: clock(start), end: clock(start + durationMinutes) };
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
