import type { TrackedWorkout } from './types';

/** What puts a session in its place: `start_time` can be missing from data saved long ago. */
type DatedWorkout = Pick<TrackedWorkout, 'id' | 'workout_date' | 'created_at'> &
  Partial<Pick<TrackedWorkout, 'start_time'>>;

const compare = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0);

const asSaved = (left: DatedWorkout, right: DatedWorkout) =>
  compare(left.workout_date, right.workout_date) ||
  compare(left.created_at, right.created_at) ||
  compare(left.id, right.id);

/**
 * Sessions in the order they were done. Of two on one day the one that started first comes first;
 * `created_at` alone doesn't say, because a morning session typed in that evening is saved after
 * the evening's own. A session without a start time, such as a run from the cardio form, keeps the
 * place it was saved in: the day's timed sessions are sorted among the places they hold.
 *
 * The server has the same rule (backend/app/workout_order.py); workoutOrderCases.json checks both.
 * Records don't use it: they are earned in the order sessions were saved (see workoutPr.ts).
 */
export function oldestFirst<T extends DatedWorkout>(workouts: Iterable<T>): T[] {
  const ordered = [...workouts].sort(asSaved);
  const timed = new Map<string, number[]>();
  ordered.forEach((workout, place) => {
    if (!workout.start_time) return;
    const places = timed.get(workout.workout_date);
    if (places) places.push(place);
    else timed.set(workout.workout_date, [place]);
  });
  for (const places of timed.values()) {
    if (places.length < 2) continue;
    const started = places
      .map((place) => ordered[place])
      .sort((left, right) => compare(left.start_time!, right.start_time!));
    places.forEach((place, index) => {
      ordered[place] = started[index];
    });
  }
  return ordered;
}

/** Sessions with the last one done first (see `oldestFirst`). */
export function newestFirst<T extends DatedWorkout>(workouts: Iterable<T>): T[] {
  return oldestFirst(workouts).reverse();
}
