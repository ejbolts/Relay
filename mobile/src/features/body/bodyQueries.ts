import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { BodyCheckInApi, BodyCheckInPayload } from '../../../../frontend/src/bodyCheckInUndo';
import type { BodySizeLog } from '../../../../frontend/src/bodySizes';
import type {
  BodyMeasurement,
  BodyWeightGoal,
  BodyWeightGoalInput,
} from '../../../../frontend/src/types';
import { apiSend } from '../../data/api';
import { conditionalGet } from '../../data/conditionalReads';
import { queryKeys, TRAINING_STALE_TIME_MS } from '../../data/queries';
import { keptCopyUpdatedAt } from '../workout/offlineQueries';
import {
  bodyCheckInQueueActive,
  deleteBodyCheckIn,
  fetchBodyMeasurements,
  localBodyMeasurements,
  saveBodyCheckIn,
} from './bodyCheckInQueue';

/**
 * Body's reads, shared with Home's body cards, all under `body` so one refresh updates every
 * screen showing a check-in. Check-ins come newest first, as the server sends them.
 */
export const bodyKeys = {
  all: ['body'] as const,
  measurements: ['body', 'measurements'] as const,
  goals: ['body', 'goals'] as const,
  sizes: ['body', 'sizes'] as const,
};

/** Check-ins with any still waiting on this phone; the phone's copy fills in while offline. */
export function useBodyMeasurements() {
  return useQuery({
    queryKey: bodyKeys.measurements,
    queryFn: ({ signal }) => fetchBodyMeasurements(signal),
    staleTime: TRAINING_STALE_TIME_MS,
    initialData: () => localBodyMeasurements() ?? undefined,
    // Current while it was read at the server's training revision; otherwise read again.
    initialDataUpdatedAt: () => keptCopyUpdatedAt(bodyKeys.measurements),
  });
}

export function useBodyGoals() {
  return useQuery({
    queryKey: bodyKeys.goals,
    queryFn: (context) => conditionalGet<BodyWeightGoal[]>(context, '/api/body-weight-goals'),
    staleTime: TRAINING_STALE_TIME_MS,
  });
}

export function useBodySizes() {
  return useQuery({
    queryKey: bodyKeys.sizes,
    queryFn: (context) => conditionalGet<BodySizeLog[]>(context, '/api/body-sizes'),
    staleTime: TRAINING_STALE_TIME_MS,
  });
}

/**
 * After a check-in changes, refresh Body, Home's body cards, Training's bodyweight lookups (which
 * share `bodyKeys.measurements`) and the records the server rebuilds from bodyweight.
 */
export function refreshBodyMeasurements(client: QueryClient) {
  return Promise.all(
    [bodyKeys.measurements, queryKeys.personalRecords].map((queryKey) =>
      client.invalidateQueries({ queryKey }),
    ),
  );
}

/**
 * The check-in calls the web's shared Undo rules use (frontend/src/bodyCheckInUndo.ts). As on
 * the web, saves and deletions go to the phone's queue first and are sent from there.
 */
export const bodyCheckInApi: BodyCheckInApi = {
  saveBodyMeasurement: async (payload: BodyCheckInPayload) =>
    bodyCheckInQueueActive()
      ? saveBodyCheckIn(payload)
      : apiSend<BodyMeasurement>('/api/body-measurements', 'POST', payload),
  deleteBodyMeasurement: async (id: string) =>
    bodyCheckInQueueActive()
      ? deleteBodyCheckIn(id)
      : apiSend<void>(`/api/body-measurements/${id}`, 'DELETE'),
  listBodyMeasurements: async () => localBodyMeasurements() ?? fetchBodyMeasurements(),
};

export const bodyGoalApi = {
  create: (payload: BodyWeightGoalInput) =>
    apiSend<BodyWeightGoal>('/api/body-weight-goals', 'POST', payload),
  update: (id: string, payload: BodyWeightGoalInput) =>
    apiSend<BodyWeightGoal>(`/api/body-weight-goals/${id}`, 'PUT', payload),
  remove: (id: string) => apiSend<void>(`/api/body-weight-goals/${id}`, 'DELETE'),
};

export const bodySizeApi = {
  save: (payload: BodySizeLog) => apiSend<BodySizeLog>('/api/body-sizes', 'PUT', payload),
  remove: (date: string) => apiSend<void>(`/api/body-sizes/${date}`, 'DELETE'),
};
