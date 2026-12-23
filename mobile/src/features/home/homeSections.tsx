import { memo, useCallback, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import {
  activityCardSettings,
  homeSectionLists,
  homeSectionRows,
  homeSectionSettings,
  type HomeLayout,
  type HomeSectionId,
} from '../../../../frontend/src/homeLayout';
import type { HeatmapDay } from '../../../../frontend/src/types';
import { HomeTrainingBlockCard } from '../blocks';
import { FriendsActivityCard } from '../social';
import { CheckInCard } from './CheckInCard';
import { HoldableCard } from './homeHold';
import { ConsistencyCard, type LiveWorkoutType } from './ConsistencyCard';
import { BodyweightTrendCard, CardioGoalCard } from './HalfCards';
import {
  BodyGoalCard,
  CardioDistanceCard,
  ExerciseSpotlightCard,
  FriendsWeekCard,
  MuscleFreshnessCard,
} from './InsightCards';
import { MuscleSetsCard } from './MuscleSetsCard';
import { ProfileCard } from './ProfileCard';
import { RecordsCard } from './RecordsCard';
import { BodyweightStat, CardioSessionsStat, WorkoutsStat } from './StatCards';
import { ThisWeekCard } from './ThisWeekCard';
import { UpNextCard } from './UpNextCard';

export interface HomeCardContext {
  layout: HomeLayout;
  /** The card's share of the six-column row; under 6 draws the compact version. */
  span: number;
  liveDate: string | null;
  /** The live workout's type, for its day's colour on the calendar. */
  liveType: LiveWorkoutType | null;
  onPressDay: (date: string, entry: HeatmapDay | undefined) => void;
  onOpenLive: () => void;
}

/**
 * Every Home section the app draws, keyed as the saved layout names them (frontend/src/
 * homeLayout.ts). A null entry is a section the app doesn't draw yet: Home and the layout editor
 * skip it, as the web skips the training block while there is no block, and moving the other
 * cards keeps its place in the saved order.
 */
export const HOME_CARDS: Record<HomeSectionId, ((context: HomeCardContext) => ReactNode) | null> = {
  'next-workout': () => <UpNextCard />,
  profile: () => <ProfileCard />,
  'training-block': ({ layout }) => (
    <HomeTrainingBlockCard style={homeSectionSettings(layout, 'training_block').style} />
  ),
  workouts: ({ layout }) => <WorkoutsStat settings={activityCardSettings(layout, 'workouts')} />,
  'cardio-sessions': ({ layout }) => (
    <CardioSessionsStat settings={activityCardSettings(layout, 'cardio_sessions')} />
  ),
  'weekly-bodyweight': () => <BodyweightStat />,
  'this-week': ({ liveDate, onPressDay, onOpenLive }) => (
    <ThisWeekCard liveDate={liveDate} onPressDay={onPressDay} onOpenLive={onOpenLive} />
  ),
  consistency: ({ liveDate, liveType, onPressDay, onOpenLive }) => (
    <ConsistencyCard
      liveDate={liveDate}
      liveType={liveType}
      onPressDay={onPressDay}
      onOpenLive={onOpenLive}
    />
  ),
  'muscle-sets': () => <MuscleSetsCard />,
  zone2: ({ layout }) => <CardioGoalCard settings={homeSectionSettings(layout, 'zone2')} />,
  'bodyweight-trend': () => <BodyweightTrendCard />,
  'combined-check-in': ({ layout }) => (
    <CheckInCard settings={homeSectionSettings(layout, 'check_in')} />
  ),
  records: () => <RecordsCard />,
  friends: () => <FriendsActivityCard />,
  'body-goal': ({ span }) => <BodyGoalCard compact={span < 6} />,
  'exercise-spotlight': ({ layout }) => (
    <ExerciseSpotlightCard settings={homeSectionSettings(layout, 'exercise_spotlight')} />
  ),
  'muscle-freshness': ({ span }) => <MuscleFreshnessCard compact={span < 6} />,
  'cardio-distance': ({ layout }) => (
    <CardioDistanceCard settings={homeSectionSettings(layout, 'cardio_distance')} />
  ),
  'friends-week': ({ span }) => <FriendsWeekCard compact={span < 6} />,
};

export const appDrawsSection = (id: HomeSectionId) => HOME_CARDS[id] !== null;

type HomeRowCards = ReturnType<typeof homeSectionRows>[number];

type HomeRowContext = Omit<HomeCardContext, 'span'> & {
  /** Called after a stationary 500 ms hold on a Home card when editing is allowed. */
  onHoldToEdit?: () => void;
};

/**
 * Home's visible sections in the saved order, packed into the web's six-column rows: three stat
 * cards or two half cards share a row, and a compact card leaves the rest of its row empty.
 * A stationary 500 ms hold on a card (not the empty part of a row) opens Edit Home.
 *
 * Rows and cards are memoised, and the callbacks handed to them keep one identity: Home redraws
 * for its own reasons (a tab change, pull to refresh, a sheet opening, the live workout's sets),
 * and each card reads its own data, so a card draws again only when what it is given changes.
 */
export function useHomeRows({
  layout,
  liveDate,
  liveType,
  onPressDay,
  onOpenLive,
  onHoldToEdit,
}: HomeRowContext) {
  const rows = useMemo(
    () => homeSectionRows(homeSectionLists(layout, appDrawsSection).visible, layout.widths),
    [layout],
  );
  const latest = useRef({ onPressDay, onOpenLive, onHoldToEdit });
  useLayoutEffect(() => {
    latest.current = { onPressDay, onOpenLive, onHoldToEdit };
  });
  const pressDay = useCallback<HomeCardContext['onPressDay']>(
    (date, entry) => latest.current.onPressDay(date, entry),
    [],
  );
  const openLive = useCallback(() => latest.current.onOpenLive(), []);
  const hold = useCallback(() => latest.current.onHoldToEdit?.(), []);
  const holdable = !!onHoldToEdit;
  const category = liveType?.category;
  const workoutTypeId = liveType?.workoutTypeId ?? null;
  const live = useMemo(
    () => (category ? { category, workoutTypeId } : null),
    [category, workoutTypeId],
  );
  const renderRow = useCallback(
    (row: HomeRowCards) => (
      <HomeRow
        row={row}
        layout={layout}
        liveDate={liveDate}
        liveType={live}
        onPressDay={pressDay}
        onOpenLive={openLive}
        onHoldToEdit={holdable ? hold : undefined}
      />
    ),
    [layout, liveDate, live, pressDay, openLive, holdable, hold],
  );
  return { rows, rowKey: homeRowKey, renderRow };
}

function homeRowKey(row: HomeRowCards) {
  return row.map((item) => item.id).join();
}

/** One row of Home's grid: a full-width card, or two or three smaller cards side by side. */
const HomeRow = memo(function HomeRow({
  row,
  onHoldToEdit,
  ...context
}: HomeRowContext & { row: HomeRowCards }) {
  const used = row.reduce((total, item) => total + item.span, 0);
  const card = (id: HomeSectionId, span: number) =>
    HOME_CARDS[id] ? (
      <HoldableCard onHold={onHoldToEdit} testID={`home-card-${id}`}>
        <HomeCard id={id} span={span} {...context} />
      </HoldableCard>
    ) : null;
  if (row.length === 1 && used === 6) return card(row[0].id, 6);
  return (
    <View style={{ flexDirection: 'row', gap: row.every((item) => item.span === 2) ? 8 : 12 }}>
      {row.map((item) => (
        <View key={item.id} style={{ flex: item.span, minWidth: 0 }}>
          {card(item.id, item.span)}
        </View>
      ))}
      {used < 6 && <View style={{ flex: 6 - used }} />}
    </View>
  );
});

/** A card's content, drawn again only when its own inputs change, not when its hold does. */
const HomeCard = memo(function HomeCard({
  id,
  ...context
}: HomeCardContext & { id: HomeSectionId }) {
  return HOME_CARDS[id]?.(context) ?? null;
});
