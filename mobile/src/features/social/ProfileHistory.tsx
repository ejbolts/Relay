import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  LINKED_WORKOUT_MISSING,
  LINKED_WORKOUT_PAGE_SIZE,
  linkedWorkoutNeedsMore,
  sameSharedFilters,
  SHARED_FILTER_DATES_ERROR,
  sharedFilterDatesInvalid,
  NO_SHARED_WORKOUT_FILTERS,
  sharedFiltersWithMachine,
  sharedWorkoutFilterCount,
} from '../../../../frontend/src/sharedHistoryFilters';
import {
  SHARED_HISTORY_KIND,
  SHARED_HISTORY_TABS,
  sharedHistoryEmpty,
  type SharedHistoryTab,
} from '../../../../frontend/src/sharedProfileDisplay';
import {
  recordCountsByWorkout,
  workoutDisplayName,
} from '../../../../frontend/src/trainingSummary';
import type {
  SharedProfile,
  SharedWorkoutFilters,
  WorkoutReactions,
} from '../../../../frontend/src/types';
import { OFFLINE_MESSAGE, waitingForNetwork } from '../../data/offline';
import { useWeightUnit } from '../../data/queries';
import { Button, Card, CardHeader, ErrorState, errorMessage, Loading } from '../../ui/components';
import { Segmented } from '../../ui/controls';
import { useTheme } from '../../ui/theme';
import { workoutColor } from '../training/useTrainingContext';
import type { MachineFilter } from '../training/MachinePhotos';
import { WorkoutCard, WorkoutDetails } from '../training/WorkoutCard';
import { HistoryFilterButton, HistoryFilterSheet } from './HistoryFilters';
import type { LinkedRow } from './linkedScroll';
import { useSocialNavigation, type LinkedWorkout } from './navigation';
import { ReactionBar } from './ReactionBar';
import { sharedWorkoutList, useSharedWorkoutFilters, useSharedWorkouts } from './socialQueries';

/** A workout nobody has reacted to or commented on. */
const NO_REACTIONS: WorkoutReactions = { counts: [], yours: null, comment_count: 0 };

const NO_OPTIONS = { exercises: [], machines: [] };

/**
 * The history's tab, filters and open workout. The profile holds them, so its calendar days,
 * head-to-head lifts and machine photos can filter the history, as on the web.
 */
export function useProfileHistoryState(targetWorkout?: LinkedWorkout, targetMachine?: string) {
  const [tab, setTab] = useState<SharedHistoryTab>('all');
  const [filters, setFilters] = useState<SharedWorkoutFilters>(() =>
    targetMachine && !targetWorkout
      ? sharedFiltersWithMachine(NO_SHARED_WORKOUT_FILTERS, targetMachine)
      : NO_SHARED_WORKOUT_FILTERS,
  );
  const [openId, setOpenId] = useState<string | null>(targetWorkout?.id ?? null);
  // A linked workout opens in the whole history; a tab or filter lets it go, as on the web.
  const [linkedId, setLinkedId] = useState(targetWorkout?.id);
  function changeFilters(next: SharedWorkoutFilters) {
    setFilters(next);
    setOpenId(null);
    setLinkedId(undefined);
  }
  return {
    tab,
    setTab(next: SharedHistoryTab) {
      setTab(next);
      setLinkedId(undefined);
    },
    filters,
    openId,
    setOpenId,
    linkedId,
    changeFilters,
    /**
     * Every workout matching a calendar day, lift or machine, on the All tab: any of them can be
     * cardio or lifting. Asking again for what is already shown keeps the open workout, as the web
     * does. Says whether anything changed.
     */
    showMatching(next: SharedWorkoutFilters) {
      if (tab === 'all' && sameSharedFilters(filters, next)) return false;
      setTab('all');
      changeFilters(next);
      return true;
    },
    /**
     * Adds a machine photo's filter to those chosen, on the same tab, as the web's All workouts
     * on this machine does. Says whether anything changed.
     */
    showMachine(machinePhotoId: string) {
      const next = sharedFiltersWithMachine(filters, machinePhotoId);
      if (sameSharedFilters(filters, next)) return false;
      changeFilters(next);
      return true;
    },
  };
}

