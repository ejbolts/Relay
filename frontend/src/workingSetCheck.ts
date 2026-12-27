import { setKindOf, setKindUpdate, type SetKindFields } from './setFieldValues';
import type { ExerciseKind } from './types';
import { formatWeight, type WeightUnit } from './weightUnits';

type CheckedSet = SetKindFields & { completed: boolean; weight_kg: number | null };

const isWarmup = (item: SetKindFields) => setKindOf(item) === 'warmup';

/** At least one set was logged and every logged set is a warm-up. */
export function loggedOnlyWarmups(sets: CheckedSet[]): boolean {
  const logged = sets.filter((item) => item.completed);
  return logged.length > 0 && logged.every(isWarmup);
}

/** Strength exercises whose logged sets are all warm-ups, named in a reminder before finishing. */
export function warmupOnlyMovements<
  T extends { exercise: { kind: ExerciseKind }; sets: CheckedSet[] },
>(movements: T[]): T[] {
  return movements.filter(
    (movement) => movement.exercise.kind !== 'cardio' && loggedOnlyWarmups(movement.sets),
  );
}

/**
 * That reminder's title. "No working sets" is only said of a workout that really has none. The
 * word joiner keeps "warm-ups" from breaking at its hyphen on a narrow phone.
 */
export function warmupReminderTitle(exercises: number, workingSets: number): string {
  if (!workingSets) return 'No working sets';
  return `Only warm-\u2060ups in ${exercises} ${exercises === 1 ? 'exercise' : 'exercises'}`;
}

/**
 * That reminder's "Finish as working sets": the logged warm-ups of those exercises as working sets.
 * Sets that aren't ticked, and every other exercise, stay as they are.
 */
export function countWarmupsAsWorking<
  T extends { exercise: { kind: ExerciseKind }; sets: CheckedSet[] },
>(movements: T[]): T[] {
  const warmupOnly = new Set(warmupOnlyMovements(movements));
  return movements.map((movement) =>
    warmupOnly.has(movement)
      ? {
          ...movement,
          sets: movement.sets.map((item) =>
            item.completed ? { ...item, ...setKindUpdate('normal') } : item,
          ),
        }
      : movement,
  );
}

/** The line for entered sets left unticked at Finish, or null when every one is ticked. */
export function untickedSetsNote(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? "1 set isn't ticked and won't count."
    : `${count} sets aren't ticked and won't count.`;
}

/** The line for them when a workout left running is saved, which ticks what was filled in. */
export const savedUntickedNote = (count: number) =>
  `Save also ticks ${count} ${count === 1 ? 'set' : 'sets'} you filled in.`;

/** A logged warm-up in that reminder: "60 kg × 10", "10 reps", "60 kg", or "Set 2". */
export function warmupSetLabel(
  item: { weight_kg: number | null; reps: number | null },
  unit: WeightUnit,
  position: number,
): string {
  const weight = item.weight_kg !== null ? formatWeight(item.weight_kg, unit) : null;
  if (weight && item.reps !== null) return `${weight} × ${item.reps}`;
  if (item.reps !== null) return `${item.reps} reps`;
  return weight ?? `Set ${position}`;
}
