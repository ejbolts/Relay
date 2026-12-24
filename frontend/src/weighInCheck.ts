import {
  bodyGoalKind,
  bodyGoalTarget,
  goalStartLabel,
  weightGoalReached,
  type BodyHistoryGoal,
} from './bodyMeasurementHistory';
import { daysBetween } from './trainingSummary';
import type { Sex } from './types';
import {
  formatWeight,
  KG_TO_LB,
  weightDecimals,
  weightUnitName,
  type WeightUnit,
} from './weightUnits';

/** A check-in as both rules read it: its day and its weight. */
export interface WeighIn {
  measurement_date: string;
  weight_kg: number;
}

/** Food, water and clothes move a weight by less than this much within a day. */
const SAME_DAY_RATIO = 1.1;
/** Each week between two check-ins allows this much more, about the fastest lasting change. */
const RATIO_PER_WEEK = 0.015;
/** What even years apart don't explain; pounds typed as kilograms are 2.2 times as much. */
const WIDEST_RATIO = 1.8;
/** With nothing to compare with, only a weight outside these is asked about. Children fit too. */
const LIGHTEST_FIRST_KG = 15;
const HEAVIEST_FIRST_KG = 300;

function likelyFirst(kg: number): boolean {
  return kg >= LIGHTEST_FIRST_KG && kg <= HEAVIEST_FIRST_KG;
}

/** Whether one person can have had both weights, given the time between them. */
function likelyPair(first: WeighIn, second: WeighIn): boolean {
  const weeks = Math.abs(daysBetween(first.measurement_date, second.measurement_date)) / 7;
  const ratio =
    Math.max(first.weight_kg, second.weight_kg) / Math.min(first.weight_kg, second.weight_kg);
  return ratio <= Math.min(SAME_DAY_RATIO + RATIO_PER_WEEK * weeks, WIDEST_RATIO);
}

/**
 * Whether a check-in looks like a typing slip: a lost digit or point, swapped digits, or pounds
 * typed as kilograms. It is compared with the check-in nearest to its day, not with what people
 * weigh, so small and large bodies are treated alike. `comparedWith` is null for a first check-in,
 * which is only questioned when hardly anyone weighs that.
 */
export function unlikelyWeighIn(
  weighIn: WeighIn,
  history: readonly WeighIn[],
): { comparedWith: WeighIn | null } | null {
  // A date still being typed is for the save itself to refuse.
  if (!weighIn.measurement_date) return null;
  const sameDay = history.find((item) => item.measurement_date === weighIn.measurement_date);
  // The day's own number can settle the question but never raises it: a new one is a correction.
  if (sameDay && likelyPair(weighIn, sameDay)) return null;
  const distance = (item: WeighIn) =>
    Math.abs(daysBetween(item.measurement_date, weighIn.measurement_date));
  const [nearest, next] = history
    .filter((item) => item !== sameDay)
    .sort(
      (first, second) =>
        distance(first) - distance(second) ||
        first.measurement_date.localeCompare(second.measurement_date),
    );
  if (!nearest) return likelyFirst(weighIn.weight_kg) ? null : { comparedWith: null };
  if (likelyPair(weighIn, nearest)) return null;
  // The nearest check-in was the slip, and this one is back to the weight before it.
  if (next && likelyPair(weighIn, next) && !likelyPair(nearest, next)) return null;
  return { comparedWith: nearest };
}

/** Keeps a number with its unit, and a day with its month, when a line breaks. */
const unbroken = (text: string) => text.replaceAll(' ', '\u00a0');

export interface WeighInQuestion {
  title: string;
  message: string;
}

