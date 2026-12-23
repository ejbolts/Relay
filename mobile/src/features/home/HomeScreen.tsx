import { useQueryClient } from '@tanstack/react-query';
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { homeDateLine } from '../../../../frontend/src/homeDateLine';
import { homeSectionLists } from '../../../../frontend/src/homeLayout';
import { calendarDayTarget } from '../../../../frontend/src/plannedDay';
import { isoLocalDate } from '../../../../frontend/src/trainingSummary';
import type { HeatmapDay } from '../../../../frontend/src/types';
import { localDate } from '../../../../frontend/src/utils';
import { queryKeys, useDashboard, useWorkoutHistory } from '../../data/queries';
import { connection } from '../../data/connectionStatus';
import { markHomeDrawn, useOpeningSettled } from '../../data/openingPhase';
import { useObservedTrainingRevision } from '../../data/serverRevision';
import { expireConfirmedSharedImages } from '../../data/sharedImages';
import { Button } from '../../ui/components';
import { haptics } from '../../ui/haptics';
import { useTheme } from '../../ui/theme';
import { LaunchNotices } from '../review';
import { CheckInSyncCard } from '../body/BodyNotices';
import { bodyKeys } from '../body/bodyQueries';
import { settingsKeys } from '../settings/settingsData';
import { useWorkout } from '../workout/WorkoutProvider';
import { HomeGuides } from '../guides/HomeGuides';
import { useCreateWorkoutOn } from './calendarActions';
import { AwardCelebrations } from '../social/AwardCelebrations';
import { DaySheet } from './DaySheet';
import { homeKeys, useHomeLayout } from './homeData';
import { HomeHeaderActions } from './HomeHeaderActions';
import { HomePage } from './HomePage';
import { appDrawsSection, useHomeRows } from './homeSections';
import { PlannedDayPrefetch, PlannedDaySheet } from './PlannedDaySheet';

/**
 * How long award checks wait for the server's training revision before going by the dashboard
 * (an older server reports none).
 */
const AWARD_REVISION_WAIT_MS = 5000;

// Everything Home shows, refreshed together by pull to refresh.
const HOME_QUERIES = [
  ['dashboard'],
  ['workouts'],
  homeKeys.layout,
  queryKeys.workoutTypes,
  queryKeys.savedExercises,
  queryKeys.trainingPreferences,
  queryKeys.personalRecords,
  bodyKeys.measurements,
  bodyKeys.goals,
  ['social', 'feed'],
  ['social', 'choices'],
  ['social', 'friends'],
  // Active only while a split with a routine keeps it warm (below).
  settingsKeys.routines,
  settingsKeys.release,
];

/**
 * Home, as the account's saved layout arranges it (the web's default order until one is saved):
 * its cards in order, hidden ones left out, and each card's saved settings. Each card loads and
 * fails on its own. The pencil opens the layout editor. Tapping a calendar day opens its
 * workouts, its plan, or the question whether to log a workout on that date, as on the web.
 */
