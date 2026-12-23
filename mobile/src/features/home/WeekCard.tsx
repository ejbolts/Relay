import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  calendarDayLook,
  liveWorkoutColor,
  todayOutlineColors,
  weekStripLabels,
} from '../../../../frontend/src/calendarDayLook';
import { calendarWeekdays } from '../../../../frontend/src/calendarRange';
import {
  addDays,
  parseLocalDate,
  weekStartDayFrom,
  weekStartFor,
} from '../../../../frontend/src/trainingSummary';
import { splitCalendarDays } from '../../../../frontend/src/trainingSplit';
import type { DashboardData, HeatmapDay } from '../../../../frontend/src/types';
import { localDate } from '../../../../frontend/src/utils';
import {
  parseWeekCardView,
  WEEK_CARD_VIEW_KEY,
  WEEK_CARD_VIEWS,
  weekCardNote,
} from '../../../../frontend/src/weekCard';
import { readJson, writeJson } from '../../data/deviceStorage';
import { useDashboard } from '../../data/queries';
import type { homeSectionFolds } from '../../../../frontend/src/homeLayout';
import { homeActivityStats, weekSummary } from '../../../../frontend/src/homeStats';
import { Collapsible } from '../../ui/Collapsible';
import { Card, CardHeader, ErrorState, errorMessage, Loading } from '../../ui/components';
import { haptics } from '../../ui/haptics';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';
import { mixColor } from './color';
import { DayRing } from './DayRing';
import { useDashboardWithFinished } from './finishedPreviews';
import { useTypeColors } from './homeData';
import { homeIcons } from './homeIcons';
import { prettyDate } from '../../../../frontend/src/appShared';
import { useActivityWeeks } from './StatCards';
import { WeekCardCalendar, type LiveWorkoutType } from './WeekCardCalendar';

/**
 * Home's one card for training days, as on the web: this week's strip, which the calendar button
 * opens out into the full training calendar, and back. One view folds away as the other unfolds,
 * and the phone remembers which was last open. The header sums up the week, leaving out the
 * counts whose own cards are on Home (`folds`).
 */
