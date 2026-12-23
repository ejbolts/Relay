import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  compactSnapshotPath,
  fullSnapshot,
  type SnapshotAnswer,
} from '../../../../frontend/src/compactSnapshot';
import {
  appendOlderWorkouts,
  hasOlderHistory,
  initialHistoryStart,
  olderHistoryWindow,
  prependOlderDays,
} from '../../../../frontend/src/historyWindow';
import type {
  CardioOverview,
  ExerciseLibrarySummary,
  ExerciseProgress,
  HeatmapDay,
  TrackedWorkout,
  WorkoutSnapshot,
} from '../../../../frontend/src/types';
import { apiGet } from '../../data/api';
import { TRAINING_STALE_TIME_MS, useDashboard, useWorkoutHistory } from '../../data/queries';
import { bodyKeys, useBodyMeasurements } from '../body/bodyQueries';

export { useBodyMeasurements };

/**
 * Training's own reads. History and progress keys sit under `workouts`, so `refreshTraining`
 * refreshes them after a workout is saved. `library` shares `exerciseKeys.library(null)` and
 * `measurements` shares `bodyKeys.measurements`, so Home, Training and Body never fetch duplicates.
 */
export const trainingKeys = {
  older: (start: string) => ['workouts', 'older', start] as const,
  workout: (id: string) => ['workouts', 'detail', id] as const,
  library: ['workouts', 'progress', 'library', 'all'] as const,
  progress: (id: string) => ['workouts', 'progress', id] as const,
  cardio: ['workouts', 'cardio'] as const,
  measurements: bodyKeys.measurements,
};

type OlderPage = {
  start: string;
  workouts: TrackedWorkout[];
  heatmap: HeatmapDay[];
};

/** Workouts and calendar days for a window older than the one loaded at startup. */
async function olderPage(start: string, signal: AbortSignal): Promise<OlderPage> {
  const window = olderHistoryWindow(start);
  const query = `start=${window.start}&end=${window.end}`;
  const [snapshot, heatmap] = await Promise.all([
    apiGet<SnapshotAnswer>(compactSnapshotPath(`/api/workouts/snapshot?${query}`), signal).then(
      (answer) => fullSnapshot<WorkoutSnapshot>(answer),
    ),
    apiGet<HeatmapDay[]>(`/api/calendar?${query}`, signal),
  ]);
  return { start: window.start, workouts: snapshot.workouts, heatmap };
}

/**
 * The training log as the web's Training tab holds it: the recent window first, then older
 * months, six at a time, read only when the calendar or the session list reaches them
 * (frontend/src/historyWindow.ts).
 */
export function useTrainingHistory() {
  const initialStart = initialHistoryStart();
  const recent = useWorkoutHistory();
  const dashboard = useDashboard();
  const summary = dashboard.data?.history ?? null;
  const [requested, setRequested] = useState(false);
  const older = useInfiniteQuery({
    queryKey: trainingKeys.older(initialStart),
    enabled: requested,
    initialPageParam: initialStart,
    queryFn: ({ pageParam, signal }) => olderPage(pageParam, signal),
    getNextPageParam: (last) => (hasOlderHistory(last.start, summary) ? last.start : undefined),
    staleTime: TRAINING_STALE_TIME_MS,
  });
  const pages = older.data?.pages;
  const historyStart = pages?.at(-1)?.start ?? initialStart;
  const workouts = useMemo(
    () =>
      (pages ?? []).reduce(
        (loaded, page) => appendOlderWorkouts(loaded, page.workouts),
        recent.data ?? [],
      ),
    [pages, recent.data],
  );
  const heatmap = useMemo(
    () =>
      (pages ?? []).reduce(
        (loaded, page) => prependOlderDays(loaded, page.heatmap),
        dashboard.data?.heatmap ?? [],
      ),
    [pages, dashboard.data?.heatmap],
  );
  const hasOlder = hasOlderHistory(historyStart, summary);
  const loadingOlder = older.isFetching;
  const { fetchNextPage } = older;
  const loadOlder = () => {
    if (!hasOlder || loadingOlder) return;
    if (!requested) setRequested(true);
    else void fetchNextPage();
  };
  return {
    workouts,
    heatmap,
    summary,
    historyStart,
    hasOlder,
    loadingOlder,
    olderError: older.isError ? 'Could not load older workouts.' : null,
    retryOlder: () => void older.refetch(),
    loadOlder,
    loading: recent.isPending || dashboard.isPending,
    error: recent.error ?? dashboard.error,
    refreshing: recent.isRefetching || dashboard.isRefetching,
    refresh: () => Promise.all([recent.refetch(), dashboard.refetch(), older.refetch()]),
  };
}

function cachedWorkoutEntry(
  client: QueryClient,
  id: string,
): { workout: TrackedWorkout; updatedAt: number } | undefined {
  let best: { workout: TrackedWorkout; updatedAt: number } | undefined;
  for (const [queryKey, data] of client.getQueriesData<unknown>({ queryKey: ['workouts'] })) {
    if (!data || typeof data !== 'object') continue;
    const state = client.getQueryState(queryKey);
    // Never treat an invalidated or offline-seeded (updatedAt === 0) snapshot as fresh detail data.
    const updatedAt = state && !state.isInvalidated ? state.dataUpdatedAt : 0;
    let match: TrackedWorkout | undefined;
    if ('workouts' in data && Array.isArray((data as WorkoutSnapshot).workouts)) {
      match = (data as WorkoutSnapshot).workouts.find((item) => item.id === id);
    } else if ('pages' in data && Array.isArray((data as InfiniteData<OlderPage>).pages)) {
      for (const page of (data as InfiniteData<OlderPage>).pages) {
        match = page.workouts?.find((item) => item.id === id);
        if (match) break;
      }
    }
    if (match && (!best || updatedAt > best.updatedAt)) {
      best = { workout: match, updatedAt };
    }
  }
  return best;
}

/** One saved workout, for a session opened from a calendar day or an exercise. */
export function useSavedWorkout(id: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: trainingKeys.workout(id),
    queryFn: ({ signal }) => apiGet<TrackedWorkout>(`/api/workouts/${id}`, signal),
    staleTime: TRAINING_STALE_TIME_MS,
    initialData: () => cachedWorkoutEntry(client, id)?.workout,
    initialDataUpdatedAt: () => cachedWorkoutEntry(client, id)?.updatedAt ?? 0,
  });
}

/** Each strength exercise's sessions, latest estimate and recent trend, for the library. */
export function useExerciseLibrary() {
  return useQuery({
    queryKey: trainingKeys.library,
    queryFn: ({ signal }) => apiGet<ExerciseLibrarySummary[]>('/api/progress', signal),
    staleTime: TRAINING_STALE_TIME_MS,
  });
}

export function useExerciseProgress(id: string) {
  return useQuery({
    queryKey: trainingKeys.progress(id),
    queryFn: ({ signal }) => apiGet<ExerciseProgress>(`/api/progress/${id}`, signal),
    staleTime: TRAINING_STALE_TIME_MS,
  });
}

export function useCardioOverview(enabled = true) {
  return useQuery({
    queryKey: trainingKeys.cardio,
    queryFn: ({ signal }) => apiGet<CardioOverview>('/api/cardio', signal),
    enabled,
    staleTime: TRAINING_STALE_TIME_MS,
  });
}