export function HomeScreen() {
  const client = useQueryClient();
  const router = useRouter();
  const focused = useIsFocused();
  const workout = useWorkout();
  const { colors, type } = useTheme();
  const home = useHomeLayout();
  const createOn = useCreateWorkoutOn();
  const dashboard = useDashboard();
  const historyStatus = useWorkoutHistory().status;
  const observedRevision = useObservedTrainingRevision();
  const settled = useOpeningSettled();
  // Opening: once Home has drawn with its data (or found it can't) and its other reads have
  // finished, the reads that wait follow.
  const drawn = dashboard.status !== 'pending' && historyStatus !== 'pending';
  useEffect(() => {
    if (drawn) markHomeDrawn(client);
  }, [drawn, client]);
  const [revisionWaitOver, setRevisionWaitOver] = useState(false);
  useEffect(() => {
    if (!settled || observedRevision) return;
    const timer = setTimeout(() => setRevisionWaitOver(true), AWARD_REVISION_WAIT_MS);
    return () => clearTimeout(timer);
  }, [settled, observedRevision]);
  const unlockRevisionKey =
    observedRevision ??
    (dashboard.data && revisionWaitOver
      ? `${dashboard.data.history?.total_workouts ?? 0}:${dashboard.data.history?.last_workout_date ?? ''}:${dashboard.data.current_streak ?? 0}:${dashboard.data.recent_workouts?.[0]?.id ?? ''}`
      : null);
  const split = dashboard.data?.training_split;
  const [refreshing, setRefreshing] = useState(false);
  const [day, setDay] = useState<HeatmapDay | null>(null);
  const [plannedDate, setPlannedDate] = useState<string | null>(null);
  const today = localDate();
  // The live workout's day: today, or the earlier day it was started for.
  const liveDate = workout.live
    ? (workout.live.workoutDate ?? isoLocalDate(new Date(workout.live.startedAt)))
    : null;
  const { visible, hidden } = homeSectionLists(home.layout, appDrawsSection);
  // Editing waits for the server's layout, so an older copy is never saved over a newer one.
  const canEdit = home.confirmed;

  async function refresh() {
    if (refreshing) return;
    connection.checkConnectionNow();
    setRefreshing(true);
    expireConfirmedSharedImages();
    try {
      await Promise.all(
        HOME_QUERIES.map((queryKey) => client.refetchQueries({ queryKey, type: 'active' })),
      );
    } finally {
      setRefreshing(false);
    }
  }

  function pressDay(date: string, entry: HeatmapDay | undefined) {
    const target = calendarDayTarget(date, today, !!entry, !!split?.enabled);
    if (entry) setDay(entry);
    else if (target === 'planned') setPlannedDate(date);
    else createOn(date);
  }

  const cards = useHomeRows({
    layout: home.layout,
    liveDate,
    liveType: workout.live?.category
      ? { category: workout.live.category, workoutTypeId: workout.live.workoutTypeId }
      : null,
    onPressDay: pressDay,
    onOpenLive: workout.open,
    onHoldToEdit:
      canEdit && focused
        ? () => {
            haptics.press();
            router.push('/home-layout');
          }
        : undefined,
  });

  return (
    <>
      <HomePage
        title="Home"
        eyebrow={homeDateLine(today)}
        // B4 (guides): the tips pill, the quick tour and the "Still working out?" alert.
        eyebrowAccessory={<HomeGuides />}
        actions={<HomeHeaderActions canEdit={canEdit} />}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        above={
          <>
            <CheckInSyncCard />
            {home.isError && !home.confirmed && (
              <View style={styles.layoutError}>
                <Text accessibilityRole="alert" style={[type.footnote, { color: colors.danger }]}>
                  Could not load your saved layout.
                </Text>
                <Button label="Retry" variant="link" onPress={() => void home.refetch()} />
              </View>
            )}
          </>
        }
        {...cards}
      >
        {visible.length > 0 && hidden.length > 0 && canEdit && (
          <Button
            label="Add cards"
            icon="plus"
            variant="link"
            size="small"
            align="center"
            onPress={() => router.push({ pathname: '/home-layout', params: { add: '1' } })}
          />
        )}
        {visible.length === 0 && (
          <Text style={[type.footnote, { color: colors.muted, textAlign: 'center' }]}>
            Your Home Screen is clear. Use the edit button to add sections.
          </Text>
        )}
      </HomePage>
      {settled && focused && !workout.live && !!dashboard.dataUpdatedAt && !!unlockRevisionKey && (
        <AwardCelebrations updatedAt={dashboard.dataUpdatedAt} revisionKey={unlockRevisionKey} />
      )}
      <DaySheet day={day} onClose={() => setDay(null)} onAdd={createOn} />
      {split?.enabled && !!split.routine_id && <PlannedDayPrefetch />}
      <PlannedDaySheet date={plannedDate} onClose={() => setPlannedDate(null)} />
      {/* B3: What's new once per release, or last week's review at the start of a week. */}
      <LaunchNotices />
    </>
  );
}

const styles = StyleSheet.create({
  layoutError: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
});
