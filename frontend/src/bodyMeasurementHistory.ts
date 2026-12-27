import type { BodyTrendStatistic } from './bodyTrend';
import type { Sex } from './types';
import { formatWeight, formatWeightNumber, weightFromKg, type WeightUnit } from './weightUnits';

export type BodyHistoryPeriod = 'week' | 'month';

export interface BodyHistoryMeasurement {
  measurement_date: string;
  weight_kg: number;
  body_fat_pct: number | null;
}

export interface BodyHistorySummary {
  start_date: string;
  end_date: string;
  weight_kg: number;
  body_fat_pct: number | null;
  count: number;
}

export interface BodyHistoryGoal {
  start_date: string;
  start_weight_kg: number;
  target_weight_kg: number;
  maintenance_min_kg?: number | null;
  maintenance_max_kg?: number | null;
  created_at?: string;
}

/** Maintain goals use a band or a legacy exact weight. */
export type BodyGoalKind = 'loss' | 'gain' | 'maintain';

export interface BodyHistoryWeightChange {
  direction: 'up' | 'down';
  /** The compared weights in kg, so the amount can be shown in the row's own units and rounding. */
  current_kg: number;
  previous_kg: number;
  status: 'favorable' | 'unfavorable' | 'neutral';
  /** The goal in force on the newer row's date, if any. */
  goalDirection: BodyGoalKind | null;
}

function weightDirection(current: number, previous: number): 'up' | 'down' | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  // Aggregates can differ by floating-point noise even when their weights are equal.
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(current), Math.abs(previous)) * 8;
  if (Math.abs(current - previous) <= tolerance) return null;
  return current > previous ? 'up' : 'down';
}

export function bodyGoalKind(
  goal: Pick<
    BodyHistoryGoal,
    'start_weight_kg' | 'target_weight_kg' | 'maintenance_min_kg' | 'maintenance_max_kg'
  >,
): BodyGoalKind {
  if (maintenanceRange(goal)) return 'maintain';
  const direction = weightDirection(goal.target_weight_kg, goal.start_weight_kg);
  return direction === 'down' ? 'loss' : direction === 'up' ? 'gain' : 'maintain';
}

/**
 * Whether a loss or gain goal has been met at `weightKg`. That is the moment a maintenance
 * range becomes the next step, and the one trigger both Body and Home use for its tip.
 */
export function weightGoalReached(
  goal:
    | Pick<
        BodyHistoryGoal,
        'start_weight_kg' | 'target_weight_kg' | 'maintenance_min_kg' | 'maintenance_max_kg'
      >
    | null
    | undefined,
  weightKg: number | null | undefined,
): boolean {
  if (!goal || weightKg == null) return false;
  const kind = bodyGoalKind(goal);
  return (
    (kind === 'loss' && weightKg <= goal.target_weight_kg) ||
    (kind === 'gain' && weightKg >= goal.target_weight_kg)
  );
}

export function maintenanceRange(goal: {
  maintenance_min_kg?: number | null;
  maintenance_max_kg?: number | null;
}): [number, number] | null {
  const low = goal.maintenance_min_kg;
  const high = goal.maintenance_max_kg;
  return low != null &&
    high != null &&
    Number.isFinite(low) &&
    Number.isFinite(high) &&
    low > 0 &&
    low < high &&
    high <= 500
    ? [low, high]
    : null;
}

/** Whether any goal, past or present, has used a maintenance range. */
export function usedMaintenanceRange(
  goals: { maintenance_min_kg?: number | null; maintenance_max_kg?: number | null }[],
): boolean {
  return goals.some((goal) => maintenanceRange(goal) !== null);
}

export function bodyGoalTarget(goal: BodyHistoryGoal, unit: WeightUnit, decimals = 2): string {
  const range = maintenanceRange(goal);
  return range
    ? `${formatWeightNumber(range[0], unit)}–${formatWeight(range[1], unit)}`
    : formatWeight(goal.target_weight_kg, unit, decimals);
}

export function maintenanceStatus(goal: BodyHistoryGoal, weight: number): string {
  const range = maintenanceRange(goal);
  if (!range) return '';
  return weight < range[0] ? 'Below range' : weight > range[1] ? 'Above range' : 'In range';
}

/** The goal set most recently on or before a date; it stays in force until another replaces it. */
export function bodyGoalOn<G extends BodyHistoryGoal>(goals: G[], date: string): G | null {
  let current: G | null = null;
  for (const goal of goals) {
    if (goal.start_date > date) continue;
    if (
      !current ||
      goal.start_date > current.start_date ||
      (goal.start_date === current.start_date &&
        (goal.created_at ?? '') > (current.created_at ?? ''))
    ) {
      current = goal;
    }
  }
  return current;
}

/**
 * The lowest weight a loss is praised at, by a colour or in words. Relay knows no heights, so these
 * are where a healthy weight ends (a BMI of 18.5) for a man of 1.80 m and a woman of 1.64 m.
 * Without a set sex the higher one counts: saying nothing is the safer mistake.
 */
