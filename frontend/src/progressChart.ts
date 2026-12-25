import { dateRangeForDates, type TimeRange } from './dateRanges';
import { loadKind } from './relativeStrength';
import type { Exercise, ProgressPoint } from './types';

export type ProgressMetric = 'estimated_1rm' | 'best_weight_kg' | 'volume_kg';

/** The exercise progress metrics, with their tab label and the series they chart. */
export const PROGRESS_METRICS: Array<{ value: ProgressMetric; label: string; series: string }> = [
  { value: 'estimated_1rm', label: 'Est. 1RM', series: 'Est. 1RM' },
  { value: 'best_weight_kg', label: 'Top set', series: 'Top weight' },
  { value: 'volume_kg', label: 'Volume', series: 'Session volume' },
];

/** Whether a smaller value is the better one: the weight on a lift that logs help. */
export function lowerIsBetter(
  exercise: Pick<Exercise, 'name' | 'equipment'>,
  metric: ProgressMetric,
): boolean {
  return metric === 'best_weight_kg' && loadKind(exercise) === 'help';
}

export function personalBestProgressPoint(
  points: ProgressPoint[],
  metric: ProgressMetric,
  lowest = false,
): ProgressPoint | null {
  return points.reduce<ProgressPoint | null>((best, point) => {
    const value = point[metric];
    if (!Number.isFinite(value) || value <= 0) return best;
    if (!best || (lowest ? value < best[metric] : value > best[metric])) return point;
    if (value === best[metric] && point.workout_date > best.workout_date) return point;
    return best;
  }, null);
}

export function progressPointsForChart<T extends ProgressPoint>(
  points: T[],
  metric: ProgressMetric,
  range: TimeRange,
  /** Overrides the range's first date, e.g. while a pinch is zooming the chart. */
  startDate?: string,
): T[] {
  const ordered = points
    .filter((point) => Number.isFinite(point[metric]) && point[metric] > 0)
    .slice()
    // The server puts the sessions of one day in order (see workoutOrder.ts); this keeps it.
    .sort((first, second) => first.workout_date.localeCompare(second.workout_date));
  const cutoff =
    startDate ??
    dateRangeForDates(
      ordered.map((point) => point.workout_date),
      range,
    ).start_date;
  return cutoff ? ordered.filter((point) => point.workout_date >= cutoff) : ordered;
}
