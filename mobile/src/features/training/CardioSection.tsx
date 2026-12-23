import { useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { prettyDate, RANGE_LABELS } from '../../../../frontend/src/appShared';
import { hasCardioMetrics } from '../../../../frontend/src/cardioForm';
import {
  CARDIO_HISTORY_WEEKS_PER_PAGE,
  cardioDeletion,
  cardioSessionContextLabel,
  cardioSessionsPerWorkout,
  cardioSessionEnergy,
  cardioSessionPerformance,
  type CardioDeletion,
} from '../../../../frontend/src/cardioHistory';
import {
  cardioLibrary,
  cardioMinutesPerWeek,
  cardioRangeWeeks,
  cardioRecords,
  cardioWeekStrip,
  isCardioActivityRow,
} from '../../../../frontend/src/cardioLibrary';
import {
  CARDIO_TREND_METRICS,
  cardioTrendSelection,
  formatCardioAmount,
  groupCardioHistory,
  type CardioTrendMetricKey,
} from '../../../../frontend/src/cardioTrend';
import { TIME_RANGE_OPTIONS, type TimeRange } from '../../../../frontend/src/dateRanges';
import { formatLastDone } from '../../../../frontend/src/exerciseLastDone';
import { weekStartDayFrom } from '../../../../frontend/src/trainingSummary';
import type { CardioOverview, CardioSession } from '../../../../frontend/src/types';
import { localDate } from '../../../../frontend/src/utils';
import { refreshTraining, useExercises, useWeightUnit } from '../../data/queries';
import { Button, Card, CardHeader, errorMessage, Loading } from '../../ui/components';
import { OFFLINE_MESSAGE, waitingForNetwork } from '../../data/offline';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';
import { showToast } from '../../ui/Toast';
import { CardioAllStats } from '../cardio/CardioAllStats';
import { deleteCardioEntry } from '../cardio/cardioData';
import { CardioPage } from '../cardio/CardioFields';
import { CardioShareSheet } from '../cardio/CardioShareSheet';
import { ExerciseOptionsMenu } from '../exercises/ExerciseOptionsMenu';
import { chartNeutral } from './contrast';
import { trainingIcons } from './icons';
import { Chip, Divider, MoreButton, Note, Segmented } from './parts';
import { useCardioOverview } from './trainingQueries';
import { haptics } from '../../ui/haptics';

const shortDay = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });

/**
 * Cardio in Training, as on the web: this week's cardio at the top of Sessions, a page of its
 * own for each cardio exercise in the library, and the trend with zone goals behind "Cardio trend".
 */

