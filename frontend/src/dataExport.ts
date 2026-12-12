import { dateRangeForDates, type DateRange, type TimeRange } from './dateRanges';
import { addDays } from './trainingSummary';

// The data export's choices and wording, shared by the web and the app.

export const EXPORT_CHOICES = {
  workouts: {
    label: 'Workout history',
    detail: 'Completed sets, exercise names, weights, reps, warmups and session names.',
  },
  bodyweight: {
    label: 'Bodyweight check-ins',
    detail: 'Date, weight, body-fat percentage and notes.',
  },
} as const;

export const EXPORT_EXCLUDED =
  'Photos, videos, supersets, goals, RPE and workout notes are excluded.';

/** An export's time frame: a day or a week as well as the charts' ranges. */
export type ExportTimeFrame = '1d' | '1w' | TimeRange;

/** The time frames, one tap each: `short` is shown, `label` is read aloud and used in sentences. */
export const EXPORT_TIME_FRAMES: ReadonlyArray<{
  value: ExportTimeFrame;
  label: string;
  short: string;
}> = [
  { value: '1d', label: '1 day', short: '1D' },
  { value: '1w', label: '1 week', short: '1W' },
  { value: '1m', label: '1 month', short: '1M' },
  { value: '3m', label: '3 months', short: '3M' },
  { value: '9m', label: '9 months', short: '9M' },
  { value: '1y', label: '1 year', short: '1Y' },
  { value: 'all', label: 'All time', short: 'All' },
];

/**
 * The dates a time frame exports, counting back from the latest selected entry: that entry's day,
 * the week ending on it, or the months before it. All time, or no entries, is unbounded.
 */
export function exportRange(dates: string[], frame: ExportTimeFrame): DateRange {
  if (frame !== '1d' && frame !== '1w') return dateRangeForDates(dates, frame);
  if (dates.length === 0) return {};
  const latest = dates.reduce((last, date) => (date > last ? date : last));
  return { start_date: frame === '1d' ? latest : addDays(latest, -6), end_date: latest };
}

/**
 * The dates an export's time frame counts back from. Only recent workouts are loaded, so the
 * latest workout logged is added from the history summary.
 */
export function exportWorkoutDates(
  workouts: Array<{ workout_date: string }>,
  lastWorkoutDate: string | null | undefined,
): string[] {
  return [
    ...workouts.map((workout) => workout.workout_date),
    ...(lastWorkoutDate ? [lastWorkoutDate] : []),
  ];
}

/** The time frame's dates, or what an all-time export holds. */
export function exportRangeLabel(range: DateRange, dates: string[]): string {
  if (range.start_date && range.start_date === range.end_date)
    return `${range.start_date} · the day of your latest selected entry`;
  if (range.start_date && range.end_date)
    return `${range.start_date} – ${range.end_date} · ends at your latest selected entry`;
  return dates.length ? 'All saved entries' : 'No saved entries — exports an empty CSV template';
}

/** Which files the export makes, given what is selected. `verb` is how the platform saves them. */
export function exportFilesNote(
  workouts: boolean,
  bodyweight: boolean,
  verb: 'Downloads' | 'Shares' = 'Downloads',
): string {
  if (workouts && bodyweight)
    return `${verb} two CSV files: workout history and bodyweight check-ins.`;
  if (bodyweight) return `${verb} one bodyweight CSV file.`;
  if (workouts) return `${verb} one workout CSV file.`;
  return 'Select at least one type of data.';
}

/** The exported files' names: the time frame's dates (one for a day), or today's for all time. */
export function exportFileNames(range: DateRange, today: string) {
  const suffix = !range.start_date
    ? today
    : range.start_date === range.end_date
      ? range.start_date
      : `${range.start_date}-to-${range.end_date}`;
  return { workouts: `relay-workouts-${suffix}.csv`, bodyweight: `body-weight-${suffix}.csv` };
}
