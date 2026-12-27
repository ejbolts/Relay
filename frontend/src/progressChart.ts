import { dateRangeForDates, type TimeRange } from './dateRanges';
import { countedWeight, loadKind } from './relativeStrength';
import { weeklyBestPoints } from './trainingSummary';
import type { Exercise, ProgressPoint } from './types';
import { formatWeight, type WeightUnit } from './weightUnits';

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

/**
 * Whether a session has a value to chart, or to be a best. A 0 is none, except on an assisted lift
 * whose best set needed no help. The server sends 0 for a weight left empty too, which says nothing:
 * only a session with a logged weight, on a day with a known bodyweight, has a ratio to the body.
 */
export function hasProgressValue(point: ProgressPoint, metric: ProgressMetric): boolean {
  const value = point[metric];
  if (!Number.isFinite(value) || value < 0) return false;
  if (value > 0) return true;
  return metric === 'best_weight_kg' && point.best_reps > 0 && point.relative_strength != null;
}

/**
 * Whether one session's value beats another's: the higher one. With `lowest`, on a lift that logs
 * help, less help wins and then more reps, the order friends are ranked in (`liftRank` in
 * liftComparisonDisplay.ts).
 */
export function beatsPoint(
  point: ProgressPoint,
  other: ProgressPoint,
  metric: ProgressMetric,
  lowest = false,
): boolean {
  if (!lowest) return point[metric] > other[metric];
  const help = countedWeight('help', point[metric]) ?? -Infinity;
  const otherHelp = countedWeight('help', other[metric]) ?? -Infinity;
  return help === otherHelp ? point.best_reps > other.best_reps : help > otherHelp;
}

export function personalBestProgressPoint(
  points: ProgressPoint[],
  metric: ProgressMetric,
  lowest = false,
): ProgressPoint | null {
  return points.reduce<ProgressPoint | null>((best, point) => {
    if (!hasProgressValue(point, metric)) return best;
    if (!best || beatsPoint(point, best, metric, lowest)) return point;
    // The latest of equal ones.
    if (!beatsPoint(best, point, metric, lowest) && point.workout_date > best.workout_date)
      return point;
    return best;
  }, null);
}

/** A best set as its tile says it: "20 kg × 8", or "No help × 5" on a lift that logs help. */
export function bestSetLabel(
  point: Pick<ProgressPoint, 'best_weight_kg' | 'best_reps'>,
  leastHelp: boolean,
  approx: string,
  unit: WeightUnit,
): string {
  const weight =
    leastHelp && !point.best_weight_kg
      ? 'No help'
      : `${approx}${formatWeight(point.best_weight_kg, unit)}`;
  return `${weight} × ${point.best_reps}`;
}

/** Each week's best session, by the same rule as the best of all of them. */
export const weeklyProgressPoints = <T extends ProgressPoint>(
  points: T[],
  metric: ProgressMetric,
  lowest: boolean,
) => weeklyBestPoints(points, (point, best) => beatsPoint(point, best, metric, lowest));

export function progressPointsForChart<T extends ProgressPoint>(
  points: T[],
  metric: ProgressMetric,
  range: TimeRange,
  /** Overrides the range's first date, e.g. while a pinch is zooming the chart. */
  startDate?: string,
): T[] {
  const ordered = points
    .filter((point) => hasProgressValue(point, metric))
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
