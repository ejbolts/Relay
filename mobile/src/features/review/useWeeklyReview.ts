import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { weeklyReviewShownThisWeek } from '../../../../frontend/src/appNoticeRules';
import type { CardioWeek, CollectionProgress } from '../../../../frontend/src/types';
import { localDate } from '../../../../frontend/src/utils';
import {
  lastWeekReview,
  reviewMuscleWeeks,
  weeklyReviewNoticeFor,
  type WeeklyReviewData,
} from '../../../../frontend/src/weeklyReview';
import { apiGet } from '../../data/api';
import {
  collectionKeys,
  useDashboard,
  usePersonalRecords,
  useTrainingPreferences,
  useWorkoutHistory,
} from '../../data/queries';
import { useUser } from '../../session/SessionProvider';
import { useBodyMeasurements } from '../body/bodyQueries';
import { useAppNotices } from './appNotices';
import { useLiveMuscleSources, withLiveMuscleSets } from './liveMuscleSources';
import { useNoticeMemory, weeklyReviewShownFor } from './noticeMemory';

const NO_CARDIO_WEEKS: CardioWeek[] = [];

/**
 * The borders that moved closer and the awards earned from `start` to `end`. An older server
 * answers 404, and the review then leaves the section out.
 */
export function useCollectionProgress(start: string, end: string) {
  return useQuery({
    queryKey: collectionKeys.progress(start, end),
    queryFn: async ({ signal }) => {
      const progress = await apiGet<CollectionProgress | null>(
        `/api/profile/collection/progress?start=${start}&end=${end}`,
        signal,
      );
      // Anything but the lists (a proxy's page, say) reads as nothing to show.
      return Array.isArray(progress?.earned) && Array.isArray(progress?.progressed)
        ? progress
        : null;
    },
  });
}

/**
 * The weekly review as the web works it out, from Home's data: every week's figures for the
 * review screen, and whether last week's review is available, already shown (here or on another
 * of the account's devices) and new in the bell. Its muscle sets count the workout in progress,
 * finished ones waiting to sync and ones saved since the dashboard loaded, as the web's do.
 */
export function useWeeklyReview() {
  const user = useUser();
  const today = localDate();
  const dashboard = useDashboard().data;
  const workouts = useWorkoutHistory().data;
  const records = usePersonalRecords().data;
  const measurements = useBodyMeasurements().data;
  const preferences = useTrainingPreferences().data;
  const notices = useAppNotices(user.id);
  useNoticeMemory();
  const live = useLiveMuscleSources(user.id, dashboard);
  const dashboardWeekStart = dashboard?.weekly_sets?.week_start ?? null;
  const input = useMemo(
    () => ({
      workouts: workouts ?? [],
      records: records ?? [],
      measurements: measurements ?? [],
      muscleWeeks: reviewMuscleWeeks(dashboard?.weekly_sets, dashboard?.weekly_sets_history).map(
        (week) => withLiveMuscleSets(week, live, workouts ?? [], today),
      ),
      muscleGoal: preferences?.weekly_muscle_set_goal ?? 10,
      muscleGoals: preferences?.weekly_muscle_set_goals,
      cardioWeeks: dashboard?.cardio_weeks ?? NO_CARDIO_WEEKS,
      today,
    }),
    [workouts, records, measurements, dashboard, preferences, today, live],
  );
  const lastWeek = useMemo(
    () => lastWeekReview({ ...input, loaded: !!dashboard, dashboardWeekStart }),
    [input, dashboard, dashboardWeekStart],
  );
  const data: WeeklyReviewData = { ...input, weekStartDay: lastWeek.weekStartDay };
  const shownHere = weeklyReviewShownFor(user.id);
  const shownThisWeek = weeklyReviewShownThisWeek(
    shownHere,
    notices.notices?.weekly_review_seen,
    lastWeek.currentStart,
  );
  return {
    ...lastWeek,
    data,
    shownThisWeek,
    /** The account has said what it has seen, so the review may open by itself. */
    ready: notices.ready,
    notice: weeklyReviewNoticeFor(lastWeek, shownThisWeek ? lastWeek.currentStart : shownHere),
  };
}
