import { captureAccountCacheScope } from './accountCacheScope';
import type { FinishedWorkout } from './finishedWorkoutQueue';
import { readOffline, writeOffline } from './offlineStore';
import { calendarDay, placeDay } from './pendingWorkoutPreview';
import { isStrengthWorkout } from './trainingSummary';
import type { DashboardData, Exercise, HeatmapDay, TrackedWorkout, WorkoutType } from './types';
import { heatmapWithoutWorkouts } from './workoutDeletion';

// A save leaves the finished-workout queue as soon as the server confirms it, but the lists and
// figures on this device can be older than that until the server has answered them again. Until
// then its workout is noted here, on screen and on the device, so it never disappears: not when
// the app opens while the save is on its way, and not when it opens again without signal.

/** A saved workout the server confirmed, while an answer that includes it is still awaited. */
export interface ConfirmedSave {
  workout: TrackedWorkout;
  /** What was sent, for the muscles Home counts; null when Home needs nothing added. */
  finished: FinishedWorkout | null;
  /** A new workout, rather than a saved one resumed and finished again. */
  isNew: boolean;
  /** The server has not listed it since. */
  unlisted: boolean;
  /** The server's dashboard has not counted it since. */
  uncounted: boolean;
  /** The workout was deleted: it stays away until the server's answers no longer hold it. */
  deleted?: boolean;
  /**
   * The refresh under way when it was confirmed. Only a later one is sure to include it.
   * A deletion the server has not confirmed yet has `ON_ITS_WAY`, so none includes it.
   */
  refresh: number;
}

export const ON_ITS_WAY = Infinity;

/** The note of a workout deleted on this device. */
export function deletedSave(workout: TrackedWorkout, refresh: number): ConfirmedSave {
  return {
    workout,
    finished: null,
    isNew: false,
    unlisted: true,
    uncounted: true,
    deleted: true,
    refresh,
  };
}

/** A list that can be older than these deletions, without the workouts they removed. */
export function workoutsWithoutDeleted(
  workouts: TrackedWorkout[],
  deletions: readonly ConfirmedSave[],
): TrackedWorkout[] {
  const gone = new Set(deletions.flatMap((item) => (item.unlisted ? [item.workout.id] : [])));
  return workouts.some(({ id }) => gone.has(id))
    ? workouts.filter(({ id }) => !gone.has(id))
    : workouts;
}

/**
 * The same for the dashboard: off their days, the recent workouts and the totals. Its other
 * figures follow with the server's answer.
 */
export function dashboardWithoutDeleted(
  dashboard: DashboardData,
  deletions: readonly ConfirmedSave[],
  exercises: readonly Exercise[],
): DashboardData {
  // Dashboards cached by earlier releases can lack newer lists.
  const { heatmap = [], recent_workouts: recent, history } = dashboard;
  const held = deletions.filter(
    ({ uncounted, workout }) =>
      uncounted && heatmap.some((day) => day.workouts?.some(({ id }) => id === workout.id)),
  );
  if (!held.length) return dashboard;
  const ids = held.map(({ workout }) => workout.id);
  const strength = held.filter(({ workout }) => isStrengthWorkout(workout)).length;
  return {
    ...dashboard,
    heatmap: heatmapWithoutWorkouts(heatmap, ids, (name) =>
      exercises.find((exercise) => exercise.name === name),
    ),
    ...(recent && { recent_workouts: recent.filter(({ id }) => !ids.includes(id)) }),
    ...(history && {
      history: {
        ...history,
        total_workouts: history.total_workouts - held.length,
        ...(history.strength_workouts != null && {
          strength_workouts: history.strength_workouts - strength,
        }),
      },
    }),
  };
}

/** The calendar with a workout as it was saved since, on its day and at its place there. */
function heatmapWithChange(
  heatmap: HeatmapDay[],
  workout: TrackedWorkout,
  exercises: readonly Exercise[],
  types: WorkoutType[],
): HeatmapDay[] {
  const isIt = ({ id }: { id: string }) => id === workout.id;
  const before = heatmap.find((day) => day.workouts?.some(isIt));
  if (!before) return heatmap;
  const rest = heatmapWithoutWorkouts(heatmap, [workout.id], (name) =>
    exercises.find((exercise) => exercise.name === name),
  );
  const date = workout.workout_date;
  const day = calendarDay(
    rest.find((item) => item.workout_date === date),
    workout,
    types,
  );
  const changed = day.workouts.find(isIt)!;
  const others = day.workouts.filter((item) => !isIt(item));
  if (before.workout_date !== date) return placeDay(rest, day);
  // The bodyweight of that day comes from the server and stays the same.
  const known = before.workouts.find(isIt)!.exercises ?? [];
  const bodyweight = (name: string) =>
    known.find((item) => item.exercise_name === name)?.bodyweight_kg ?? null;
  others.splice(before.workouts.findIndex(isIt), 0, {
    ...changed,
    exercises: changed.exercises.map((item) => ({
      ...item,
      bodyweight_kg: item.bodyweight_kg ?? bodyweight(item.exercise_name),
    })),
  });
  return placeDay(rest, { ...day, workouts: others });
}

