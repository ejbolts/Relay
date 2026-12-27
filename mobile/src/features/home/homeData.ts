import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  defaultHomeLayout,
  mergedCalendarLayout,
  type HomeLayout,
} from '../../../../frontend/src/homeLayout';
import { withMuscleSetGoal } from '../../../../frontend/src/muscleGoalEditing';
import { createSplitMoves, splitMoveFailure } from '../../../../frontend/src/splitMoves';
import type {
  DashboardData,
  SplitPosition,
  TrainingPreferences,
} from '../../../../frontend/src/types';
import { localDate } from '../../../../frontend/src/utils';
import { builtinTypeColors, DEFAULT_WORKOUT_TYPES } from '../../../../frontend/src/workoutTypes';
import { ApiError, apiGet, apiSend, relayUnreachable } from '../../data/api';
import { readJson, writeJson } from '../../data/deviceStorage';
import { queryKeys, showSplitPlace, useWorkoutTypes } from '../../data/queries';
import { sessionEpoch } from '../../session/sessionEpoch';
import { useUser } from '../../session/SessionProvider';
import { showToast } from '../../ui/Toast';

/** The account's workout types and the colour each built-in one is drawn in. */
export function useTypeColors() {
  const query = useWorkoutTypes();
  const types = query.data ?? DEFAULT_WORKOUT_TYPES;
  const categoryColors = useMemo(() => builtinTypeColors(types), [types]);
  return { types, categoryColors };
}

/**
 * Skip and its Undo, as on the web (`frontend/src/splitMoves.ts`): Home shows the new day at once,
 * and the save and Home's next read follow behind it.
 */
export function useSplitMoves() {
  const client = useQueryClient();
  const [moveSplit] = useState(() => {
    // Home is drawn anew for each sign-in.
    const session = sessionEpoch();
    return createSplitMoves({
      save: ({ step, place: { training_split } }) =>
        apiSend<SplitPosition>(`/api/training-split/position?on_date=${localDate()}`, 'PUT', {
          step,
          rest_saved: training_split?.rest_saved === true,
        }),
      show: showSplitPlace,
      saved: (place) =>
        client.setQueryData<DashboardData>(
          queryKeys.dashboard(localDate()),
          (home) => home && { ...home, ...place },
        ),
      settled: () => {
        for (const queryKey of [['dashboard'], ['training-split']])
          void client.invalidateQueries({ queryKey });
      },
      failed: (reason, move) =>
        showToast(splitMoveFailure(move, reason), undefined, { variant: 'error' }),
      signedIn: () => sessionEpoch() === session,
    });
  });
  return moveSplit;
}

export const homeKeys = { layout: ['home-layout'] as const };

/** This phone's copy of the account's layout, so Home doesn't rearrange once the server answers. */
const LAYOUT_COPY = 'relay.mobile.home-layout.v1';
type LayoutCopy = { userId: string; layout: HomeLayout };

/** How often a layout that failed to load is asked for again. */
const LAYOUT_RETRY_MS = 10_000;

/**
 * The account's saved Home layout, the one the web reads and saves. Until the server answers (or
 * while it can't be reached), Home shows this phone's last copy, or else the default layout.
 * `confirmed` waits for the server's answer, so the editor never saves an older layout over a
 * newer one. A read that couldn't reach Relay is `unreachable`, not `isError`: Home keeps showing
 * the copy or default layout without an error (the app's offline notice says why), and the read
 * is tried again until Relay answers.
 */
export function useHomeLayout() {
  const userId = useUser().id;
  const [copy] = useState(() => {
    const saved = readJson<LayoutCopy>(LAYOUT_COPY);
    return saved?.userId === userId ? mergedCalendarLayout(saved.layout) : null;
  });
  const query = useQuery({
    queryKey: homeKeys.layout,
    queryFn: async ({ signal }) => {
      const saved = mergedCalendarLayout(await apiGet<HomeLayout>('/api/home-layout', signal));
      writeJson(LAYOUT_COPY, { userId, layout: saved } satisfies LayoutCopy);
      return saved;
    },
    placeholderData: copy ?? undefined,
    // Rarely changed, and the layout editor updates it: a read from the last ten minutes is
    // current.
    staleTime: 10 * 60_000,
    // A load that failed for a reason a retry can fix (Relay couldn't be reached, or a server
    // error) asks again every so often, so "Could not load your saved layout" clears by itself
    // once Relay answers: an outage of the server alone fires no reconnect. A refusal (4xx, such
    // as an older server without layouts) won't change, so it isn't asked again, as the query's
    // own retry rule does. React Query skips the retry while offline or in the background.
    refetchInterval: (query) => {
      const { status, data, error } = query.state;
      if (status !== 'error' || data !== undefined) return false;
      return error instanceof ApiError && error.status < 500 ? false : LAYOUT_RETRY_MS;
    },
  });
  const [fallback] = useState(defaultHomeLayout);
  const unreachable = query.isError && relayUnreachable(query.error);
  return {
    ...query,
    isError: query.isError && !unreachable,
    unreachable,
    layout: query.data ?? copy ?? fallback,
    confirmed: !!query.data && !query.isPlaceholderData,
  };
}

/** Saves a layout from the editor, in the web's format. */
export function useSaveHomeLayout() {
  const client = useQueryClient();
  const userId = useUser().id;
  return useMutation({
    mutationFn: async (layout: HomeLayout) =>
      mergedCalendarLayout(await apiSend<HomeLayout>('/api/home-layout', 'PUT', layout)),
    onSuccess: (saved) => {
      client.setQueryData(homeKeys.layout, saved);
      writeJson(LAYOUT_COPY, { userId, layout: saved } satisfies LayoutCopy);
    },
  });
}

/**
 * Saves one muscle's weekly goal (`null` returns it to the default), keeping every other training
 * preference as the server last sent it. Saves run one at a time, each from the goals the one
 * before saved, so quick edits to two muscles both stick. Sets per muscle updates at once.
 */
export function useSaveMuscleGoal() {
  const client = useQueryClient();
  return useMutation({
    scope: { id: 'muscle-goals' },
    mutationFn: async ({ muscle, goal }: { muscle: string; goal: number | null }) => {
      const preferences =
        client.getQueryData<TrainingPreferences>(queryKeys.trainingPreferences) ??
        (await apiGet<TrainingPreferences>('/api/training-preferences'));
      return apiSend<TrainingPreferences>('/api/training-preferences', 'PUT', {
        ...preferences,
        weekly_muscle_set_goals: withMuscleSetGoal(
          preferences.weekly_muscle_set_goals,
          muscle,
          goal,
        ),
      });
    },
    onSuccess: (saved) => client.setQueryData(queryKeys.trainingPreferences, saved),
  });
}