/** "Cardio this week" above Sessions; hidden until the account logs cardio or sets zones. */
export function CardioWeekStrip({ active = true }: { active?: boolean } = {}) {
  const overview = useCardioOverview(active);
  const router = useRouter();
  const { colors, radius, type } = useTheme();
  const strip = overview.data ? cardioWeekStrip(overview.data, localDate()) : null;
  if (!strip) return null;
  const goal = strip.zone2;
  const share =
    goal && strip.zonesSet
      ? Math.min(1, goal.completed_minutes / Math.max(goal.goal_minutes, 1))
      : 0;
  return (
    <Card accessibilityLabel="Cardio this week">
      <View style={styles.stripHead}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text accessibilityRole="header" style={[type.cardTitle, { color: colors.text }]}>
            Cardio this week
          </Text>
          <Text style={[type.title, type.number, { color: colors.text }]}>
            {strip.minutes}
            <Text style={[type.headline, { color: colors.muted }]}> min</Text>
            <Text style={[type.callout, { color: colors.secondary }]}>
              {' · '}
              {strip.sessions} {strip.sessions === 1 ? 'session' : 'sessions'}
            </Text>
          </Text>
        </View>
        <Button
          label="Log cardio"
          icon="plus"
          size="small"
          onPress={() => router.push('/cardio/log')}
        />
      </View>
      {goal && (
        <View style={{ gap: 6 }}>
          <View style={styles.goal}>
            <Text style={[type.footnote, { color: colors.secondary, flex: 1 }]}>Zone 2</Text>
            <Text style={[type.footnote, type.number, { color: colors.text, fontWeight: '600' }]}>
              {strip.zonesSet ? goal.completed_minutes : '–'} / {goal.goal_minutes} min
            </Text>
          </View>
          {strip.zonesSet && (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Zone 2 goal"
              accessibilityValue={{
                min: 0,
                max: goal.goal_minutes,
                now: goal.completed_minutes,
              }}
              style={[
                styles.goalTrack,
                { backgroundColor: colors.surface2, borderRadius: radius.pill },
              ]}
            >
              <View
                style={{
                  width: `${share * 100}%`,
                  height: '100%',
                  borderRadius: radius.pill,
                  backgroundColor: goal.complete ? colors.good : colors.accent,
                }}
              />
            </View>
          )}
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cardio trend"
        onPress={() => router.push('/cardio/trend')}
        hitSlop={8}
        style={({ pressed }) => [styles.trendLink, pressed && { opacity: 0.6 }]}
      >
        <Text style={[type.callout, { color: colors.accentText, fontWeight: '600' }]}>
          Cardio trend
        </Text>
        <Icon name="chevronRight" size={12} color={colors.accentText} />
      </Pressable>
    </Card>
  );
}

/** The overview's loading, offline and error states; null once it has loaded. */
function OverviewState({ overview }: { overview: ReturnType<typeof useCardioOverview> }) {
  if (waitingForNetwork(overview))
    return (
      <Note
        action={
          <Button label="Try again" variant="secondary" onPress={() => void overview.refetch()} />
        }
      >
        {OFFLINE_MESSAGE}
      </Note>
    );
  if (overview.isPending) return <Loading label="Loading cardio" />;
  if (overview.isError)
    return (
      <Note
        action={
          <Button label="Try again" variant="secondary" onPress={() => void overview.refetch()} />
        }
      >
        Could not load cardio.
      </Note>
    );
  return null;
}

/** Cardio trend: the weekly trend, all stats and the weekly zone goals. */
export function CardioTrendScreen() {
  const overview = useCardioOverview();
  return (
    <CardioPage title="Cardio trend">
      {overview.data ? (
        <>
          <CardioTrend overview={overview.data} />
          <ZoneGoals overview={overview.data} />
        </>
      ) : (
        <OverviewState overview={overview} />
      )}
    </CardioPage>
  );
}

/**
 * A cardio exercise's page, as a lift's: minutes per week, its records and its sessions. An
 * activity that matches no exercise (`activity-…`) has one too, so its sessions stay editable.
 */
export function CardioExerciseScreen({ exerciseId }: { exerciseId: string }) {
  const { colors, space, type } = useTheme();
  const client = useQueryClient();
  const exercises = useExercises();
  const overview = useCardioOverview();
  const [refreshing, setRefreshing] = useState(false);
  const library = useMemo(
    () => cardioLibrary(exercises.data ?? [], overview.data?.sessions ?? []),
    [exercises.data, overview.data?.sessions],
  );
  const machine = library.rows.find((row) => row.id === exerciseId);
  const sessions = library.sessions.get(exerciseId) ?? [];
  const exercise = isCardioActivityRow(exerciseId) ? undefined : machine;
  const last = sessions[0]?.session_date;
  const meta = [
    'Cardio',
    machine?.equipment,
    overview.data ? `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'}` : null,
    last ? `Last done ${formatLastDone(last, localDate())}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <Stack.Screen
        options={{
          title: machine?.name ?? 'Cardio',
          headerRight: exercise ? () => <ExerciseOptionsMenu exercise={exercise} /> : undefined,
        }}
      />
      <ScrollView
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
              void refreshTraining(client).finally(() => setRefreshing(false));
            }}
          />
        }
      >
        <Text style={[type.footnote, { color: colors.secondary }]}>{meta}</Text>
        {overview.data ? (
          <>
            <MinutesPerWeek overview={overview.data} sessions={sessions} />
            <CardioRecords name={machine?.name ?? ''} sessions={sessions} />
            <CardioHistory overview={overview.data} sessions={sessions} />
          </>
        ) : (
          <OverviewState overview={overview} />
        )}
      </ScrollView>
    </>
  );
}

function MinutesPerWeek({
  overview,
  sessions,
}: {
  overview: CardioOverview;
  sessions: CardioSession[];
}) {
  const { colors, type } = useTheme();
  const [range, setRange] = useState<TimeRange>('3m');
  const [selectedStart, setSelectedStart] = useState<string | null>(null);
  const today = localDate();
  const currentWeek = overview.current_week.week_start;
  const months = TIME_RANGE_OPTIONS.find((option) => option.value === range)!.months;
  const weeks = useMemo(
    () =>
      cardioMinutesPerWeek(
        sessions,
        weekStartDayFrom(currentWeek),
        today,
        cardioRangeWeeks(months),
      ),
    [sessions, currentWeek, today, months],
  );
  const found = weeks.findIndex((week) => week.start === selectedStart);
  const shownIndex = found >= 0 ? found : weeks.length - 1;
  const shown = weeks[shownIndex];
  const before = weeks[shownIndex - 1];
  const difference = before ? shown.minutes - before.minutes : null;
  const most = Math.max(1, ...weeks.map((week) => week.minutes));
  // Long ranges label a few weeks so the dates stay readable.
  const labelEvery = Math.max(1, Math.ceil(weeks.length / 6));
  const neutral = chartNeutral(colors);
  const tone =
    difference === null || difference === 0
      ? colors.muted
      : difference > 0
        ? colors.good
        : colors.danger;
  return (
    <Card accessibilityLabel="Minutes per week">
      <View accessibilityLiveRegion="polite" style={{ gap: 2 }}>
        <Text style={[type.largeTitle, type.number, { color: colors.text }]}>
          {shown.minutes}
          <Text style={[type.headline, { color: colors.muted }]}> min</Text>
        </Text>
        <Text style={[type.footnote, { color: colors.secondary }]}>
          {shown.start === currentWeek ? 'This week' : `Week of ${shortDay(shown.start)}`} ·{' '}
          {shown.sessions} {shown.sessions === 1 ? 'session' : 'sessions'}
        </Text>
        {difference !== null && (
          <View style={styles.delta}>
            {difference !== 0 && (
              <Icon
                name={difference > 0 ? trainingIcons.up : trainingIcons.down}
                size={12}
                color={tone}
              />
            )}
            <Text style={[type.footnote, type.number, { color: tone, fontWeight: '600' }]}>
              {difference === 0
                ? 'No change'
                : `${difference > 0 ? '+' : '−'}${Math.abs(difference)} min`}{' '}
              vs previous week
            </Text>
          </View>
        )}
      </View>
      <Segmented
        accessibilityLabel="Minutes per week range"
        values={TIME_RANGE_OPTIONS.map((option) => RANGE_LABELS[option.value])}
        selectedIndex={TIME_RANGE_OPTIONS.findIndex((option) => option.value === range)}
        onChange={(index) => {
          setRange(TIME_RANGE_OPTIONS[index].value);
          setSelectedStart(null);
        }}
      />
      <View style={[styles.bars, weeks.length > 16 && { gap: 1 }]}>
        {weeks.map((week, index) => {
          const active = index === shownIndex;
          return (
            <Pressable
              key={week.start}
              accessibilityRole="button"
              accessibilityLabel={`Week of ${shortDay(week.start)}: ${week.minutes} min`}
              accessibilityState={{ selected: active }}
              onPress={() => {
                haptics.selection();
                setSelectedStart(week.start);
              }}
              style={styles.barColumn}
            >
              <View style={[styles.track, { borderBottomColor: colors.line }]}>
                <View
                  style={[
                    styles.bar,
                    weeks.length > 16 && { width: '80%' },
                    week.minutes
                      ? {
                          height: `${Math.max(3, (week.minutes / most) * 100)}%`,
                          backgroundColor: active ? colors.accent : neutral,
                        }
                      : {
                          height: '4%',
                          borderWidth: 1,
                          borderStyle: 'dashed',
                          borderColor: active ? colors.accent : colors.muted,
                        },
                  ]}
                />
              </View>
              {/* Wider than a narrow week's column, so a label overflows onto its unlabelled neighbours. */}
              <Text
                style={[
                  type.caption,
                  styles.weekLabel,
                  { color: active ? colors.text : colors.muted },
                ]}
                numberOfLines={1}
              >
                {(weeks.length - 1 - index) % labelEvery === 0 ? shortDay(week.start) : ' '}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

/** The web's grid of records: longest, most calories, the machine's best and the session count. */
function CardioRecords({ name, sessions }: { name: string; sessions: CardioSession[] }) {
  const { colors, type } = useTheme();
  const records = cardioRecords(name, sessions);
  const tile = (record: (typeof records)[number]) => (
    <View key={record.key} style={styles.record}>
      <Text style={[type.footnote, { color: colors.muted }]} numberOfLines={1}>
        {record.label}
      </Text>
      <Text
        style={[type.title, type.number, { color: colors.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {record.value === null
          ? '–'
          : `${record.value.toLocaleString(undefined, { maximumFractionDigits: 1 })}${record.unit ? ` ${record.unit}` : ''}`}
      </Text>
      <Text style={[type.caption, { color: colors.muted }]} numberOfLines={1}>
        {record.date
          ? `${record.key === 'sessions' ? 'Since ' : ''}${shortDay(record.date)}`
          : 'Not logged'}
      </Text>
    </View>
  );
  return (
    <Card accessibilityLabel="Records" style={styles.records}>
      {[records.slice(0, 2), records.slice(2)].map((row, index) => (
        <View key={index}>
          {index > 0 && (
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                backgroundColor: colors.line,
              }}
            />
          )}
          <View style={styles.recordsRow}>
            {tile(row[0])}
            <View style={[styles.recordsDivider, { backgroundColor: colors.line }]} />
            {tile(row[1])}
          </View>
        </View>
      ))}
    </Card>
  );
}

function CardioTrend({ overview }: { overview: CardioOverview }) {
  const { colors, type } = useTheme();
  const [metricKey, setMetricKey] = useState<CardioTrendMetricKey>('time');
  const [selectedStart, setSelectedStart] = useState<string | null>(null);
  const [distanceKey, setDistanceKey] = useState<string | null>(null);
  const today = localDate();
  const view = useMemo(
    () =>
      cardioTrendSelection(
        overview.sessions,
        overview.current_week.week_start,
        today,
        metricKey,
        selectedStart,
        distanceKey,
      ),
    [
      overview.sessions,
      overview.current_week.week_start,
      today,
      metricKey,
      selectedStart,
      distanceKey,
    ],
  );
  const { selected, metric, value, difference, maximum } = view;
  // The web's grey bars, darkened where needed to keep 3:1 on the card.
  const neutral = chartNeutral(colors);
  return (
    <Card accessibilityLabel="Weekly cardio trend">
      <Segmented
        accessibilityLabel="Cardio trend metric"
        values={CARDIO_TREND_METRICS.map((item) => item.label)}
        selectedIndex={CARDIO_TREND_METRICS.findIndex((item) => item.key === metricKey)}
        onChange={(index) => setMetricKey(CARDIO_TREND_METRICS[index].key)}
      />
      {metricKey === 'distance' && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
          accessibilityLabel="Distance activity"
        >
          {view.distanceGroups.map((group) => (
            <Chip
              key={group.key}
              label={group.label}
              selected={view.distanceGroup?.key === group.key}
              onPress={() => setDistanceKey(group.key)}
            />
          ))}
        </ScrollView>
      )}
      <View accessibilityLiveRegion="polite" style={{ gap: 2 }}>
        <Text style={[type.caption, styles.kicker, { color: colors.muted }]}>
          {(
            `${selected.start === overview.current_week.week_start ? 'This week' : 'Week'} · ` +
            `${shortDay(selected.start)} – ${shortDay(selected.end)}`
          ).toUpperCase()}
        </Text>
        <Text style={[type.largeTitle, type.number, { color: colors.text }]}>
          {value === null ? '—' : formatCardioAmount(value)}
          <Text style={[type.headline, { color: colors.muted }]}>
            {' '}
            {'suffix' in metric ? `${metric.unit} ${metric.suffix}` : metric.unit}
          </Text>
        </Text>
        <Text style={[type.footnote, { color: colors.secondary }]}>
          {selected.sessions} {selected.sessions === 1 ? 'session' : 'sessions'}
          {difference !== null &&
            ` · ${
              Math.abs(difference) < 0.05
                ? 'No change'
                : `${difference > 0 ? '↑' : '↓'} ${formatCardioAmount(Math.abs(difference))} ${metric.unit}`
            } vs previous week`}
        </Text>
      </View>
      <View style={styles.bars} accessibilityLabel="Last eight weeks">
        {view.weeks.slice(1).map((week) => {
          const amount = week[metricKey];
          const active = selected.start === week.start;
          return (
            <Pressable
              key={week.start}
              accessibilityRole="button"
              accessibilityLabel={`Week of ${shortDay(week.start)}: ${amount === null ? 'not logged' : `${formatCardioAmount(amount)} ${metric.unit}`}`}
              accessibilityState={{ selected: active }}
              onPress={() => {
                haptics.selection();
                setSelectedStart(week.start);
              }}
              style={styles.barColumn}
            >
              {/* The web's bars: grey weeks and the chosen one in accent, on a baseline. */}
              <View style={[styles.track, { borderBottomColor: colors.line }]}>
                <View
                  style={[
                    styles.bar,
                    amount === null
                      ? {
                          height: '4%',
                          borderWidth: 1,
                          borderStyle: 'dashed',
                          borderColor: colors.muted,
                        }
                      : {
                          height: `${Math.max(3, (amount / maximum) * 100)}%`,
                          backgroundColor: active ? colors.accent : neutral,
                        },
                  ]}
                />
              </View>
              <Text
                style={[type.caption, { color: active ? colors.text : colors.muted, fontSize: 10 }]}
                numberOfLines={1}
              >
                {shortDay(week.start)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.weekStats}>
        <WeekStat
          label="Avg HR"
          value={selected.heartRate === null ? '—' : `${Math.round(selected.heartRate)} bpm`}
        />
        <WeekStat label="Avg MET" value={selected.mets === null ? '—' : selected.mets.toFixed(1)} />
        <WeekStat
          label={metricKey === 'time' ? (view.distanceGroup?.label ?? 'Distance') : 'Time'}
          value={
            metricKey === 'time'
              ? view.selectedDistance === null
                ? '—'
                : `${formatCardioAmount(view.selectedDistance)} km`
              : `${formatCardioAmount(selected.time)} min`
          }
        />
      </View>
      <CardioAllStats periods={overview.energy_periods} weekEnd={overview.current_week.week_end} />
    </Card>
  );
}

function WeekStat({ label, value }: { label: string; value: string }) {
  const { colors, radius, type } = useTheme();
  return (
    <View style={[styles.weekStat, { backgroundColor: colors.surface2, borderRadius: radius.md }]}>
      <Text style={[type.caption, { color: colors.muted }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[type.callout, type.number, { color: colors.text, fontWeight: '700' }]}>
        {value}
      </Text>
    </View>
  );
}

/** One exercise's sessions by week, each opening to its details and actions. */
function CardioHistory({
  overview,
  sessions,
}: {
  overview: CardioOverview;
  sessions: CardioSession[];
}) {
  const { colors, type } = useTheme();
  const [weeks, setWeeks] = useState(CARDIO_HISTORY_WEEKS_PER_PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sharing, setSharing] = useState<CardioSession | null>(null);
  const client = useQueryClient();
  // Deleting a session deletes its workout only when that is all the workout holds.
  const perWorkout = useMemo(
    () => cardioSessionsPerWorkout(overview.sessions),
    [overview.sessions],
  );
  const remove = (session: CardioSession, deletion: CardioDeletion) =>
    Alert.alert(
      'Delete session?',
      `Delete ${session.activity_type} on ${prettyDate(session.session_date)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete session',
          style: 'destructive',
          onPress: () =>
            void deleteCardioEntry(deletion).then(
              () => {
                setOpenId(null);
                void refreshTraining(client);
                showToast('Session deleted');
              },
              (reason) =>
                showToast(errorMessage(reason), undefined, {
                  variant: 'error',
                }),
            ),
        },
      ],
    );
  const weekStartDay = weekStartDayFrom(overview.current_week.week_start);
  const groups = useMemo(
    () => groupCardioHistory(sessions, weekStartDay),
    [sessions, weekStartDay],
  );
  return (
    <Card accessibilityLabel="Cardio history">
      <CardHeader title="History" />
      {sessions.length === 0 && <Note>No sessions logged yet.</Note>}
      {groups.slice(0, weeks).map((group) => (
        <View key={group.start} style={{ gap: 2 }}>
          <View style={styles.weekHeader}>
            <Text style={[type.footnote, { color: colors.secondary, fontWeight: '600', flex: 1 }]}>
              Week of {prettyDate(group.start)}
            </Text>
            <Text style={[type.footnote, type.number, { color: colors.secondary }]}>
              {group.sessions.reduce((total, item) => total + item.duration_minutes, 0)} min
            </Text>
          </View>
          {group.sessions.map((session, index) => (
            <View key={session.id}>
              {index > 0 && <Divider inset={44} />}
              <CardioRow
                session={session}
                open={openId === session.id}
                onToggle={() => setOpenId(openId === session.id ? null : session.id)}
                onShare={() => setSharing(session)}
                onDelete={(() => {
                  const deletion = cardioDeletion(session, perWorkout);
                  return deletion ? () => remove(session, deletion) : undefined;
                })()}
              />
            </View>
          ))}
        </View>
      ))}
      {groups.length > weeks && (
        <MoreButton
          label="Show earlier weeks"
          onPress={() => setWeeks(weeks + CARDIO_HISTORY_WEEKS_PER_PAGE)}
        />
      )}
      {sharing && <CardioShareSheet session={sharing} onClose={() => setSharing(null)} />}
    </Card>
  );
}

function CardioRow({
  session,
  open,
  onToggle,
  onShare,
  onDelete,
}: {
  session: CardioSession;
  open: boolean;
  onToggle: () => void;
  onShare: () => void;
  /** Absent for a session inside a workout, which is removed in that workout. */
  onDelete?: () => void;
}) {
  const { colors, type } = useTheme();
  const unit = useWeightUnit();
  const router = useRouter();
  const linked = session.source_workout_id;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${session.activity_type}, ${prettyDate(session.session_date)}, ${session.duration_minutes} minutes`}
        onPress={() => {
          haptics.selection();
          onToggle();
        }}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
      >
        <View style={[styles.activityIcon, { backgroundColor: colors.accentSoft }]}>
          <Icon name={trainingIcons.heart} size={16} color={colors.accentText} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          {/* The page names the exercise, so each row leads with its date, as on the web. */}
          <Text style={[type.callout, { color: colors.text, fontWeight: '600' }]} numberOfLines={1}>
            {prettyDate(session.session_date)}
          </Text>
          <Text style={[type.caption, { color: colors.secondary }]} numberOfLines={1}>
            {cardioSessionContextLabel(session)}
          </Text>
        </View>
        <Text style={[type.callout, type.number, { color: colors.text, fontWeight: '600' }]}>
          {session.duration_minutes} min
        </Text>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={12} color={colors.muted} />
      </Pressable>
      {open && (
        <View style={styles.rowDetail}>
          <Text style={[type.footnote, { color: colors.secondary }]}>
            {cardioSessionEnergy(session, unit)}
          </Text>
          <Text style={[type.footnote, { color: colors.secondary }]}>
            {cardioSessionPerformance(session)}
          </Text>
          <View style={styles.rowActions}>
            <Button label="Share card" variant="link" onPress={onShare} />
            <Button
              label={hasCardioMetrics(session) ? 'Edit metrics' : 'Log metrics'}
              variant="link"
              onPress={() =>
                router.push({
                  pathname: '/cardio/metrics/[id]',
                  params: { id: session.id },
                })
              }
            />
            <Button
              label="Edit"
              variant="link"
              accessibilityLabel={
                linked
                  ? `Edit ${session.activity_type} on ${session.session_date} in its workout`
                  : undefined
              }
              // A session inside a workout is edited there, as on the web.
              onPress={() =>
                linked
                  ? router.push({
                      pathname: '/edit-workout/[id]',
                      params: { id: linked },
                    })
                  : router.push({
                      pathname: '/cardio/edit/[id]',
                      params: { id: session.id },
                    })
              }
            />
            {!!linked && (
              <Button
                label="Open workout"
                variant="link"
                onPress={() =>
                  router.push({
                    pathname: '/training/session/[id]',
                    params: { id: linked },
                  })
                }
              />
            )}
            {onDelete && <Button label="Delete" variant="link" onPress={onDelete} />}
          </View>
        </View>
      )}
    </View>
  );
}

function ZoneGoals({ overview }: { overview: CardioOverview }) {
  const { colors, radius, type } = useTheme();
  const router = useRouter();
  const zones = overview.cardio_preferences?.heart_rate_zones ?? [];
  const zonesSet = zones.length > 0;
  const goals = overview.goal_weeks ?? [{ zone: 2, ...overview.current_week }];
  return (
    <Card accessibilityLabel="Weekly zone goals">
      <CardHeader
        title="Weekly zone goals"
        action={
          <Button label="Edit zones" variant="link" onPress={() => router.push('/cardio/zones')} />
        }
      />
      {goals.map((goal, index) => {
        const range = zones.find((item) => item.zone === goal.zone);
        const share = zonesSet
          ? Math.min(1, goal.completed_minutes / Math.max(goal.goal_minutes, 1))
          : 0;
        return (
          <View key={goal.zone} style={{ gap: 8 }}>
            {index > 0 && <Divider />}
            <View style={styles.goal}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.callout, { color: colors.text, fontWeight: '600' }]}>
                  Zone {goal.zone}
                </Text>
                {range && (
                  <Text style={[type.caption, { color: colors.muted }]}>
                    {range.min_bpm}–{range.max_bpm} bpm
                  </Text>
                )}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text
                  style={[type.callout, type.number, { color: colors.text, fontWeight: '700' }]}
                >
                  {zonesSet ? goal.completed_minutes : '–'} / {goal.goal_minutes} min
                </Text>
                {zonesSet && (
                  <Text
                    style={[
                      type.caption,
                      { color: goal.complete ? colors.good : colors.secondary },
                    ]}
                  >
                    {goal.complete ? 'Goal reached' : `${goal.remaining_minutes} min to go`}
                  </Text>
                )}
              </View>
            </View>
            {zonesSet && (
              <View
                style={[
                  styles.goalTrack,
                  {
                    backgroundColor: colors.surface2,
                    borderRadius: radius.pill,
                  },
                ]}
              >
                <View
                  style={{
                    width: `${share * 100}%`,
                    height: '100%',
                    borderRadius: radius.pill,
                    backgroundColor: goal.complete ? colors.good : colors.accent,
                  }}
                />
              </View>
            )}
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  stripHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  trendLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  delta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  records: { padding: 0, gap: 0 },
  recordsRow: { flexDirection: 'row' },
  recordsDivider: { width: StyleSheet.hairlineWidth },
  record: { flex: 1, gap: 3, paddingHorizontal: 16, paddingVertical: 14 },
  kicker: { fontWeight: '600', letterSpacing: 0.6 },
  bars: { flexDirection: 'row', gap: 4, height: 136, alignItems: 'flex-end' },
  barColumn: { flex: 1, alignItems: 'center', gap: 6, height: '100%' },
  track: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderBottomWidth: 1,
  },
  bar: { width: '65%', borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  weekLabel: { fontSize: 10, width: 52, textAlign: 'center' },
  weekStats: { flexDirection: 'row', gap: 8 },
  weekStat: { flex: 1, gap: 4, paddingHorizontal: 11, paddingVertical: 10 },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  activityIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowDetail: { paddingLeft: 44, paddingBottom: 12, gap: 4 },
  rowActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 16,
    rowGap: 2,
  },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  goalTrack: { height: 6, overflow: 'hidden' },
});