/**
 * A dashboard that can be older than these changes to saved workouts, with its calendar as they
 * were saved. Its other figures follow with the server's answer.
 */
export function dashboardWithChanges(
  dashboard: DashboardData,
  saves: readonly ConfirmedSave[],
  exercises: readonly Exercise[],
  types: WorkoutType[],
): DashboardData {
  const { heatmap } = dashboard;
  if (!heatmap) return dashboard;
  const next = saves.reduce(
    (days, save) => (save.isNew ? days : heatmapWithChange(days, save.workout, exercises, types)),
    heatmap,
  );
  return next === heatmap ? dashboard : { ...dashboard, heatmap: next };
}

/** The reads that can include a confirmed save. */
export type ConfirmingRead = 'dashboard' | 'workouts';

/** `saves` with a newly confirmed one. An edit keeps what Home still has to count. */
export function withConfirmedSave(
  saves: readonly ConfirmedSave[],
  save: ConfirmedSave,
): ConfirmedSave[] {
  const earlier = saves.find((item) => item.workout.id === save.workout.id);
  const edits = !save.finished && !save.deleted;
  const counting = earlier?.uncounted && !earlier.deleted && edits ? earlier : save;
  return [
    ...saves.filter((item) => item.workout.id !== save.workout.id),
    { ...counting, workout: save.workout, unlisted: save.unlisted, refresh: save.refresh },
  ];
}

/** What is still awaited once the server answered `read` in `refresh`. */
export function afterServerAnswer(
  saves: readonly ConfirmedSave[],
  read: ConfirmingRead,
  refresh: number,
): readonly ConfirmedSave[] {
  const awaited = read === 'workouts' ? 'unlisted' : 'uncounted';
  const included = (save: ConfirmedSave) => save[awaited] && save.refresh < refresh;
  if (!saves.some(included)) return saves;
  return saves
    .map((save) => (included(save) ? { ...save, [awaited]: false } : save))
    .filter((save) => save.unlisted || save.uncounted);
}

const KEY = 'confirmed-saves-v1';

type StoredSave = Omit<ConfirmedSave, 'refresh'>;

function isStoredSave(value: unknown): value is StoredSave {
  const save = value as Partial<StoredSave> | null;
  return (
    typeof save === 'object' &&
    save !== null &&
    typeof save.workout?.id === 'string' &&
    Array.isArray(save.workout.movements) &&
    typeof save.isNew === 'boolean' &&
    typeof save.unlisted === 'boolean' &&
    typeof save.uncounted === 'boolean'
  );
}

/** The saves noted during an earlier visit, which every refresh of this one can include. */
export async function readConfirmedSaves(userId: string | null): Promise<ConfirmedSave[]> {
  if (!userId) return [];
  const stored = (await readOffline<unknown>(KEY, userId))?.value;
  return Array.isArray(stored)
    ? stored.filter(isStoredSave).map((save) => ({ ...save, refresh: 0 }))
    : [];
}

/** Notes `saves` for the signed-in account. Signing out clears the note with its other copies. */
export async function writeConfirmedSaves(
  saves: readonly ConfirmedSave[],
  userId: string | null,
): Promise<void> {
  const scope = captureAccountCacheScope();
  if (!userId || scope.owner !== userId) return;
  // A deletion sent as the app closes is noted before its answer: the next visit's first answer
  // from the server shows whether it was taken.
  const stored = saves.map(
    ({ workout, finished, isNew, unlisted, uncounted, deleted }): StoredSave => ({
      workout,
      finished,
      isNew,
      unlisted,
      uncounted,
      ...(deleted && { deleted }),
    }),
  );
  await writeOffline(KEY, stored, userId, scope.isCurrent);
}