export type ProfileHistoryState = ReturnType<typeof useProfileHistoryState>;

/**
 * The shared history, in the web's tabs when the member logs cardio, opening like Training's.
 * Each workout has its reactions and comments under its summary, as in the feed. Its filters
 * (workout type, exercise, machine and dates) open in a sheet from the button beside the title.
 *
 * Opened at a linked workout, it lists every workout with that one open, reading older pages
 * until it loads, and scrolls the profile to it, as the web's session links do.
 */
export function ProfileHistory({
  profile,
  state,
  linkedRef,
  onLinkedLayout,
  onSettled,
  onFilterMachine,
}: {
  profile: SharedProfile;
  /** From `useProfileHistoryState`, held by the profile. */
  state: ProfileHistoryState;
  /** The workouts for the current tab and filters have finished loading. */
  onSettled?: () => void;
  /** The linked workout's row, which the profile keeps in view until the reader scrolls. */
  linkedRef: LinkedRow['targetRef'];
  onLinkedLayout: () => void;
  /** A machine photo's All workouts on this machine, which filters the history by it. */
  onFilterMachine?: (filter: MachineFilter) => void;
}) {
  const { colors, type } = useTheme();
  const nav = useSocialNavigation();
  const unit = useWeightUnit();
  const { tab, setTab, filters, openId, setOpenId, linkedId, changeFilters } = state;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const cardioTab = !!profile.cardio_sessions;
  const kind = cardioTab ? SHARED_HISTORY_KIND[tab] : undefined;
  const invalidDates = sharedFilterDatesInvalid(filters);
  const query = useSharedWorkouts(profile.id, {
    kind,
    filters,
    enabled: profile.can_view && !invalidDates,
    olderPageSize: linkedId ? LINKED_WORKOUT_PAGE_SIZE : undefined,
  });
  const { workouts, records, reactions } = sharedWorkoutList(query.data);
  const total = query.data?.pages.at(-1)?.total ?? 0;
  const recordCounts = recordCountsByWorkout(records);
  const types = profile.consistency?.workout_types ?? [];
  const thisYear = new Date().getFullYear().toString();
  const filtered = sharedWorkoutFilterCount(filters) > 0;

  // A link can refer to a workout further back than the first page: read on until it loads.
  const needsMore = linkedWorkoutNeedsMore(workouts, linkedId, total) && query.hasNextPage;
  const { fetchNextPage, isFetching } = query;
  const pageError = query.isFetchNextPageError;
  // Driven by the pages committed, not only by the fetching flags: a fast page can start and finish
  // inside one render, leaving every flag as it was, and the next page must still be asked for.
  const pagesLoaded = query.data?.pages.length ?? 0;
  useEffect(() => {
    if (pagesLoaded > 0 && needsMore && !isFetching && !pageError) void fetchNextPage();
  }, [pagesLoaded, needsMore, isFetching, pageError, fetchNextPage]);
  // Offline, a request waits for the network instead of failing: say so rather than spin.
  const paused = query.fetchStatus === 'paused';
  const offline = paused && (query.isPending || needsMore);
  const options = useSharedWorkoutFilters(profile.id, profile.can_view);
  const settled = query.fetchStatus === 'idle' && !query.isPending;
  useEffect(() => {
    if (settled) onSettled?.();
  }, [settled, filters, kind, onSettled]);
  const missing =
    !!linkedId &&
    !!query.data &&
    !needsMore &&
    !isFetching &&
    !workouts.some((workout) => workout.id === linkedId);

  return (
    <Card>
      {/* The web's tabs sit beside the filter button; a phone is too narrow for both in a row,
          so the tabs take their own row under the history's name. */}
      <CardHeader
        title={cardioTab ? 'Training history' : 'Workouts'}
        action={<HistoryFilterButton filters={filters} onPress={() => setFiltersOpen(true)} />}
      />
      {cardioTab && (
        <Segmented
          accessibilityLabel="Training history"
          values={SHARED_HISTORY_TABS.map(([, label]) => label)}
          selectedIndex={SHARED_HISTORY_TABS.findIndex(([value]) => value === tab)}
          onChange={(index) => setTab(SHARED_HISTORY_TABS[index][0])}
        />
      )}
      {missing && (
        <Text accessibilityRole="alert" style={[type.footnote, { color: colors.danger }]}>
          {LINKED_WORKOUT_MISSING}
        </Text>
      )}
      {invalidDates ? (
        <Text accessibilityRole="alert" style={[type.footnote, { color: colors.danger }]}>
          {SHARED_FILTER_DATES_ERROR}
        </Text>
      ) : offline ? (
        <ErrorState
          message={OFFLINE_MESSAGE}
          onRetry={() => void (query.isPending ? query.refetch() : fetchNextPage())}
        />
      ) : query.isPending || (needsMore && !pageError) ? (
        <Loading label="Loading workouts" />
      ) : query.error && !workouts.length ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : workouts.length === 0 ? (
        <Text style={[type.callout, { color: colors.secondary }]}>
          {sharedHistoryEmpty(kind, filtered)}
        </Text>
      ) : (
        <View>
          {workouts.map((workout, index) => (
            <View
              key={workout.id}
              ref={workout.id === linkedId ? linkedRef : undefined}
              onLayout={workout.id === linkedId ? onLinkedLayout : undefined}
              style={
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.line,
                }
              }
            >
              <WorkoutCard
                workout={workout}
                color={workoutColor(workout, types)}
                records={recordCounts.get(workout.id) ?? 0}
                open={openId === workout.id}
                showYear={workout.workout_date.slice(0, 4) !== thisYear}
                onToggle={() => setOpenId(openId === workout.id ? null : workout.id)}
              >
                <WorkoutDetails
                  workout={workout}
                  personalRecords={records}
                  bodyweight={null}
                  unit={unit}
                  onFilterMachine={onFilterMachine}
                  machineFilterId={filters.machine_photo_id || null}
                />
              </WorkoutCard>
              <View style={{ paddingBottom: 10 }}>
                <ReactionBar
                  workoutId={workout.id}
                  subject={`${profile.is_you ? 'Your' : `${profile.display_name}’s`} ${workoutDisplayName(workout)}`}
                  reactions={reactions[workout.id] ?? NO_REACTIONS}
                  ownWorkout={profile.is_you}
                  onOpenComments={() =>
                    nav.openWorkout({
                      id: workout.id,
                      memberId: profile.id,
                      date: workout.workout_date,
                      comments: true,
                    })
                  }
                  onOpenPerson={nav.openProfile}
                />
              </View>
            </View>
          ))}
        </View>
      )}
      {paused && query.isFetchingNextPage && !needsMore && (
        <Text accessibilityRole="alert" style={[type.footnote, { color: colors.danger }]}>
          {OFFLINE_MESSAGE}
        </Text>
      )}
      {query.error && workouts.length > 0 && (
        <Text accessibilityRole="alert" style={[type.footnote, { color: colors.danger }]}>
          {errorMessage(query.error)}
        </Text>
      )}
      {query.hasNextPage && (!needsMore || query.isFetchNextPageError) && !invalidDates && (
        <Button
          label={
            query.isFetchNextPageError
              ? 'Retry loading older workouts'
              : query.isFetchingNextPage
                ? 'Loading…'
                : 'Show older workouts'
          }
          variant="secondary"
          loading={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage()}
        />
      )}
      <HistoryFilterSheet
        visible={filtersOpen}
        filters={filters}
        options={options.data ?? NO_OPTIONS}
        optionsState={{
          status: options.data
            ? 'ready'
            : options.error || waitingForNetwork(options)
              ? 'error'
              : 'loading',
          message: waitingForNetwork(options)
            ? OFFLINE_MESSAGE
            : options.error
              ? `Exercises and machines could not load. ${errorMessage(options.error)}`
              : undefined,
          onRetry: () => void options.refetch(),
        }}
        onChange={changeFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </Card>
  );
}
