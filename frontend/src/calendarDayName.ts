import { parseLocalDate } from './trainingSummary';
import type { HeatmapDay, WorkoutType } from './types';
import { calendarDayLabel } from './workoutSetCounts';

const spokenDateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

type CalendarDay = {
  date: string;
  today: string;
  /** Its workouts or plan are open. */
  selected?: boolean;
  /** A split preview's label for the day, the only thing such a calendar says about it. */
  preview?: string;
  entry?: HeatmapDay;
  /** The workout types trained, from `calendarDayLook`. */
  dayTypes?: ReadonlyArray<Pick<WorkoutType, 'name'>>;
  /** "Push planned" or "Push missed", from `calendarDayLook`. */
  scheduledNote?: string | null;
  inProgress?: boolean;
  /** Somebody else's calendar, whose days open only when there is a workout to see. */
  readOnly?: boolean;
};

/**
 * What a screen reader says for a calendar day. The date comes first, as that is what someone
 * moving over the days listens for, then what is on the day and what pressing it does:
 * "Monday, Dec 21, 2026: Push. View 1 workout".
 */
export function calendarDayName(day: CalendarDay): string {
  const date = [
    spokenDateFormat.format(parseLocalDate(day.date)),
    day.date === day.today && 'today',
    day.selected && 'selected',
  ];
  return `${date.filter(Boolean).join(', ')}: ${whatIsOn(day).filter(Boolean).join('. ')}`;
}

/** What was trained, is planned or was missed, and what pressing the day does, if anything. */
function whatIsOn({
  date,
  today,
  preview,
  entry,
  dayTypes = [],
  scheduledNote,
  inProgress,
  readOnly,
}: CalendarDay): Array<string | null | undefined> {
  if (preview !== undefined) return [preview];
  if (inProgress) return ['Workout in progress', 'Resume'];
  if (entry)
    return [dayTypes.map((type) => type.name).join(' + '), `View ${calendarDayLabel(entry)}`];
  if (readOnly) return [scheduledNote ?? 'No workouts'];
  return [scheduledNote, scheduledNote || date > today ? 'View plan' : 'Create workout'];
}
