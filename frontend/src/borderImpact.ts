import type { WorkoutBorderImpact } from './types';

// Plain functions with no React or browser APIs: the web and the native app (mobile/) both word
// the delete warning here.

/** A border deleting a workout would take away (badges are never taken back). */
export type LostBorder = WorkoutBorderImpact['borders'][number];

/** The borders deleting a workout would take away, in the order the app lists them. */
export function lostBorders(
  impact: Pick<WorkoutBorderImpact, 'borders'> | null | undefined,
): LostBorder[] {
  return impact?.borders ?? [];
}

/**
 * The one line a workout's delete confirmation shows above the borders it would take away, or
 * null when it costs none. The borders themselves are shown by name, so the line only counts them.
 */
export function borderImpactWarning(
  impact: Pick<WorkoutBorderImpact, 'borders'> | null | undefined,
): string | null {
  const count = lostBorders(impact).length;
  if (!count) return null;
  return count === 1 ? "You'll lose this border." : `You'll lose these ${count} borders.`;
}
