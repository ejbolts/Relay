import { useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { prettyDate, RANGE_LABELS } from '../../../../frontend/src/appShared';
import { dateRangeForDates, type TimeRange } from '../../../../frontend/src/dateRanges';
import {
  FRESH_START_MARKER_LABEL,
  freshStartMarker,
  freshStartOpeningDate,
} from '../../../../frontend/src/freshStartView';
import { formatLastDone } from '../../../../frontend/src/exerciseLastDone';
import {
  activeProgressScope,
  exerciseProgressView,
  exerciseRecordWorkoutIds,
  progressChartRange,
  progressScopeBlock,
  progressScopes,
  type ProgressScope,
} from '../../../../frontend/src/exerciseProgressScope';
import type { MachineView } from '../../../../frontend/src/machineWeights';
import {
  PROGRESS_METRICS,
  progressPointsForChart,
  type ProgressMetric,
} from '../../../../frontend/src/progressChart';
import { isAllTimeRecord, recordBadgeLabel } from '../../../../frontend/src/recordScope';
import { recordsForBlock } from '../../../../frontend/src/trainingBlocks';
import {
  dayMonth,
  groupByYear,
  isCountedRecord,
  shortDate,
} from '../../../../frontend/src/trainingSummary';
import { localDate } from '../../../../frontend/src/utils';
import { formatWeight, weightFromKg } from '../../../../frontend/src/weightUnits';
import { useExercises, usePersonalRecords, useWeightUnit } from '../../data/queries';
import { Button, Card, CardHeader, IconButton, Loading } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';
import { useBlockScope, useLatestFreshStart } from '../blocks/blockQueries';
import { ExerciseOptionsMenu } from '../exercises/ExerciseOptionsMenu';
import { useScopedExerciseProgress, useWeightMapping } from '../exercises/exerciseQueries';
import { MachineFilter } from '../exercises/MachineFilter';
import { MergeNudge } from '../exercises/MergeNudge';
import { exerciseRoutes } from '../exercises/routes';
import { socialKeys } from '../social/socialQueries';
import { exerciseInfoKeys } from './exerciseInfoQueries';
import { ExerciseMuscleHelpButton, ExerciseMuscleHelpSheet } from './ExerciseMuscleHelp';
import { trainingIcons } from './icons';
import { LandscapeChartView } from '../body/LandscapeChart';
import {
  chartWindowHas,
  chartWindowRange,
  type ChartWindow,
} from '../../../../frontend/src/chartViewport';
import { crossesNewYear } from '../../../../frontend/src/chartYears';
import { SavedMachineSheet } from '../workout/MachineSheet';
import { LiftLeaderboardCard } from './LiftLeaderboardCard';
import { machineWorkoutsRoute } from './MachinePhotos';
import { Badge, Divider, MoreButton, Note, Segmented } from './parts';
import { ProgressChart, type ChartPoint } from './ProgressChart';

const SESSION_PAGE = 8;

/**
 * An exercise's progress, as the web's exercise detail: chart, personal bests and sessions, for
 * the chosen training block and machine. A custom exercise can be edited and merged, and any
 * exercise hidden, from the header's menu.
 */
export function ExerciseDetailScreen({ exerciseId }: { exerciseId: string }) {
  const { colors, space, type } = useTheme();
  const router = useRouter();
  const client = useQueryClient();
  const unit = useWeightUnit();
  const exercises = useExercises().data;
  const exercise = exercises?.find((item) => item.id === exerciseId);
  const blocks = useBlockScope();
  const block = blocks.block;
  const progress = useScopedExerciseProgress(exerciseId, block, blocks.known);
  const mapping = useWeightMapping(exerciseId).data ?? null;
  const allRecords = usePersonalRecords().data;
  const [metric, setMetric] = useState<ProgressMetric>('estimated_1rm');
  const [range, setRange] = useState<TimeRange>('3m');
  const [openingView, setOpeningView] = useState(true);
  const freshStart = useLatestFreshStart();
  const [machine, setMachine] = useState<MachineView>('all');
  const [shownSessions, setShownSessions] = useState(SESSION_PAGE);
  // Only a pull shows the spinner; refreshes after a change happen quietly.
  const [refreshing, setRefreshing] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const [pinchingChart, setPinchingChart] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [machinesOpen, setMachinesOpen] = useState(false);
  const today = localDate();
  const name = exercise?.name ?? progress.data?.exercise.name ?? 'Exercise';
  // The chosen block's records; without a block, the whole history's.
  const records = useMemo(
    () =>
      recordsForBlock(allRecords ?? [], block).filter(
        (record) => record.exercise_id === exerciseId && isCountedRecord(record),
      ),
    [allRecords, block, exerciseId],
  );
  const recordWorkouts = useMemo(
    () => exerciseRecordWorkoutIds(allRecords ?? [], block, exerciseId),
    [allRecords, block, exerciseId],
  );
  const view = useMemo(
    () => exerciseProgressView(progress.data ?? null, mapping, machine, recordWorkouts),
    [progress.data, mapping, machine, recordWorkouts],
  );
  const { points, approx, referenceMachine } = view;

  const metricInfo = PROGRESS_METRICS.find((item) => item.value === metric)!;
  // The block is a tab beside the time ranges: progress covers either the block or a range.
  const scopeBlock = progressScopeBlock(block, blocks.config.blocks, today);
  const scopes = progressScopes(scopeBlock);
  const activeScope = activeProgressScope(block, range);
  const chartRange = progressChartRange(block, range);
  // Until a range is chosen, the graph opens at the latest fresh start when that is more recent;
  // a chosen training block shows its own dates.
  const pointDates = useMemo(() => points.map((point) => point.workout_date), [points]);
  const chooseRange = useCallback((next: TimeRange) => {
    setOpeningView(false);
    setRange(next);
  }, []);
  // A pinched or panned graph, kept for this exercise, block and machine view.
  const zoomKey = `${block?.id ?? ''}:${machine}`;
  const [savedZoom, setSavedZoom] = useState<{ key: string; zoom: ChartWindow } | null>(null);
  const chartZoom = savedZoom?.key === zoomKey ? savedZoom.zoom : null;
  const selectRange = useCallback(
    (next: TimeRange) => {
      setSavedZoom(null);
      chooseRange(next);
    },
    [chooseRange],
  );
  const changeChartZoom = useCallback(
    (next: ChartWindow | null) => {
      setSavedZoom(next ? { key: zoomKey, zoom: next } : null);
      // The range chips follow a pinch to the nearest range; a block keeps its own tab.
      if (next && !block) chooseRange(chartWindowRange(next, pointDates));
    },
    [zoomKey, block, chooseRange, pointDates],
  );
  const rangeStart = dateRangeForDates(pointDates, chartRange).start_date;
  const shownFrom =
    openingView && !block ? freshStartOpeningDate(rangeStart, freshStart) : rangeStart;
  // The graph holds every session, so a pinch can reach earlier ones; the summary above it covers
  // the sessions in view.
  const chartSessions = useMemo(
    () => progressPointsForChart(points, metric, 'all'),
    [points, metric],
  );
  const inRange = chartZoom
    ? chartSessions.filter((point) => chartWindowHas(chartZoom, point.workout_date))
    : progressPointsForChart(points, metric, chartRange, shownFrom);
  const freshStartLine = freshStartMarker(freshStart, undefined, block);
  const marker = useMemo(
    () => (freshStartLine ? { date: freshStartLine, label: FRESH_START_MARKER_LABEL } : null),
    [freshStartLine],
  );
  const latest = inRange.at(-1) ?? null;
  const first = inRange[0] ?? null;
  const change = latest && first && latest !== first ? latest[metric] - first[metric] : null;
  const changePercent =
    change !== null && first && first[metric] > 0 ? (change / first[metric]) * 100 : null;
  const { heaviest, bestEstimate, bestVolume, relativeBest } = view;
  const formatMetric = (value: number) =>
    metric === 'volume_kg'
      ? Math.round(value).toLocaleString('en-GB')
      : Number(value.toFixed(1)).toLocaleString('en-GB');
  const formatMetricKg = (value: number) => formatMetric(weightFromKg(value, unit));
  const chartPoints = useMemo<ChartPoint[]>(
    () =>
      chartSessions.map((point) => ({
        date: point.workout_date,
        value: weightFromKg(point[metric], unit),
        id: point.workout_id,
        detail: `${formatWeight(point.raw_best_weight_kg, unit)} × ${point.best_reps}${point.best_rpe === null ? '' : ` @ RPE ${point.best_rpe}`}`,
      })),
    [chartSessions, metric, unit],
  );
  const sessions = points.slice().reverse();
  const sessionCountByYear = new Map(
    groupByYear(sessions, (point) => point.workout_date).map((group) => [
      group.year,
      group.items.length,
    ]),
  );
  // Every machine's sessions, whichever machine the chart shows.
  const allSessions = progress.data?.points ?? [];
  const lastDone = allSessions.at(-1)?.workout_date;
  const meta = [
    exercise?.muscle_group,
    exercise?.equipment,
    progress.data
      ? `${allSessions.length} ${allSessions.length === 1 ? 'session' : 'sessions'}${block ? ` in ${block.name}` : ''}`
      : null,
    lastDone ? `Last done ${formatLastDone(lastDone, today)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const chooseScope = (next: ProgressScope) => {
    if (next === 'block') {
      if (scopeBlock) blocks.select(scopeBlock.id);
      return;
    }
    if (block) blocks.select('all');
    selectRange(next);
  };
  const scopeControl = (
    <Segmented
      accessibilityLabel="Exercise progress graph range"
      values={scopes.map((scope) => (scope === 'block' ? 'Block' : RANGE_LABELS[scope]))}
      selectedIndex={scopes.indexOf(activeScope)}
      onChange={(index) => chooseScope(scopes[index])}
      // Block is longer than the ranges; beside the full-screen button it needs its width.
      fitLabels
      style={{ flex: 1 }}
    />
  );

  const machineFilter = (
    <MachineFilter
      equipment={exercise?.equipment}
      machines={view.machineOptions}
      mapping={mapping}
      view={view.view}
      onChange={setMachine}
      onMachines={() => setMachinesOpen(true)}
    />
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: name,
          headerRight: exercise
            ? () => (
                <View style={styles.headerActions}>
                  <ExerciseMuscleHelpButton
                    exercise={exercise}
                    variant="header"
                    onPress={() => setHelpOpen(true)}
                  />
                  <ExerciseOptionsMenu
                    exercise={exercise}
                    onMachines={
                      exercise.kind === 'cardio' ? undefined : () => setMachinesOpen(true)
                    }
                  />
                </View>
              )
            : undefined,
        }}
      />
      <ScrollView
        testID="exercise-detail-scroll"
        // Toggling scrollEnabled on an iOS ScrollView with contentInsetAdjustmentBehavior="automatic"
        // resets its top safe-area offset; Android needs scrolling paused while pinching the chart.
        scrollEnabled={Platform.OS === 'ios' || !pinchingChart}
        style={{ flex: 1, backgroundColor: colors.page }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: space.lg,
          gap: space.lg,
          paddingBottom: space.xxl * 2,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void Promise.all([
                progress.refetch(),
                client.invalidateQueries({
                  queryKey: exerciseInfoKeys.liftLeaderboard(exerciseId),
                }),
                // Sharing may have changed on another device; it decides whether Friends shows.
                client.invalidateQueries({ queryKey: socialKeys.choices }),
              ]).finally(() => setRefreshing(false));
            }}
          />
        }
      >
        {!!meta && <Text style={[type.footnote, { color: colors.secondary }]}>{meta}</Text>}
        {exercise?.is_custom && exercises && (
          <MergeNudge
            key={exercise.id}
            exercise={exercise}
            exercises={exercises}
            onMerge={(target) => router.push(exerciseRoutes.merge(exercise.id, target))}
          />
        )}
        {progress.isPending ? (
          <Loading label="Loading exercise progress" />
        ) : progress.isError ? (
          <Note
            action={
              <Button label="Retry" variant="secondary" onPress={() => void progress.refetch()} />
            }
          >
            Could not load exercise progress.
          </Note>
        ) : !points.length ? (
          <>
            {/* Nothing in this block yet: the tabs stay, so a longer range is one tap away. */}
            {block && scopeControl}
            {machineFilter}
            <Note>
              {block
                ? `No sessions in ${block.name}.`
                : 'Complete this exercise in a workout to start its progress graph.'}
            </Note>
            <LiftLeaderboardCard exerciseId={exerciseId} />
          </>
        ) : (
          <>
            <Segmented
              accessibilityLabel="Progress metric"
              values={PROGRESS_METRICS.map((item) => item.label)}
              selectedIndex={PROGRESS_METRICS.findIndex((item) => item.value === metric)}
              onChange={(index) => setMetric(PROGRESS_METRICS[index].value)}
            />
            {machineFilter}
            <Card accessibilityLabel={`${name} ${metricInfo.series}`}>
              <View style={{ gap: 2 }}>
                <Text style={[type.largeTitle, type.number, { color: colors.text }]}>
                  {latest ? `${approx}${formatMetricKg(latest[metric])}` : '–'}
                  <Text style={[type.headline, { color: colors.muted }]}> {unit}</Text>
                </Text>
                <Text style={[type.footnote, { color: colors.secondary }]}>
                  {latest
                    ? `${metricInfo.series}${referenceMachine ? ` in ${referenceMachine.caption} weights` : ''} · latest session ${shortDate(latest.workout_date)}`
                    : 'No sessions in this range'}
                </Text>
                {change !== null && first && (
                  <View style={styles.delta}>
                    <Icon
                      name={change >= 0 ? trainingIcons.up : trainingIcons.down}
                      size={12}
                      color={change > 0 ? colors.good : change < 0 ? colors.danger : colors.muted}
                    />
                    <Text
                      style={[
                        type.footnote,
                        type.number,
                        {
                          color:
                            change > 0 ? colors.good : change < 0 ? colors.danger : colors.muted,
                          fontWeight: '600',
                        },
                      ]}
                    >
                      {change >= 0 ? '+' : '−'}
                      {formatMetricKg(Math.abs(change))} {unit}
                      {changePercent !== null &&
                        ` (${change >= 0 ? '+' : '−'}${Math.abs(changePercent).toFixed(1)}%)`}{' '}
                      since {dayMonth(first.workout_date)}
                    </Text>
                  </View>
                )}
              </View>
              {/* The range beside the full-screen button, as on the web. */}
              <View style={styles.rangeRow}>
                {scopeControl}
                <IconButton
                  icon={trainingIcons.expand}
                  accessibilityLabel={`View ${name} ${metricInfo.series} full screen in landscape`}
                  onPress={() => setLandscape(true)}
                />
              </View>
              <ProgressChart
                points={chartPoints}
                label={`${name} ${metricInfo.series}`}
                unit={unit}
                markRecords={metric !== 'volume_kg'}
                formatValue={formatMetric}
                marker={marker}
                viewStart={shownFrom}
                zoom={chartZoom}
                onZoomChange={changeChartZoom}
                onPinchActiveChange={setPinchingChart}
              />
            </Card>
            {/* The web's 2 × 2 grid of bests, divided by hairlines in one card. */}
            <Card accessibilityLabel="Personal bests" style={styles.bests}>
              <View style={styles.bestsRow}>
                <Best
                  label="Heaviest set"
                  value={
                    heaviest
                      ? `${approx}${formatWeight(heaviest.best_weight_kg, unit)} × ${heaviest.best_reps}`
                      : '–'
                  }
                  detail={heaviest ? shortDate(heaviest.workout_date) : 'No sets yet'}
                />
                <View style={[styles.bestsDivider, { backgroundColor: colors.line }]} />
                <Best
                  label="Best est. 1RM"
                  value={`${approx}${formatWeight(view.bestEstimatedOneRepMax, unit, 1)}`}
                  detail={bestEstimate ? shortDate(bestEstimate.workout_date) : 'Epley'}
                />
              </View>
              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  backgroundColor: colors.line,
                }}
              />
              <View style={styles.bestsRow}>
                <Best
                  label="Best session volume"
                  value={
                    bestVolume ? `${approx}${formatWeight(bestVolume.volume_kg, unit, 0)}` : '–'
                  }
                  detail={bestVolume ? shortDate(bestVolume.workout_date) : 'Working sets'}
                />
                <View style={[styles.bestsDivider, { backgroundColor: colors.line }]} />
                <Best
                  label="Load / bodyweight"
                  value={
                    relativeBest?.relative_strength != null
                      ? `${approx}${relativeBest.relative_strength.toFixed(2)}× BW`
                      : '–'
                  }
                  detail={
                    relativeBest?.bodyweight_kg != null
                      ? `at ${formatWeight(relativeBest.bodyweight_kg, unit)} BW · ${shortDate(relativeBest.workout_date)}`
                      : 'No bodyweight recorded'
                  }
                />
              </View>
            </Card>
            <LiftLeaderboardCard exerciseId={exerciseId} />
            <Card accessibilityLabel="Exercise session history">
              <CardHeader
                title="Sessions"
                action={
                  <Text style={[type.footnote, { color: colors.muted }]}>
                    Best set · {metricInfo.label}
                  </Text>
                }
              />
              {groupByYear(sessions.slice(0, shownSessions), (point) => point.workout_date).map(
                (group) => (
                  <View key={group.year} style={{ gap: 4 }}>
                    <View style={styles.year}>
                      <Text
                        style={[
                          type.callout,
                          type.number,
                          { color: colors.text, fontWeight: '700' },
                        ]}
                      >
                        {group.year}
                      </Text>
                      <Text style={[type.caption, { color: colors.muted }]}>
                        {sessionCountByYear.get(group.year)}{' '}
                        {sessionCountByYear.get(group.year) === 1 ? 'session' : 'sessions'}
                      </Text>
                    </View>
                    {group.items.map((point, index) => (
                      <View key={point.workout_id}>
                        {index > 0 && <Divider />}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`View ${name} in workout from ${prettyDate(point.workout_date)}`}
                          onPress={() =>
                            router.push({
                              pathname: '/training/session/[id]',
                              params: {
                                id: point.workout_id,
                                exercise: exerciseId,
                              },
                            })
                          }
                          style={({ pressed }) => [styles.session, pressed && { opacity: 0.6 }]}
                        >
                          <View style={styles.sessionCopy}>
                            <View style={styles.sessionDate}>
                              <Text style={[type.callout, { color: colors.text }]}>
                                {shortDate(point.workout_date)}
                              </Text>
                              {view.recordIds.has(point.workout_id) &&
                                (() => {
                                  const pointRecords = records.filter(
                                    (record) => record.workout_id === point.workout_id,
                                  );
                                  return (
                                    <Badge
                                      tone="gold"
                                      halo={pointRecords.some(isAllTimeRecord)}
                                      label={
                                        view.defaultView ? recordBadgeLabel(pointRecords) : 'PR'
                                      }
                                    />
                                  );
                                })()}
                            </View>
                            <Text
                              style={[type.footnote, type.number, { color: colors.secondary }]}
                              numberOfLines={1}
                            >
                              {formatWeight(point.raw_best_weight_kg, unit)} × {point.best_reps}
                              {point.best_rpe !== null ? ` @${point.best_rpe}` : ''}
                            </Text>
                          </View>
                          <Text
                            style={[
                              type.callout,
                              type.number,
                              { color: colors.text, fontWeight: '700' },
                            ]}
                          >
                            {approx}
                            {formatMetricKg(point[metric])}
                          </Text>
                          <Icon name="chevronRight" size={12} color={colors.muted} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ),
              )}
              {sessions.length > shownSessions && (
                <MoreButton
                  label="Show more sessions"
                  onPress={() => setShownSessions(shownSessions + SESSION_PAGE)}
                />
              )}
            </Card>
          </>
        )}
      </ScrollView>
      {points.length > 0 && (
        <LandscapeChartView
          title={`${name} ${metricInfo.series}`}
          visible={landscape}
          onClose={() => setLandscape(false)}
          yearLines={crossesNewYear(inRange.map((point) => point.workout_date))}
        >
          {(size, showYearLines) => (
            <ProgressChart
              points={chartPoints}
              label={`${name} ${metricInfo.series}`}
              unit={unit}
              height={Math.max(140, size.height - 30)}
              markRecords={metric !== 'volume_kg'}
              formatValue={formatMetric}
              yearLines={showYearLines}
              marker={marker}
              viewStart={shownFrom}
              zoom={chartZoom}
              onZoomChange={changeChartZoom}
            />
          )}
        </LandscapeChartView>
      )}
      <ExerciseMuscleHelpSheet
        exercise={helpOpen ? (exercise ?? null) : null}
        onClose={() => setHelpOpen(false)}
      />
      {exercise && (
        <SavedMachineSheet
          exercise={exercise}
          visible={machinesOpen}
          onAdjustWeights={() => {
            setMachinesOpen(false);
            router.push(exerciseRoutes.machineWeights(exerciseId));
          }}
          onShowWorkouts={(photo) => {
            setMachinesOpen(false);
            router.push(machineWorkoutsRoute({ photo, exerciseName: exercise.name }));
          }}
          onClose={() => setMachinesOpen(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  delta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bests: { padding: 0, gap: 0 },
  bestsRow: { flexDirection: 'row' },
  bestsDivider: { width: StyleSheet.hairlineWidth },
  best: { flex: 1, gap: 3, paddingHorizontal: 16, paddingVertical: 14 },
  year: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 4 },
  session: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
  },
  sessionCopy: { flex: 1, gap: 2 },
  sessionDate: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});

/** One of the bests: a muted label, the value large, and when it was set. */
function Best({ label, value, detail }: { label: string; value: string; detail?: string }) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.best}>
      <Text style={[type.footnote, { color: colors.muted }]} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[type.title, type.number, { color: colors.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      {!!detail && (
        <Text style={[type.caption, { color: colors.muted }]} numberOfLines={2}>
          {detail}
        </Text>
      )}
    </View>
  );
}
