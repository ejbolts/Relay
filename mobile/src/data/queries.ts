import {
  replaceEqualDeep,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  compactSnapshotPath,
  fullSnapshot,
  type SnapshotAnswer,
} from '../../../frontend/src/compactSnapshot';
import { initialHistoryStart } from '../../../frontend/src/historyWindow';
import type {
  DashboardData,
  Exercise,
  PersonalRecord,
  RoutineMovement,
  TrainingPreferences,
  WorkoutSnapshot,
  WorkoutType,
  WorkoutTypeExercises,
} from '../../../frontend/src/types';
import type { SplitPlace } from '../../../frontend/src/splitSkip';
import { upNextSession } from '../../../frontend/src/upNextSession';
import { localDate } from '../../../frontend/src/utils';
import type { WeightUnit } from '../../../frontend/src/weightUnits';
import { heatmapWithoutWorkouts, type ExerciseByName } from '../../../frontend/src/workoutDeletion';
import { DEFAULT_WORKOUT_TYPES, orderWorkoutTypes } from '../../../frontend/src/workoutTypes';
import { sessionEpoch } from '../session/sessionEpoch';
import { conditionalGet } from './conditionalReads';
import { latestServerRevision, reportServerRevision } from './serverRevision';

/**
 * Revision-governed training reads stay fresh for 10 minutes while the revision sync manager
 * invalidates them immediately whenever `workout_cache_revision` moves (local saves, WebSocket
 * pushes, foreground checks) or the calendar day rolls over. Switching tabs or reopening screens
 * hits warm memory cache instead of re-fetching unchanged data.
 */
export const TRAINING_STALE_TIME_MS = 10 * 60_000;

function savedExercisesByType(saved: WorkoutTypeExercises[]): Record<string, RoutineMovement[]> {
  return Object.fromEntries(saved.map((item) => [item.workout_type_id, item.movements]));
}

/**
 * The account data most screens share, read from the same endpoints the web app uses. Feature
 * screens add their own queries next to them; keep keys under these prefixes so a saved workout
 * refreshes everything that depends on it (see `refreshTraining`).
 */
export const queryKeys = {
  dashboard: (today: string) => ['dashboard', today] as const,
  workouts: (start: string) => ['workouts', start] as const,
  workoutTypes: ['workout-types'] as const,
  savedExercises: ['workout-type-exercises'] as const,
  exercises: ['exercises'] as const,
  trainingPreferences: ['training-preferences'] as const,
  personalRecords: ['personal-records'] as const,
};

/**
 * Your own borders and badges (features/social/collectionData) and the weekly review's
 * collection progress. Both change when training does, so `refreshTraining` reloads them.
 */
export const collectionKeys = {
  all: ['collection'] as const,
  mine: (userId: string) => ['collection', 'mine', userId] as const,
  progress: (start: string, end: string) => ['collection', 'progress', start, end] as const,
};

/**
 * Saved workouts deleted in this session (features/training/workoutDeletion), by id: those whose
 * Undo still shows, and those the server has since deleted. Every read below leaves them out, so
 * a refresh while the Undo shows can't bring one back, and a confirmed delete needs no rewrite of
 * any cached response. Kept outside the query cache, so resetting queries can't empty it, and tied
 * to the session number, so another session never reads it.
 */
let deleted: { epoch: number; ids: readonly string[] } = { epoch: -1, ids: [] };
const deletedListeners = new Set<() => void>();
const NO_IDS: readonly string[] = [];

/** Marks a workout deleted in the current session, or brings it back. */
export function setWorkoutDeleted(id: string, isDeleted: boolean) {
  const epoch = sessionEpoch();
  const ids = deleted.epoch === epoch ? deleted.ids : NO_IDS;
  const next = isDeleted
    ? ids.includes(id)
      ? ids
      : [...ids, id]
    : ids.filter((item) => item !== id);
  if (next === ids && deleted.epoch === epoch) return;
  deleted = { epoch, ids: next };
  deletedListeners.forEach((listener) => listener());
}

const deletedNow = () => (deleted.epoch === sessionEpoch() ? deleted.ids : NO_IDS);
const subscribeDeleted = (listener: () => void) => {
  deletedListeners.add(listener);
  return () => void deletedListeners.delete(listener);
};

export function useDeletedWorkouts(): readonly string[] {
  return useSyncExternalStore(subscribeDeleted, deletedNow);
}

/**
 * Where Home shows the split while a skip or its Undo is being saved (features/home/homeData).
 * Kept outside the query cache like the deleted workouts, so a read that answers meanwhile can't
 * put the old day back.
 */
let splitPlace: { epoch: number; place: SplitPlace | null } = { epoch: -1, place: null };
const splitPlaceListeners = new Set<() => void>();

