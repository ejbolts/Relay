import type { WorkoutBorderImpact } from './types';

// Plain functions with no React or browser APIs: the web and the native app (mobile/) both word
// the delete warning here.

/** A border deleting a workout would take away. */
export type LostBorder = WorkoutBorderImpact['borders'][number];
/** A badge deleting a workout would take away. */
export type LostBadge = NonNullable<WorkoutBorderImpact['badges']>[number];

/** What deleting a workout would take away, each in the order the app lists them. */
export interface WorkoutLoss {
  borders: LostBorder[];
  badges: LostBadge[];
}

type Impact = Partial<Pick<WorkoutBorderImpact, 'borders' | 'badges'>> | null | undefined;

/** The borders deleting a workout would take away, in the order the app lists them. */
export function lostBorders(impact: Impact): LostBorder[] {
  return impact?.borders ?? [];
}

/** The borders and badges deleting a workout would take away; an older server sends no badges. */
export function workoutLoss(impact: Impact): WorkoutLoss {
  return { borders: lostBorders(impact), badges: impact?.badges ?? [] };
}

/** Whether a delete would cost anything at all. */
export function hasLoss(loss: Impact): boolean {
  return Boolean(loss?.borders?.length || loss?.badges?.length);
}

const counted = (count: number, thing: string) => `${count} ${thing}${count === 1 ? '' : 's'}`;

/**
 * The one line a workout's delete confirmation shows above the borders and badges it would take
 * away, or null when it costs none. They are shown by name, so the line only counts them.
 */
export function borderImpactWarning(impact: Impact): string | null {
  const borders = impact?.borders?.length ?? 0;
  const badges = impact?.badges?.length ?? 0;
  if (borders && badges) {
    return `You'll lose ${counted(borders, 'border')} and ${counted(badges, 'badge')}.`;
  }
  const [count, thing] = borders ? [borders, 'border'] : [badges, 'badge'];
  if (!count) return null;
  return count === 1 ? `You'll lose this ${thing}.` : `You'll lose these ${count} ${thing}s.`;
}