/** What to ask before saving a check-in that looks like a typing slip, or null to just save it. */
export function weighInQuestion(
  weighIn: WeighIn,
  history: readonly WeighIn[],
  unit: WeightUnit,
): WeighInQuestion | null {
  const unlikely = unlikelyWeighIn(weighIn, history);
  if (!unlikely) return null;
  const { comparedWith } = unlikely;
  const otherUnit: WeightUnit = unit === 'kg' ? 'lb' : 'kg';
  // The number as typed, had the scale shown the other unit.
  const converted = {
    ...weighIn,
    weight_kg: unit === 'kg' ? weighIn.weight_kg / KG_TO_LB : weighIn.weight_kg * KG_TO_LB,
  };
  const fitsOtherUnit = comparedWith
    ? likelyPair(converted, comparedWith)
    : likelyFirst(converted.weight_kg);
  return {
    // One line on every phone. With very large text it may break before the unit, to fit beside ×.
    title: `Is ${formatWeight(weighIn.weight_kg, unit)} right?`,
    message: [
      comparedWith
        ? `Your check-in on ${unbroken(goalStartLabel(comparedWith.measurement_date))} was ${unbroken(formatWeight(comparedWith.weight_kg, unit))}.`
        : `Your weights are in ${weightUnitName(unit)}.`,
      ...(fitsOtherUnit
        ? [
            `If you typed ${weightUnitName(otherUnit)}, that is ${unbroken(formatWeight(converted.weight_kg, unit, 1))}.`,
          ]
        : []),
    ].join(' '),
  };
}

/**
 * The lowest weight that is said out loud when a loss goal is reached. Relay knows no heights, so
 * these are where a healthy weight ends (a BMI of 18.5) for a man of 1.80 m and a woman of 1.64 m.
 * Without a set sex the higher one counts: saying nothing is the safer mistake.
 */
const LOWEST_SAID_KG: Record<Sex, number> = { male: 60, female: 50 };
/** Further below its target than this, a weight is no longer about the goal. */
const FAR_PAST_RATIO = 0.03;
/**
 * The fastest loss that is said out loud: 1% a week, about where advice on losing weight safely
 * ends, on top of what water moves within days. Losing 1.5% a week mostly stays unsaid, 2% always.
 */
const WATER_RATIO = 0.03;
const SAID_LOSS_PER_WEEK = 0.01;

/**
 * Whether a loss goal may be said to be reached at this weight: not when the weight itself, not
 * only the target, is a low one, when it is far past the target, or when it was lost fast.
 */
function safeLoss(
  goal: BodyHistoryGoal,
  weighIn: WeighIn,
  history: readonly WeighIn[],
  sex: Sex | null | undefined,
): boolean {
  const { measurement_date: day, weight_kg: kg } = weighIn;
  if (Math.min(kg, goal.target_weight_kg) < LOWEST_SAID_KG[sex ?? 'male']) return false;
  if (kg < goal.target_weight_kg * (1 - FAR_PAST_RATIO)) return false;
  const start = { measurement_date: goal.start_date, weight_kg: goal.start_weight_kg };
  const earlier = history.filter((item) => item.measurement_date < day);
  return [start, ...earlier].every((item) => {
    const weeks = daysBetween(item.measurement_date, day) / 7;
    return 1 - kg / item.weight_kg <= WATER_RATIO + SAID_LOSS_PER_WEEK * weeks;
  });
}

/**
 * Whether this check-in is the one that reaches the loss or gain goal: the newest check-in, and
 * the first since the goal began to get there. A maintenance range has no moment of arrival, so it
 * never counts; nor does a likely typing slip, or a loss that is not a safe one.
 */
export function weightGoalJustReached(
  goal: BodyHistoryGoal | null | undefined,
  weighIn: WeighIn,
  history: readonly WeighIn[],
  sex: Sex | null | undefined,
): boolean {
  if (!goal || !weightGoalReached(goal, weighIn.weight_kg)) return false;
  if (weighIn.measurement_date < goal.start_date) return false;
  if (bodyGoalKind(goal) === 'loss' && !safeLoss(goal, weighIn, history, sex)) return false;
  const alreadyThere = history.some(
    (item) =>
      item.measurement_date > weighIn.measurement_date ||
      (item.measurement_date >= goal.start_date && weightGoalReached(goal, item.weight_kg)),
  );
  return !alreadyThere && !unlikelyWeighIn(weighIn, history);
}

/** "Goal reached: 81.3 kg" for the check-in that reaches the active goal, otherwise null. */
export function goalReachedMessage(
  goals: readonly (BodyHistoryGoal & { active: boolean })[],
  weighIn: WeighIn,
  history: readonly WeighIn[],
  sex: Sex | null | undefined,
  unit: WeightUnit,
): string | null {
  const goal = goals.find((item) => item.active);
  return goal && weightGoalJustReached(goal, weighIn, history, sex)
    ? `Goal reached: ${unbroken(bodyGoalTarget(goal, unit, weightDecimals(unit)))}`
    : null;
}
