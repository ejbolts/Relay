import type { WorkoutSetInput } from './types';
import type { SuggestedValues } from './workoutSets';

export interface SetEntryWarning {
  title: string;
  message: string;
  highReps: boolean;
}

export interface SetEntryValues {
  reps: number | null;
  weightKg: number | null;
  referenceWeightKg: number | null;
  originalReps?: number | null;
  skipHighRepWarning?: boolean;
  /** The most reps the lifter usually does of this exercise (`usualExerciseReps`), when known. */
  usualReps?: number | null;
}

/** More reps than this in a set are asked about, unless they are usual for the exercise. */
const HIGH_REPS = 20;
/** How far above the usual reps a set may go before it looks like a typing slip. */
const UNUSUAL_REPS_FACTOR = 1.5;
/** Enough sessions to know both days of a heavy and a light one, or a rotation of three. */
const USUAL_REPS_SESSIONS = 3;

/**
 * The most reps logged in one set of an exercise, in this workout or its last few sessions
 * (newest first). Null when none are known.
 */
export function usualExerciseReps(
  sets: Array<{ completed: boolean; reps: number | null }>,
  sessions: Array<{ sets: Array<{ completed: boolean; reps: number | null }> }>,
): number | null {
  const reps = [sets, ...sessions.slice(0, USUAL_REPS_SESSIONS).map((session) => session.sets)]
    .flat()
    .flatMap((item) => (item.completed && item.reps !== null ? [item.reps] : []));
  return reps.length ? Math.max(...reps) : null;
}

export function isUnusuallyHighWeight(
  weightKg: number | null,
  referenceWeightKg: number | null,
): boolean {
  if (weightKg === null || weightKg <= 0) return false;
  if (referenceWeightKg === null || referenceWeightKg <= 0) return weightKg >= 300;
  if (weightKg <= referenceWeightKg) return false;

  const increase = weightKg - referenceWeightKg;
  return increase >= 100 || (increase >= 20 && weightKg >= referenceWeightKg * 2);
}

/** What a set is compared by: its weight and kind, and what Relay suggested for it. */
type ComparedSet = Pick<WorkoutSetInput, 'weight_kg' | 'set_type' | 'warmup'> & {
  /** Still the values Relay filled in. */
  fromPrevious?: boolean;
  suggested?: SuggestedValues;
};

/**
 * The weight a set is compared with before it is ticked: the nearest set of the same kind, those
 * before it first, or else of any kind. Relay's own suggestion for the set counts where it is
 * heavier: 60 kg planned before a back-off set of 25 kg is no slip, but 600 kg typed there is.
 */
export function referenceSetWeight(sets: readonly ComparedSet[], index: number): number | null {
  const item = sets[index];
  const others = [...sets.slice(0, index).reverse(), ...sets.slice(index + 1)].filter(
    (other) => other.weight_kg !== null,
  );
  const alike = others.find(
    (other) => other.set_type === item.set_type && other.warmup === item.warmup,
  );
  const nearest = (alike ?? others[0])?.weight_kg ?? null;
  const suggested = (item.fromPrevious ? item.weight_kg : item.suggested?.weight_kg) ?? null;
  return suggested !== null && suggested > (nearest ?? 0) ? suggested : nearest;
}

export function unusualSetEntryWarning(
  {
    reps,
    weightKg,
    referenceWeightKg,
    originalReps,
    skipHighRepWarning,
    usualReps = null,
  }: SetEntryValues,
  weightUnit: WeightUnit = 'kg',
): SetEntryWarning | null {
  const highReps =
    !skipHighRepWarning &&
    reps !== null &&
    reps > HIGH_REPS &&
    reps > (usualReps ?? 0) * UNUSUAL_REPS_FACTOR &&
    (originalReps === undefined || reps !== originalReps);
  const highWeight = isUnusuallyHighWeight(weightKg, referenceWeightKg);

  if (highReps && highWeight) {
    return {
      title: 'Add high rep and weight set?',
      highReps: true,
      message: `You entered ${reps} reps at ${formatWeight(weightKg!, weightUnit)}. Confirm that both values are intended.`,
    };
  }
  if (highReps) {
    return {
      title: 'Add high rep set?',
      highReps: true,
      message: `You entered ${reps} reps. Confirm that this high-rep set is intended.`,
    };
  }
  if (highWeight) {
    return {
      title: `Is ${formatWeight(weightKg!, weightUnit)} intended?`,
      highReps: false,
      message:
        referenceWeightKg !== null && referenceWeightKg > 0
          ? `This is unusually high compared with the reference set at ${formatWeight(referenceWeightKg, weightUnit)}.`
          : 'This is an unusually high weight with no nearby reference set.',
    };
  }
  return null;
}
import { formatWeight, type WeightUnit } from './weightUnits';