const LOWEST_PRAISED_KG: Record<Sex, number> = { male: 60, female: 50 };

/** Whether a weight is too low to praise a loss that ends there, whatever the goal. */
function tooLightToPraise(weightKg: number, sex: Sex | null | undefined): boolean {
  return weightKg < LOWEST_PRAISED_KG[sex ?? 'male'];
}

/** A check-in as the rules read it: its day and its weight. */
export interface WeighIn {
  measurement_date: string;
  weight_kg: number;
}

/** Days since 1970 of a calendar date such as "2026-12-24". */
const dayNumber = (date: string) => Date.parse(date) / 864e5;
/** Further below its target than this, a weight is no longer about the goal. */
const FAR_PAST_RATIO = 0.03;
/**
 * The fastest loss that is praised: 1% a week, about where advice on losing weight safely ends, on
 * top of what water moves within days. Losing 2% a week goes unpraised from the third week on.
 */
const WATER_RATIO = 0.025;
const PRAISED_LOSS_PER_WEEK = 0.01;

/**
 * Whether a loss may be praised, in words or by a colour: not when the weight is a low one
 * (whatever the target), when it is far past the target, or when it was lost fast. A maintenance
 * range ends where it ends: `changeAgainstGoal` never calls a loss that falls below it good.
 */
export function safeLoss(
  goal: BodyHistoryGoal,
  weighIn: WeighIn,
  history: readonly WeighIn[],
  sex: Sex | null | undefined,
): boolean {
  const { measurement_date: day, weight_kg: kg } = weighIn;
  if (tooLightToPraise(kg, sex)) return false;
  const lowest = goal.target_weight_kg * (1 - FAR_PAST_RATIO);
  if (bodyGoalKind(goal) !== 'maintain' && kg < lowest) return false;
  const today = dayNumber(day);
  const slowSince = (date: string, weightKg: number) => {
    const lost = 1 - kg / weightKg;
    return lost <= WATER_RATIO + PRAISED_LOSS_PER_WEEK * ((today - dayNumber(date)) / 7);
  };
  // Most check-ins weigh too little to matter, so their dates are not read: a long history has
  // every row checked against all the rows before it.
  const heavy = kg / (1 - WATER_RATIO);
  return (
    slowSince(goal.start_date, goal.start_weight_kg) &&
    history.every(
      (item) =>
        item.weight_kg <= heavy ||
        item.measurement_date >= day ||
        slowSince(item.measurement_date, item.weight_kg),
    )
  );
}

/**
 * How a change of weight sits with the goal: the one rule behind every green weight change, in
 * Body's history, on Home and in the weekly review. Losing or gaining more after a loss or gain
 * goal has been reached is neither for nor against it, nor is a loss that is not a safe one.
 * `history` is what a fast loss is measured against; only check-ins before this one count.
 */
function changeStatus(
  goal: BodyHistoryGoal | null,
  current: WeighIn,
  previousKg: number,
  history: readonly WeighIn[],
  sex: Sex | null | undefined,
): BodyHistoryWeightChange['status'] {
  const status = changeAgainstGoal(goal, current.weight_kg, previousKg);
  if (!goal || status !== 'favorable' || current.weight_kg > previousKg) return status;
  return safeLoss(goal, current, history, sex) ? status : 'neutral';
}

function changeAgainstGoal(
  goal: BodyHistoryGoal | null,
  current: number,
  previous: number,
): BodyHistoryWeightChange['status'] {
  const direction = weightDirection(current, previous);
  if (!goal || !direction) return 'neutral';
  const kind = bodyGoalKind(goal);
  if (kind !== 'maintain') {
    if (weightGoalReached(goal, previous) && weightGoalReached(goal, current)) return 'neutral';
    return direction === (kind === 'loss' ? 'down' : 'up') ? 'favorable' : 'unfavorable';
  }
  const [low, high] = maintenanceRange(goal) ?? [goal.target_weight_kg, goal.target_weight_kg];
  const distanceFromGoal = (weight: number) => Math.max(low - weight, 0, weight - high);
  const distance = weightDirection(distanceFromGoal(current), distanceFromGoal(previous));
  // Falling out on the other side of the range is not a way back into it, however near it ends.
  const crossed = (previous > high && current < low) || (previous < low && current > high);
  if (distance === 'down') return crossed ? 'neutral' : 'favorable';
  return distance === 'up' ? 'unfavorable' : 'neutral';
}

/** Whether a change of weight went towards the goal, by the rule above. */
export function movedTowardsGoal(
  goal: BodyHistoryGoal | null,
  previousKg: number,
  current: WeighIn,
  history: readonly WeighIn[],
  sex: Sex | null | undefined,
): boolean {
  return changeStatus(goal, current, previousKg, history, sex) === 'favorable';
}

/**
 * Compare newest-first history before pagination, using stored kg rather than display units.
 * Each change is judged against the goal in force on the newer row's date, and `goal_change`
 * marks the oldest row under a goal that differs from the row below it.
 */
export function bodyHistoryWithWeightChanges<
  T extends { weight_kg: number },
  G extends BodyHistoryGoal,
