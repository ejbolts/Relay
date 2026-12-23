import type { Exercise, TrackedMovement, TrackedWorkout, WorkoutSnapshot } from './types';

/**
 * Workout snapshots in their compact form (`GET /api/workouts/snapshot?compact=1`).
 *
 * A full snapshot repeats each exercise inside every movement that uses it. The compact form sends
 * each exercise once, in an `exercises` map keyed by ID, and each movement carries `exercise_id`
 * in place of `exercise`. Servers from before the compact form ignore the option and answer in
 * full, so a client asks for it and puts the full form back together from whichever arrives.
 *
 * Pure module (no packages, no browser or native APIs) shared by web and mobile.
 */

/** The query parameter that asks for the compact form. */
export const COMPACT_SNAPSHOT_QUERY = 'compact=1';

type CompactMovement = Omit<TrackedMovement, 'exercise'> & {
  exercise?: Exercise;
  exercise_id?: string;
};

type CompactWorkout = Omit<TrackedWorkout, 'movements'> & { movements: CompactMovement[] };

/** A snapshot as either form arrives: compact (with `exercises`) or full. */
export type SnapshotAnswer = Omit<WorkoutSnapshot, 'workouts'> & {
  workouts: CompactWorkout[];
  exercises?: Record<string, Exercise>;
};

/** `path` with the compact option added to its query. */
export function compactSnapshotPath(path: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}${COMPACT_SNAPSHOT_QUERY}`;
}

/**
 * The full snapshot. A full answer comes back as it is (the same object), so a cached copy keeps
 * its identity. A compact answer that names an exercise it doesn't include is refused, as a
 * movement without its exercise can't be shown.
 */
export function fullSnapshot<T extends WorkoutSnapshot>(answer: SnapshotAnswer | T): T {
  if (!answer || typeof answer !== 'object' || !('exercises' in answer) || !answer.exercises)
    return answer as T;
  const { exercises, ...rest } = answer;
  return {
    ...rest,
    workouts: (answer.workouts ?? []).map((workout) => ({
      ...workout,
      movements: (workout.movements ?? []).map((movement) => {
        const { exercise_id: id, ...full } = movement;
        if (full.exercise) return full as TrackedMovement;
        const exercise = id === undefined ? undefined : exercises[id];
        if (!exercise) throw new Error('The workout history arrived without one of its exercises.');
        return { ...full, exercise };
      }),
    })),
  } as unknown as T;
}