export function showSplitPlace(place: SplitPlace | null) {
  splitPlace = { epoch: sessionEpoch(), place };
  splitPlaceListeners.forEach((listener) => listener());
}

const splitPlaceNow = () => (splitPlace.epoch === sessionEpoch() ? splitPlace.place : null);
const subscribeSplitPlace = (listener: () => void) => {
  splitPlaceListeners.add(listener);
  return () => void splitPlaceListeners.delete(listener);
};

/** Exercises by name from the cached library, so a calendar day is rebuilt as the server does. */
export function cachedExerciseByName(client: QueryClient): ExerciseByName {
  const byName = new Map(
    (client.getQueryData<Exercise[]>(queryKeys.exercises) ?? []).map((item) => [item.name, item]),
  );
  return (name) => byName.get(name);
}

// A dashboard shown without deleted workouts, mapped to the response it came from, so code that
// recognises a response by identity (the weekly review's just-saved workouts) still can.
const dashboardSources = new WeakMap<object, unknown>();

/**
 * While a workout is hidden: a response shown as it is keeps its own identity (the cached object,
 * as without any filter), and a filtered copy keeps its link to the response it came from.
 */
function shareDashboard(previous: unknown, next: unknown): unknown {
  const source = next && typeof next === 'object' ? dashboardSources.get(next) : undefined;
  if (!source) return replaceEqualDeep(previous, next) === previous ? previous : next;
  const shared = replaceEqualDeep(previous, next);
  if (shared && typeof shared === 'object') dashboardSources.set(shared, source);
  return shared;
}

/** The cached response a dashboard from `useDashboard` was read from. */
export function dashboardSource(dashboard: unknown): unknown {
  return (
    (dashboard && typeof dashboard === 'object' && dashboardSources.get(dashboard)) || dashboard
  );
}

export function useDashboard() {
  const today = localDate();
  const start = initialHistoryStart();
  const client = useQueryClient();
  const ids = useDeletedWorkouts();
  const place = useSyncExternalStore(subscribeSplitPlace, splitPlaceNow);
  const select = useCallback(
    (data: DashboardData): DashboardData => {
      if (!data) return data;
      const holds = (list: readonly { id?: string }[] | undefined) =>
        Array.isArray(list) && list.some((item) => ids.includes(item?.id ?? ''));
      const holdsDeleted =
        ids.length > 0 &&
        (holds(data.recent_workouts) ||
          (Array.isArray(data.heatmap) && data.heatmap.some((day) => holds(day.workouts))));
      // Untouched (same object) unless it still holds a deleted workout or the split just moved.
      if (!holdsDeleted && !place) return data;
      const shown = {
        ...data,
        ...place,
        ...(holdsDeleted && {
          heatmap: heatmapWithoutWorkouts(data.heatmap ?? [], ids, cachedExerciseByName(client)),
          recent_workouts: (data.recent_workouts ?? []).filter((item) => !ids.includes(item.id)),
        }),
      };
      dashboardSources.set(shown, data);
      return shown;
    },
    [client, ids, place],
  );
  return useQuery({
    queryKey: queryKeys.dashboard(today),
    queryFn: (context) =>
      conditionalGet<DashboardData>(
        context,
        `/api/dashboard?on_date=${today}&calendar_start=${start}`,
      ),
    staleTime: TRAINING_STALE_TIME_MS,
    // With nothing hidden or moved, exactly as before: no select, the cached object itself.
    ...(ids.length || place ? { select, structuralSharing: shareDashboard } : {}),
  });
}

/** The history window the web opens with (frontend/src/historyWindow.ts), newest first. */
export function useWorkoutHistory() {
  const start = initialHistoryStart();
  const ids = useDeletedWorkouts();
  return useQuery({
    queryKey: queryKeys.workouts(start),
    queryFn: async (context) => {
      const epoch = sessionEpoch();
      // Each exercise once (the compact form); older servers answer in full.
      const snapshot = fullSnapshot<WorkoutSnapshot>(
        await conditionalGet<SnapshotAnswer>(
          context,
          compactSnapshotPath(`/api/workouts/snapshot?start=${start}`),
        ),
      );
      // Seed the revision only when no revision is known yet, so an older in-flight snapshot
      // landing after a newer save cannot report an earlier UUID and trigger a ping-pong refresh.
      if (snapshot?.revision && latestServerRevision() === null) {
        reportServerRevision(String(snapshot.revision), epoch);
      }
      return snapshot;
    },
    staleTime: TRAINING_STALE_TIME_MS,
    select: useCallback(
      (snapshot: WorkoutSnapshot) =>
        ids.length && snapshot.workouts.some((item) => ids.includes(item.id))
          ? snapshot.workouts.filter((item) => !ids.includes(item.id))
          : snapshot.workouts,
      [ids],
    ),
  });
}