export function WeekCard({
  folds,
  liveDate,
  liveType,
  onPressDay,
  onOpenLive,
}: {
  folds: ReturnType<typeof homeSectionFolds>;
  liveDate: string | null;
  liveType: LiveWorkoutType | null;
  onPressDay: (date: string, entry: HeatmapDay | undefined) => void;
  onOpenLive: () => void;
}) {
  const { colors, type } = useTheme();
  const dashboard = useDashboard();
  const { weeks, haveWorkouts } = useActivityWeeks();
  const [view, setView] = useState(() => parseWeekCardView(readJson<unknown>(WEEK_CARD_VIEW_KEY)));
  // Finished workouts still being sent count too, as on the web.
  const data = useDashboardWithFinished(dashboard.data);
  const activity = homeActivityStats({
    weeks,
    haveWorkouts,
    data,
    workoutWeeks: 1,
    cardioWeeks: 1,
  });
  const summary = data
    ? weekSummary(folds, {
        workouts: activity.workoutsThisWeek,
        cardio: activity.cardioSessionsThisWeek,
        streak: data.current_streak ?? 0,
      })
    : null;
  const { title, switchTo, switchLabel } = WEEK_CARD_VIEWS[view];
  const note = weekCardNote(view, summary);

  return (
    <Card>
      <CardHeader
        title={title}
        action={
          <View style={styles.actions}>
            {!!note && (
              <Text style={[type.caption, styles.note, { color: colors.muted }]}>{note}</Text>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={switchLabel}
              hitSlop={12}
              onPress={() => {
                haptics.selection();
                setView(switchTo);
                writeJson(WEEK_CARD_VIEW_KEY, switchTo);
              }}
              style={({ pressed }) => pressed && { opacity: 0.6 }}
            >
              <Icon name={homeIcons[switchTo]} size={20} color={colors.accentText} />
            </Pressable>
          </View>
        }
      />
      {dashboard.isPending ? (
        <Loading label="Loading this week" />
      ) : !data ? (
        <ErrorState
          message={errorMessage(dashboard.error)}
          onRetry={() => void dashboard.refetch()}
        />
      ) : (
        <View style={styles.views}>
          <Collapsible open={view === 'week'} style={styles.view}>
            <WeekStrip
              data={data}
              liveDate={liveDate}
              liveType={liveType}
              onPressDay={onPressDay}
              onOpenLive={onOpenLive}
            />
          </Collapsible>
          <Collapsible open={view === 'calendar'} style={styles.view}>
            <WeekCardCalendar
              data={data}
              liveDate={liveDate}
              liveType={liveType}
              onPressDay={onPressDay}
              onOpenLive={onOpenLive}
            />
          </Collapsible>
        </View>
      )}
    </Card>
  );
}

/**
 * This week's seven days as large tiles, each naming the workout types trained that day. Days are
 * coloured as on the calendar: the split's planned or missed ones faintly, and today's ring in its
 * workout's colours. Every day opens: a logged one its workouts, the others their plan or a new
 * workout (`onPressDay`); the live workout's day reopens the logger.
 */
function WeekStrip({
  data,
  liveDate,
  liveType,
  onPressDay,
  onOpenLive,
}: {
  data: DashboardData;
  liveDate: string | null;
  liveType: LiveWorkoutType | null;
  onPressDay: (date: string, entry: HeatmapDay | undefined) => void;
  onOpenLive: () => void;
}) {
  const { colors, type } = useTheme();
  const { types, categoryColors } = useTypeColors();
  const today = localDate();
  const weekStartDay = weekStartDayFrom(data.weekly_sets?.week_start ?? data.zone2?.week_start);
  const entries = useMemo(
    () => new Map((data.heatmap ?? []).map((entry) => [entry.workout_date, entry])),
    [data.heatmap],
  );
  const splitDays = useMemo(
    () => splitCalendarDays(data.training_split, today, 6),
    [data.training_split, today],
  );
  const liveColor = liveDate ? liveWorkoutColor(liveType, types, categoryColors) : null;
  const weekStart = weekStartFor(today, weekStartDay);
  const letters = calendarWeekdays(weekStartDay);
  return (
    <View style={styles.strip} accessibilityLabel="This week">
      {Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)).map((key, index) => {
        const entry = entries.get(key);
        const live = key === liveDate;
        const { dayTypes, ring, scheduledRing, scheduledNote } = calendarDayLook({
          date: key,
          today,
          entry,
          inProgress: live,
          types,
          categoryColors,
          splitDays,
        });
        const future = key > today;
        // As on the calendar: the type being logged, the types logged, or the split's plan.
        const todayColors = todayOutlineColors({ ring, scheduledRing }, live ? liveColor : null);
        const label = live
          ? `Resume workout in progress for ${prettyDate(key)}`
          : entry
            ? `View ${entry.workout_count} ${entry.workout_count === 1 ? 'workout' : 'workouts'} for ${prettyDate(key)}`
            : `${prettyDate(key)}, ${scheduledNote ?? 'no workouts'}`;
        return (
          <View key={key} style={styles.slot}>
            {key === today && (
              <View testID="week-today-outline" pointerEvents="none" style={styles.todayOutline}>
                <DayRing colors={todayColors.length ? todayColors : [colors.accent]} radius={16} />
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: key === today }}
              onPress={() => (live ? onOpenLive() : onPressDay(key, entry))}
              style={({ pressed }) => [
                styles.day,
                !future && {
                  backgroundColor: live && !liveColor ? colors.accentSoft : colors.surface2,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              {live && liveColor && (
                <View
                  testID="week-live-tint"
                  pointerEvents="none"
                  style={[styles.liveTint, { backgroundColor: liveColor }]}
                />
              )}
              {live ? null : ring.length ? (
                <DayRing colors={ring} radius={12} />
              ) : scheduledRing.length ? (
                // As faint as the calendar draws a planned or missed day.
                <DayRing colors={scheduledRing} radius={12} opacity={future ? 0.4 : 0.32} />
              ) : future ? (
                <DayRing colors={[colors.lineStrong]} radius={12} width={1} />
              ) : null}
              <Text style={[styles.weekday, { color: colors.muted }]}>{letters[index]}</Text>
              <Text
                style={[
                  styles.date,
                  type.number,
                  { color: future ? colors.muted : colors.text },
                  future && { fontWeight: '500' },
                ]}
              >
                {parseLocalDate(key).getDate()}
              </Text>
              <View style={styles.types}>
                {live ? (
                  <View style={[styles.liveDot, { backgroundColor: liveColor ?? colors.accent }]} />
                ) : (
                  weekStripLabels(dayTypes, categoryColors).map((item) => (
                    <Text
                      key={item.id}
                      numberOfLines={1}
                      style={[
                        styles.typeName,
                        {
                          color: item.color
                            ? mixColor(item.color, colors.text, 0.65)
                            : colors.muted,
                        },
                      ]}
                    >
                      {item.text}
                    </Text>
                  ))
                )}
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  note: { flexShrink: 1, textAlign: 'right' },
  // Room for today's outline, which sits just outside its day, while a view folds.
  views: { margin: -4 },
  view: { padding: 4 },
  strip: { flexDirection: 'row', gap: 8 },
  slot: { flex: 1, minWidth: 0 },
  todayOutline: {
    position: 'absolute',
    top: -4,
    left: -4,
    right: -4,
    bottom: -4,
  },
  liveTint: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 12,
    opacity: 0.14,
  },
  day: {
    borderRadius: 12,
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 7,
    paddingHorizontal: 2,
  },
  weekday: { fontSize: 10, fontWeight: '600', lineHeight: 14 },
  date: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  types: { height: 24, alignSelf: 'stretch', alignItems: 'center', marginTop: 2 },
  typeName: { fontSize: 9, fontWeight: '600', lineHeight: 12, maxWidth: '100%' },
  liveDot: { width: 6, height: 6, borderRadius: 3, marginTop: 3 },
});
