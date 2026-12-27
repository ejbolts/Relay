import { TIME_RANGE_OPTIONS, type TimeRange } from './dateRanges';
import {
  isNormalised,
  machineFactor,
  machinesWithSessions,
  progressViewPoints,
  runningBestIds,
  type MachineView,
  type ProgressViewPoint,
} from './machineWeights';
import { lowerIsBetter, personalBestProgressPoint } from './progressChart';
import { blockOn, recordsForBlock } from './trainingBlocks';
import { isCountedRecord } from './trainingSummary';
import type {
  ExerciseProgress,
  MachineWeight,
  PersonalRecord,
  ProgressPoint,
  TrainingBlock,
  WeightMapping,
} from './types';

/**
 * The exercise chart's scope tabs: the training block, then the time ranges. Choosing the block
 * scopes progress to it and shows the whole block; choosing a time range shows that much of the
 * whole history.
 */
export type ProgressScope = 'block' | TimeRange;

/**
 * The block the Block tab scopes to: the one already in scope, else the one running today.
 * Null when neither exists, and the tab is left out.
 */
export function progressScopeBlock(
  block: TrainingBlock | null,
  blocks: TrainingBlock[],
  today: string,
): TrainingBlock | null {
  return block ?? blockOn(blocks, today);
}

/** The scope tabs to offer, Block first when there is a block to scope to. */
export function progressScopes(scopeBlock: TrainingBlock | null): ProgressScope[] {
  return [
    ...(scopeBlock ? (['block'] as const) : []),
    ...TIME_RANGE_OPTIONS.map((option) => option.value),
  ];
}

/** The selected tab: the block while progress is scoped to one, else the chosen time range. */
export function activeProgressScope(block: TrainingBlock | null, range: TimeRange): ProgressScope {
  return block ? 'block' : range;
}

/** The range the chart shows: a block's progress is shown whole. */
export function progressChartRange(block: TrainingBlock | null, range: TimeRange): TimeRange {
  return block ? 'all' : range;
}

/**
 * Each session's best bodyweight ratio in the reference machine's weights, for the normalised
 * "All machines" view. Ratios scale with weight, so each machine's best is multiplied by its
 * conversion, as the view does for weights.
 */
export function withNormalisedRelativeStrength<T extends ProgressPoint>(
  points: T[],
  progress: ExerciseProgress,
  mapping: WeightMapping | null,
): T[] {
  const best = new Map<string, { ratio: number; bodyweight: number | null }>();
  for (const point of progress.machine_points ?? []) {
    if (point.relative_strength == null) continue;
    const ratio = point.relative_strength * machineFactor(mapping, point.machine_photo_id);
    const known = best.get(point.workout_id);
    if (!known || ratio > known.ratio) {
      best.set(point.workout_id, { ratio, bodyweight: point.bodyweight_kg ?? null });
    }
  }
  if (!best.size) return points;
  return points.map((point) => {
    const normalised = best.get(point.workout_id);
    return normalised
      ? {
          ...point,
          relative_strength: Math.round(normalised.ratio * 10_000) / 10_000,
          bodyweight_kg: normalised.bodyweight ?? point.bodyweight_kg,
        }
      : point;
  });
}

/**
 * An exercise's progress as its screen shows it, for every machine together or one machine:
 * the sessions, personal bests and record markers. "All machines" is in the reference machine's
 * weights while normalising is on, marked "≈". A machine without sessions here falls back to
 * all machines. `recordWorkoutIds` are the workouts with a counted record for the exercise,
 * marked in the default view; other views mark each new heaviest set instead.
 */
export function exerciseProgressView(
  progress: ExerciseProgress | null,
  mapping: WeightMapping | null,
  machine: MachineView,
  recordWorkoutIds: ReadonlySet<string>,
) {
  const machineOptions: MachineWeight[] = progress ? machinesWithSessions(progress, mapping) : [];
  const view: MachineView = machineOptions.some((item) => item.id === machine) ? machine : 'all';
  const normalised = isNormalised(mapping, view);
  const referenceMachine = normalised
    ? mapping?.machines.find((item) => item.id === mapping.reference_machine_id)
    : undefined;
  // On a lift that logs help, the least help is the best set.
  const leastHelp = progress !== null && lowerIsBetter(progress.exercise, 'best_weight_kg');
  const points: ProgressViewPoint[] = progress
    ? progressViewPoints(progress, mapping, view, leastHelp)
    : [];
  const defaultView = view === 'all' && !normalised;
  const best = (metric: 'best_weight_kg' | 'estimated_1rm' | 'volume_kg') =>
    personalBestProgressPoint(
      points,
      metric,
      leastHelp && metric === 'best_weight_kg',
    ) as ProgressViewPoint | null;
  const bestEstimate = best('estimated_1rm');
  const relativePoints =
    progress && normalised ? withNormalisedRelativeStrength(points, progress, mapping) : points;
  return {
    machineOptions,
    view,
    normalised,
    referenceMachine,
    points,
    defaultView,
    /** Put before converted weights. */
    approx: normalised ? '≈ ' : '',
    leastHelp,
    heaviest: best('best_weight_kg'),
    bestEstimate,
    bestVolume: best('volume_kg'),
    bestEstimatedOneRepMax: defaultView
      ? (progress?.personal_best_estimated_1rm ?? 0)
      : (bestEstimate?.estimated_1rm ?? 0),
    relativeBest: relativePoints.reduce<ProgressViewPoint | null>(
      (top, point) =>
        (point.relative_strength ?? 0) > (top?.relative_strength ?? 0) ? point : top,
      null,
    ),
    recordIds: defaultView ? recordWorkoutIds : runningBestIds(points, leastHelp),
  };
}

/** The workouts with a counted record for an exercise, in the chosen training block if any. */
export function exerciseRecordWorkoutIds(
  records: PersonalRecord[],
  block: TrainingBlock | null,
  exerciseId: string,
): Set<string> {
  return new Set(
    recordsForBlock(records, block)
      .filter((record) => record.exercise_id === exerciseId && isCountedRecord(record))
      .map((record) => record.workout_id),
  );
}
