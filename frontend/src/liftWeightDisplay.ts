import type { LiftBest } from './types';
import { formatWeight, type WeightUnit } from './weightUnits';

// How a lift's best weights read wherever members' lifts are compared: the Friends ranking and the
// head to head. Pure and package-free, so the native app shares it (see AGENTS.md "Web and mobile
// parity").

type Figures = Pick<LiftBest, 'weight_kg' | 'reps' | 'estimated_1rm' | 'normalised' | 'assisted'>;

/** Normalised machine weights are approximate, as they are on the progress screen. */
export function liftBestApprox(best: Pick<LiftBest, 'normalised'>): string {
  return best.normalised ? '≈ ' : '';
}

/** What members' bests are compared on, as a card's heading says it. */
export function liftMeasure(bests: readonly (Pick<LiftBest, 'assisted'> | null)[]): string {
  if (!bests.some((best) => best?.assisted)) return 'All-time est. 1RM';
  return bests.every((best) => !best || best.assisted) ? 'Least help' : 'All-time best';
}

/**
 * The figure a lift is compared on, in the user's unit and prefixed with ≈ when machine-normalised:
 * its estimated 1RM, or on an assisted lift the help ("20 kg help"), of which an estimate would say
 * nothing.
 */
export function formatLiftEstimate(
  best: Pick<LiftBest, 'weight_kg' | 'estimated_1rm' | 'normalised' | 'assisted'>,
  unit: WeightUnit,
): string {
  if (best.assisted)
    return best.weight_kg > 0
      ? `${liftBestApprox(best)}${formatWeight(best.weight_kg, unit)} help`
      : 'No help';
  return `${liftBestApprox(best)}${formatWeight(best.estimated_1rm, unit, 1)}`;
}

/**
 * A lift's best set ("100 kg × 5"), prefixed with ≈ when machine-normalised. On an assisted lift
 * only its reps, since the help stands beside it.
 */
export function formatLiftBestSet(
  best: Pick<LiftBest, 'weight_kg' | 'reps' | 'normalised' | 'assisted'>,
  unit: WeightUnit,
): string {
  if (best.assisted) return `${best.reps} ${best.reps === 1 ? 'rep' : 'reps'}`;
  return `${liftBestApprox(best)}${formatWeight(best.weight_kg, unit)} × ${best.reps}`;
}

/** A lift's best as a screen reader says it: its estimated 1RM, or "8 reps with 20 kg help". */
export function liftBestLabel(best: Figures, unit: WeightUnit): string {
  const figure = formatLiftEstimate(best, unit);
  if (!best.assisted) return figure;
  return `${formatLiftBestSet(best, unit)} with ${best.weight_kg > 0 ? figure : 'no help'}`;
}
