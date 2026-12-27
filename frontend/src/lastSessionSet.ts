import { progressionWeightKg, type ProgressionTarget } from './repProgression';
import { setKindOf } from './setFieldValues';
import type { WorkoutSetInput } from './types';
import { sameWeightKg } from './weightUnits';

type KindFields = Pick<WorkoutSetInput, 'set_type' | 'warmup' | 'failed'>;

/** Warm-ups, drop sets and working sets (including attempted ones) each line up separately. */
function kindGroup(item: KindFields): string {
  const kind = setKindOf(item);
  return kind === 'failure' ? 'normal' : kind;
}

/**
 * The set from the exercise's last session that a row of today's workout stands for: the same
 * kind of set in the same position among them, such as the second working set.
 */
export function matchingLastSessionSet<T extends KindFields>(
  rows: readonly KindFields[],
  rowIndex: number,
  lastSession: readonly T[],
): T | undefined {
  const row = rows[rowIndex];
  if (!row) return undefined;
  const group = kindGroup(row);
  const position = rows.slice(0, rowIndex).filter((item) => kindGroup(item) === group).length;
  return lastSession.filter((item) => kindGroup(item) === group)[position];
}

/** As `matchingLastSessionSet`, with rows beyond last time's count taking its last of that kind. */
function lastSessionSetFor<T extends KindFields>(
  rows: readonly KindFields[],
  rowIndex: number,
  lastSession: readonly T[],
): T | undefined {
  return (
    matchingLastSessionSet(rows, rowIndex, lastSession) ??
    lastSession.filter((item) => kindGroup(item) === kindGroup(rows[rowIndex])).at(-1)
  );
}

/**
 * Planned rows with a rep range's target weight in the working and drop rows the plan left without
 * one. A row whose set last time was lighter than that day's heaviest keeps that set's own weight
 * and reps instead: a back-off set, a drop set or a set on the way up to the top one.
 */
export function withTargetWeight<
  T extends KindFields & Pick<WorkoutSetInput, 'weight_kg' | 'reps'>,
>(
  rows: readonly T[],
  lastSession: readonly (KindFields & Pick<WorkoutSetInput, 'weight_kg' | 'reps'>)[],
  target: ProgressionTarget | null,
): T[] {
  const targetKg = target && progressionWeightKg(target);
  if (!target || target.kind === 'start' || targetKg === null) return [...rows];
  return rows.map((row, index) => {
    if (row.weight_kg != null || kindGroup(row) === 'warmup') return row;
    const last = lastSessionSetFor(rows, index, lastSession);
    // No recorded weight, such as a pull-up without a belt, is lighter than any weight.
    const lastKg = last?.weight_kg ?? 0;
    return last && lastKg < target.weightKg && !sameWeightKg(lastKg, target.weightKg)
      ? { ...row, weight_kg: last.weight_kg ?? null, reps: last.reps ?? row.reps }
      : { ...row, weight_kg: targetKg };
  });
}

/**
 * Planned rows with last time's reps wherever their weight matches last time's matching set, so
 * an untouched row shows what was actually lifted rather than the plan's placeholder reps.
 * Warm-ups and rows at a new weight keep the plan's reps.
 */
export function withLastSessionReps<
  T extends KindFields & Pick<WorkoutSetInput, 'weight_kg' | 'reps'>,
>(
  rows: readonly T[],
  lastSession: readonly (KindFields & Pick<WorkoutSetInput, 'weight_kg' | 'reps'>)[],
): T[] {
  return rows.map((row, index) => {
    if (kindGroup(row) === 'warmup') return row;
    const last = matchingLastSessionSet(rows, index, lastSession);
    if (!last || last.reps == null || !sameWeightKg(last.weight_kg, row.weight_kg)) return row;
    return { ...row, reps: last.reps };
  });
}

/**
 * Planned rows with the blanks a plan leaves (weight, reps, rest) filled from last time's
 * matching set, so a planned day suggests what was lifted, as an exercise added by hand does.
 * Rows beyond last time's count of that kind repeat its last one. Values the plan sets are kept;
 * a rest still blank after that gets `defaultRest`.
 */
export function withLastSessionValues<
  T extends KindFields & Pick<WorkoutSetInput, 'weight_kg' | 'reps' | 'rest_seconds'>,
>(
  rows: readonly T[],
  lastSession: readonly (KindFields &
    Pick<WorkoutSetInput, 'weight_kg' | 'reps' | 'rest_seconds'>)[],
  defaultRest: number | null,
): T[] {
  return rows.map((row, index) => {
    const last = lastSessionSetFor(rows, index, lastSession);
    return {
      ...row,
      weight_kg: row.weight_kg ?? last?.weight_kg ?? null,
      reps: row.reps ?? last?.reps ?? null,
      rest_seconds: row.rest_seconds ?? last?.rest_seconds ?? defaultRest,
    };
  });
}