export function useWorkoutTypes() {
  return useQuery({
    queryKey: queryKeys.workoutTypes,
    queryFn: (context) => conditionalGet<WorkoutType[]>(context, '/api/workout-types'),
    placeholderData: DEFAULT_WORKOUT_TYPES,
    select: orderWorkoutTypes,
    staleTime: TRAINING_STALE_TIME_MS,
  });
}

/** Exercises saved to each workout type, keyed by type id as the web's provider keeps them. */
export function useSavedExercises() {
  return useQuery({
    queryKey: queryKeys.savedExercises,
    queryFn: (context) =>
      conditionalGet<WorkoutTypeExercises[]>(context, '/api/workout-type-exercises'),
    select: savedExercisesByType,
    staleTime: TRAINING_STALE_TIME_MS,
  });
}

export function useExercises() {
  return useQuery({
    queryKey: queryKeys.exercises,
    queryFn: (context) => conditionalGet<Exercise[]>(context, '/api/exercises'),
    staleTime: TRAINING_STALE_TIME_MS,
  });
}

export function useTrainingPreferences() {
  return useQuery({
    queryKey: queryKeys.trainingPreferences,
    queryFn: (context) => conditionalGet<TrainingPreferences>(context, '/api/training-preferences'),
    staleTime: TRAINING_STALE_TIME_MS,
  });
}

export function useWeightUnit(): WeightUnit {
  return useTrainingPreferences().data?.preferred_weight_unit ?? 'kg';
}

export function usePersonalRecords() {
  return useQuery({
    queryKey: queryKeys.personalRecords,
    queryFn: (context) =>
      conditionalGet<PersonalRecord[]>(
        context,
        '/api/personal-records?include_blocks=true&include_fresh_start=true',
      ),
    staleTime: TRAINING_STALE_TIME_MS,
  });
}

/** Up next exactly as Home shows it on the web: the shared `upNextSession` rule. */
export function useUpNext() {
  const today = localDate();
  const dashboard = useDashboard();
  const workouts = useWorkoutHistory();
  const types = useWorkoutTypes();
  const saved = useSavedExercises();
  const weightUnit = useWeightUnit();
  const session = useMemo(
    () =>
      upNextSession({
        recommendation: dashboard.data?.recommendation,
        workouts: workouts.data ?? [],
        types: types.data ?? DEFAULT_WORKOUT_TYPES,
        savedExercises: saved.data ?? {},
        today,
        weightUnit,
      }),
    [dashboard.data, workouts.data, types.data, saved.data, today, weightUnit],
  );
  return {
    ...session,
    loading: dashboard.isPending || workouts.isPending,
    error: dashboard.error ?? workouts.error,
  };
}

/**
 * After a workout is saved or deleted, refresh everything derived from training history,
 * including saved machines' last use and counts (`['machine-photos']`), which choose the
 * last-used machine and order the machine filter. Your collection reloads in the background
 * even while it isn't open, so the next look shows any border or badge the change earned; the
 * returned promise doesn't wait for it.
 */
export function refreshTraining(client: QueryClient) {
  void client.invalidateQueries({ queryKey: collectionKeys.all, refetchType: 'all' });
  return Promise.all(
    [['dashboard'], ['workouts'], queryKeys.personalRecords, ['machine-photos']].map((queryKey) =>
      client.invalidateQueries({ queryKey }),
    ),
  );
}

const TRAINING_REVISION_QUERY_KEYS = [
  ['dashboard'],
  ['workouts'],
  queryKeys.workoutTypes,
  queryKeys.savedExercises,
  queryKeys.exercises,
  queryKeys.trainingPreferences,
  queryKeys.personalRecords,
  ['machine-photos'],
  ['body'],
  // Saving, deleting or using a routine, and changing the split, move the revision too.
  ['routines'],
  ['training-split'],
] as const;

/**
 * Cancels in-flight reads and invalidates every training-revision-governed query family when the
 * server's `workout_cache_revision` moves (for example, edits on another device to workouts,
 * workout types, exercises, preferences, blocks or body check-ins). Cancelling first ensures an
 * initial fetch started before the revision bumped cannot resolve stale data as fresh.
 */
export async function refreshTrainingRevision(client: QueryClient) {
  // As after a save here: the collection reloads in the background even while it isn't open,
  // so a border or badge earned on another device shows on the next look.
  void client.invalidateQueries({ queryKey: collectionKeys.all, refetchType: 'all' });
  await Promise.all(
    TRAINING_REVISION_QUERY_KEYS.map((queryKey) => client.cancelQueries({ queryKey })),
  );
  await Promise.all(
    TRAINING_REVISION_QUERY_KEYS.map((queryKey) => client.invalidateQueries({ queryKey })),
  );
}
