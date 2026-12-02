import type { WorkoutBorderImpact } from './types';

// Plain functions with no React or browser APIs: the web and the native app (mobile/) both word
// the delete warning here.

/**
 * The line a workout's delete confirmation shows when deleting it would take away borders the
 * account has (badges are never taken back), or null when it costs none.
 */
export function borderImpactWarning(
  impact: Pick<WorkoutBorderImpact, 'borders'> | null | undefined,
): string | null {
  const names = impact?.borders.map((border) => border.name) ?? [];
  if (!names.length) return null;
  if (names.length === 1) return `Deleting this workout removes your ${names[0]} border.`;
  return `Deleting this workout removes these borders: ${names.join(', ')}.`;
}
