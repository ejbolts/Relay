import { useMemo, useState } from 'react';
import { useWorkoutTypes } from './workoutTypesContext';
import { calendarDayTypes, calendarLegendTypes } from './workoutTypes';
import { entriesInMonths } from './calendarRange';
import { splitCalendarDays } from './trainingSplit';
import { PlannedDaySheet } from './lazyScreens';
import type { PlannedStart } from './PlannedDaySheet';
// W3 (mobile Home): the calendar's day rule, shared with the app.
import { calendarDayTarget, missedDayOn, type MissedDay } from './plannedDay';
import type { DashboardData, TrackedWorkout, TrainingSplit, WorkoutTypeColors } from './types';
import {
  WeekStrip,
  WorkoutCalendar,
  WorkoutCalendarLegend,
  type OlderHistoryProps,
} from './WorkoutCalendar';
import { liveWorkoutColor } from './calendarDayLook';
import { CalendarCreateWorkoutDialog } from './CalendarCreateWorkoutDialog';
import { CalendarDayDetail } from './lazyScreens';
import { localDate } from './utils';
import { readActiveWorkoutDraft } from './workoutDraft';

export function InteractiveWorkoutCalendar({
  entries,
  workouts,
  olderHistory,
  split,
  categoryColors,
  activeWorkout,
  activeWorkoutDate,
  onResumeWorkout,
  onEditWorkout,
  onOpenWorkout,
  onStartWorkout,
  onReplaceActiveWorkout,
  onEditSplit,
  hiddenCategories: shownHiddenCategories,
  onHiddenCategoriesChange,
  weekStartDay,
}: {
  entries: DashboardData['heatmap'];
  /** Given, shows only this week's days (Home's own section) instead of the calendar. */
  weekStartDay?: number;
  workouts: TrackedWorkout[];
  olderHistory?: OlderHistoryProps;
  /** The saved split, whose planned and missed days get a faint outline in the calendar. */
  split?: TrainingSplit | null;
  categoryColors: WorkoutTypeColors;
  activeWorkout: boolean;
  activeWorkoutDate: string | null;
  onResumeWorkout: () => void;
  onEditWorkout: (workout: TrackedWorkout) => void;
  /** Opens a logged workout's session card; without it, a day's workout opens the editor. */
  onOpenWorkout?: (workout: TrackedWorkout) => void;
  /** Starts a workout on the date, pre-filled from a planned split day when given one. */
  onStartWorkout: (workoutDate: string, start?: PlannedStart) => void;
  onReplaceActiveWorkout: (workoutDate: string, start?: PlannedStart) => void;
  onEditSplit?: () => void;
  /** The legend's switched-off types, when the screen also filters its own list by them. */
  hiddenCategories?: ReadonlySet<string>;
  onHiddenCategoriesChange?: (hidden: ReadonlySet<string>) => void;
}) {
  const [selectedDay, setSelectedDay] = useState<DashboardData['heatmap'][number] | null>(null);
  const [pendingWorkoutDate, setPendingWorkoutDate] = useState<string | null>(null);
  /** The missed day's plan to start once replacing the live workout is confirmed. */
  const [pendingStart, setPendingStart] = useState<PlannedStart | null>(null);
  const [plannedDate, setPlannedDate] = useState<string | null>(null);
  /** The workout `plannedDate` missed, when it is a past day. */
  const [missedDay, setMissedDay] = useState<MissedDay | null>(null);
  // Every type shows by default; tapping one in the legend greys it out in the calendar.
  const { types } = useWorkoutTypes();
  const [ownHiddenCategories, setOwnHiddenCategories] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const hiddenCategories = shownHiddenCategories ?? ownHiddenCategories;
  const today = localDate();
  // Six weeks ahead reaches the end of the current month, the newest one the calendar shows.
  const splitDays = useMemo(() => splitCalendarDays(split, today, 42), [split, today]);
  // The legend lists only the types logged or outlined by the split in the months on screen.
  const [visibleMonths, setVisibleMonths] = useState<readonly string[] | null>(null);
  const presentTypes = calendarLegendTypes(
    entriesInMonths(entries, visibleMonths),
    types,
    splitDays,
    visibleMonths,
  );
  // The live day takes the colour of the workout type being logged.
  const activeDraft = activeWorkoutDate ? readActiveWorkoutDraft() : null;
  const activeWorkoutColor = liveWorkoutColor(activeDraft, types, categoryColors);
  const toggleCategory = (category: string) => {
    const next = new Set(hiddenCategories);
    if (!next.delete(category)) next.add(category);
    if (onHiddenCategoriesChange) onHiddenCategoriesChange(next);
    else setOwnHiddenCategories(next);
  };

  // Today with a split, and every later day, show the plan and start it today; a past day
  // logs a session on that date, from its plan when the split's workout was missed.
  const openDay = (workoutDate: string, entry: DashboardData['heatmap'][number] | undefined) => {
    const target = calendarDayTarget(workoutDate, today, !!entry, !!split?.enabled);
    if (entry) setSelectedDay(entry);
    else if (target === 'planned') openPlan(workoutDate, null);
    else createOn(workoutDate);
  };
  const openPlan = (workoutDate: string, missed: MissedDay | null) => {
    setMissedDay(missed);
    setPlannedDate(workoutDate);
  };
  const createOn = (workoutDate: string, logged?: DashboardData['heatmap'][number]) => {
    const loggedTypeIds = logged ? calendarDayTypes(logged, types).map((type) => type.id) : [];
    const missed = missedDayOn(split, workoutDate, today, types, loggedTypeIds);
    if (missed) openPlan(workoutDate, missed);
    else askToCreate(workoutDate, null);
  };
  const askToCreate = (workoutDate: string, start: PlannedStart | null) => {
    setPendingStart(start);
    setPendingWorkoutDate(workoutDate);
  };

  return (
    <>
      {weekStartDay !== undefined ? (
        <WeekStrip
          entries={entries}
          categoryColors={categoryColors}
          weekStartDay={weekStartDay}
          activeWorkoutDate={activeWorkoutDate}
          activeWorkoutColor={activeWorkoutColor}
          selectedDate={selectedDay?.workout_date ?? pendingWorkoutDate ?? plannedDate}
          onActiveWorkoutClick={onResumeWorkout}
          onDayClick={openDay}
          splitDays={splitDays}
        />
      ) : (
        <>
          <WorkoutCalendar
            entries={entries}
            olderHistory={olderHistory}
            categoryColors={categoryColors}
            hiddenCategories={hiddenCategories}
            activeWorkoutDate={activeWorkoutDate}
            activeWorkoutColor={activeWorkoutColor}
            selectedDate={selectedDay?.workout_date ?? pendingWorkoutDate ?? plannedDate}
            onActiveWorkoutClick={onResumeWorkout}
            onDayClick={openDay}
            onVisibleMonthsChange={setVisibleMonths}
            splitDays={splitDays}
          />
          <WorkoutCalendarLegend
            presentTypes={presentTypes}
            hiddenCategories={hiddenCategories}
            categoryColors={categoryColors}
            onToggle={toggleCategory}
          />
        </>
      )}
      {selectedDay && (
        <CalendarDayDetail
          day={selectedDay}
          categoryColors={categoryColors}
          onClose={() => setSelectedDay(null)}
          onStartWorkout={(workoutDate) => {
            setSelectedDay(null);
            createOn(workoutDate, selectedDay);
          }}
          onEditWorkout={(workoutId) => {
            const workout = workouts.find((item) => item.id === workoutId);
            if (!workout) return;
            setSelectedDay(null);
            onEditWorkout(workout);
          }}
          onOpenWorkout={
            onOpenWorkout &&
            ((workoutId) => {
              const workout = workouts.find((item) => item.id === workoutId);
              if (!workout) return;
              setSelectedDay(null);
              onOpenWorkout(workout);
            })
          }
        />
      )}
      {plannedDate && (
        <PlannedDaySheet
          key={plannedDate}
          date={plannedDate}
          today={today}
          missed={missedDay}
          split={split}
          workouts={workouts}
          categoryColors={categoryColors}
          activeWorkout={activeWorkout}
          onClose={() => setPlannedDate(null)}
          onStart={(start) => {
            setPlannedDate(null);
            // A missed day is logged on its own date; anything else starts today.
            if (missedDay && activeWorkout) askToCreate(missedDay.date, start);
            else onStartWorkout(missedDay?.date ?? today, start ?? undefined);
          }}
          onResume={() => {
            setPlannedDate(null);
            onResumeWorkout();
          }}
          onEditSplit={
            onEditSplit &&
            (() => {
              setPlannedDate(null);
              onEditSplit();
            })
          }
        />
      )}
      {pendingWorkoutDate && (
        <CalendarCreateWorkoutDialog
          workoutDate={pendingWorkoutDate}
          activeWorkout={activeWorkout}
          onCancel={() => setPendingWorkoutDate(null)}
          onConfirm={() => {
            const workoutDate = pendingWorkoutDate;
            setPendingWorkoutDate(null);
            const start = pendingStart ?? undefined;
            if (activeWorkout) onReplaceActiveWorkout(workoutDate, start);
            else onStartWorkout(workoutDate, start);
          }}
        />
      )}
    </>
  );
}
