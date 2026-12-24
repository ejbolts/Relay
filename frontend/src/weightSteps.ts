import { nextWeightKg, USUAL_WEIGHT_STEP } from './repProgression';
import { weightDecimals, weightFromKg, weightInputValue, type WeightUnit } from './weightUnits';
import type { WorkoutDraftSet } from './workoutMovements';
import { restRowShown } from './workoutRestHistory';

// The "− 2.5" and "+ 2.5" buttons of an open set. Plain functions with no React or browser APIs,
// so the native app (mobile/) can use them too.

export interface WeightStep {
  /** The weight the button sets, or null when it can't step: no weight yet, or already at zero. */
  weightKg: number | null;
  /** How far it moves in the unit shown, which is less than the usual jump just above zero. */
  amount: number;
}

/**
 * One step up or down from a set's weight: the same jump the "try 82.5 kg" line suggests. Stepping
 * back to the weight the set was opened with gives exactly that weight, never a rounded copy.
 */
export function weightStep(
  weightKg: number | null,
  direction: 1 | -1,
  unit: WeightUnit,
  openedWithKg: number | null = null,
): WeightStep {
  if (weightKg === null || (direction < 0 && weightKg <= 0))
    return { weightKg: null, amount: USUAL_WEIGHT_STEP[unit] };
  const next = nextWeightKg(weightKg, unit, direction);
  const moved = Math.abs(weightFromKg(next, unit) - weightFromKg(weightKg, unit));
  return {
    weightKg:
      openedWithKg !== null && weightInputValue(next, unit) === weightInputValue(openedWithKg, unit)
        ? openedWithKg
        : next,
    amount: Number(moved.toFixed(weightDecimals(unit))),
  };
}

/** Where an open set offers its weight steps. */
export type WeightStepsPlace =
  /** In place of the rest menu, because the line below the set shows the same rest. */
  | 'instead-of-rest'
  /** On a line of their own, above the rest menu. */
  | 'own-line'
  /** Not at all: cardio, or a set that opened without a weight to step from. */
  | 'none';

/** Decided once, as a set opens, so that nothing swaps under a thumb while it stays open. */
export function weightStepsPlace(
  item: Pick<WorkoutDraftSet, 'weight_kg' | 'rest_seconds'>,
  cardio: boolean,
  showRestTimes: boolean,
): WeightStepsPlace {
  if (cardio || item.weight_kg === null) return 'none';
  return restRowShown(item, cardio, showRestTimes) ? 'instead-of-rest' : 'own-line';
}