>(
  history: T[],
  goals: G[],
  dateOf: (entry: T) => string,
  sex?: Sex | null,
): (T & { weight_change: BodyHistoryWeightChange | null; goal_change: G | null })[] {
  const entryGoals = history.map((entry) => bodyGoalOn(goals, dateOf(entry)));
  const weighIns = history.map((entry) => ({
    measurement_date: dateOf(entry),
    weight_kg: entry.weight_kg,
  }));
  return history.map((entry, index) => {
    const previous = history[index + 1];
    const goal = entryGoals[index];
    const direction = previous ? weightDirection(entry.weight_kg, previous.weight_kg) : null;
    return {
      ...entry,
      weight_change: direction
        ? {
            direction,
            current_kg: entry.weight_kg,
            previous_kg: previous.weight_kg,
            status: changeStatus(goal, weighIns[index], previous.weight_kg, weighIns, sex),
            goalDirection: goal ? bodyGoalKind(goal) : null,
          }
        : null,
      goal_change: previous && goal && goal !== entryGoals[index + 1] ? goal : null,
    };
  });
}

/**
 * The gain or loss between the two rows as they are displayed, so it always matches the
 * difference a reader would work out from the rounded weights.
 */
export function weightChangeAmount(
  change: BodyHistoryWeightChange,
  unit: WeightUnit,
  decimals: number,
  /** Keep trailing zeros, as rows showing a fixed number of decimals do. */
  fixed = false,
): string {
  const shown = (kg: number) => Number(weightFromKg(kg, unit).toFixed(decimals));
  const amount = Math.abs(
    Number((shown(change.current_kg) - shown(change.previous_kg)).toFixed(decimals)),
  );
  if (amount === 0) return `<${(10 ** -decimals).toFixed(decimals)}`;
  return amount.toLocaleString('en-GB', {
    minimumFractionDigits: fixed ? decimals : 0,
    maximumFractionDigits: decimals,
  });
}

function statistic(values: number[], selected: BodyTrendStatistic): number | null {
  if (values.length === 0) return null;
  if (selected === 'average') {
    return values.reduce((total, value) => total + value, 0) / values.length;
  }
  const sorted = values.slice().sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  const daysSinceMonday = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - daysSinceMonday);
  return day.toISOString().slice(0, 10);
}

export function summarizeBodyHistory(
  measurements: BodyHistoryMeasurement[],
  period: BodyHistoryPeriod,
  selected: BodyTrendStatistic,
): BodyHistorySummary[] {
  const groups = new Map<string, BodyHistoryMeasurement[]>();
  for (const measurement of measurements) {
    const key =
      period === 'week'
        ? weekStart(measurement.measurement_date)
        : `${measurement.measurement_date.slice(0, 7)}-01`;
    groups.set(key, [...(groups.get(key) ?? []), measurement]);
  }

  return [...groups.entries()]
    .sort(([first], [second]) => second.localeCompare(first))
    .map(([start_date, entries]) => {
      const end = new Date(`${start_date}T00:00:00Z`);
      if (period === 'week') end.setUTCDate(end.getUTCDate() + 6);
      else end.setUTCMonth(end.getUTCMonth() + 1, 0);
      return {
        start_date,
        end_date: end.toISOString().slice(0, 10),
        weight_kg: statistic(
          entries.map((entry) => entry.weight_kg),
          selected,
        )!,
        body_fat_pct: statistic(
          entries.flatMap((entry) => (entry.body_fat_pct === null ? [] : [entry.body_fat_pct])),
          selected,
        ),
        count: entries.length,
      };
    });
}

/** "Lose to 82 kg", "Gain to 85 kg" or "Maintain 84 kg". */
export function bodyGoalName(goal: BodyHistoryGoal, unit: WeightUnit): string {
  const kind = bodyGoalKind(goal);
  const target = bodyGoalTarget(goal, unit, 1);
  return kind === 'maintain'
    ? `Maintain ${target}`
    : `${kind === 'loss' ? 'Lose' : 'Gain'} to ${target}`;
}

/** Named only for a change towards the goal: the others get their number, without a judgement. */
function goalComparison(change: BodyHistoryWeightChange): string {
  if (!change.goalDirection || change.status !== 'favorable') return '';
  return change.goalDirection === 'maintain'
    ? '; closer to maintenance weight'
    : `; in line with weight-${change.goalDirection} goal`;
}

/** What a history row's change arrow says, such as "Weight decreased by 0.4 kg since …". */
export function weightChangeLabel(
  change: BodyHistoryWeightChange,
  amount: string,
  unit: WeightUnit,
  comparison: string,
): string {
  return `Weight ${change.direction === 'up' ? 'increased' : 'decreased'} by ${amount} ${unit} since ${comparison}${goalComparison(change)}`;
}

/** When a goal in body history started: "3 Nov", with the year when it isn't this year's. */
export function goalStartLabel(startDate: string, now = new Date()): string {
  const start = new Date(`${startDate}T12:00:00`);
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    ...(start.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  }).format(start);
}
