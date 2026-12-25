import type { BodyMeasurement } from './types';
import { formatWeight, type WeightUnit } from './weightUnits';

export function bodyweightOn(
  measurements: Pick<BodyMeasurement, 'measurement_date' | 'weight_kg'>[],
  day: string,
  recorded?: number | null,
): number | null {
  if (recorded != null) return Number.isFinite(recorded) && recorded > 0 ? recorded : null;
  let latest: (typeof measurements)[number] | undefined;
  for (const measurement of measurements) {
    if (
      measurement.measurement_date <= day &&
      (!latest || measurement.measurement_date > latest.measurement_date)
    )
      latest = measurement;
  }
  return latest?.weight_kg ?? null;
}

/**
 * `bodyweightOn` for many days of one list of measurements. The list is sorted once, so each day
 * is a binary search rather than a pass over every check-in. It picks the same measurement:
 * the latest on or before the day, the first listed among those on one date.
 */
export function bodyweightLookup(
  measurements: Pick<BodyMeasurement, 'measurement_date' | 'weight_kg'>[],
): (day: string, recorded?: number | null) => number | null {
  const firstOnDate = new Map<string, number | null>();
  for (const measurement of measurements) {
    if (!firstOnDate.has(measurement.measurement_date))
      firstOnDate.set(measurement.measurement_date, measurement.weight_kg ?? null);
  }
  const dates = [...firstOnDate.keys()].sort();
  const weights = dates.map((date) => firstOnDate.get(date)!);
  return (day, recorded) => {
    if (recorded != null) return Number.isFinite(recorded) && recorded > 0 ? recorded : null;
    let low = 0;
    let high = dates.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (dates[middle] <= day) low = middle + 1;
      else high = middle;
    }
    return low ? weights[low - 1] : null;
  };
}

export function relativeStrength(
  weight?: number | null,
  bodyweight?: number | null,
): number | null {
  if (
    weight == null ||
    bodyweight == null ||
    !Number.isFinite(weight) ||
    !Number.isFinite(bodyweight) ||
    weight <= 0 ||
    bodyweight <= 0
  )
    return null;
  return Math.round((weight / bodyweight) * 10_000) / 10_000;
}

/** Whether an exercise lifts the body itself (pull-ups, dips), so its sets log added weight. */
export function carriesBodyweight(equipment: string | null | undefined): boolean {
  return (equipment ?? '').replace(/\s/g, '').toLowerCase() === 'bodyweight';
}

/**
 * Epley estimated 1RM of a weight, for 1-30 reps, rounded to four decimals as the server does:
 * what a set without a known bodyweight is compared on.
 */
export function estimatedMax(
  weight: number | null | undefined,
  reps: number | null | undefined,
): number | null {
  if (weight == null || reps == null || reps < 1 || reps > 30) return null;
  if (weight < 0 || !Number.isFinite(weight)) return null;
  return Math.round(weight * (1 + reps / 30) * 10_000) / 10_000;
}

/**
 * Estimated 1RM / bodyweight: what relative strength records compare, as the server works it out.
 * Epley for 1-30 reps; other sets have none. A bodyweight exercise lifts the body plus its logged
 * (added) weight, so 9 pull-ups beat 8 at the same bodyweight.
 */
export function strengthForSize(
  weight: number | null | undefined,
  reps: number | null | undefined,
  bodyweight: number | null | undefined,
  bodyweightExercise = false,
): number | null {
  if (weight == null || reps == null || reps < 1 || reps > 30) return null;
  const load = bodyweightExercise && bodyweight != null ? weight + bodyweight : weight;
  return relativeStrength(load * (1 + reps / 30), bodyweight);
}

export function bodyweightContext(
  weight: number | null | undefined,
  bodyweight: number | null | undefined,
  unit: WeightUnit,
): string {
  if (bodyweight == null || bodyweight <= 0 || !Number.isFinite(bodyweight)) return '';
  const ratio = relativeStrength(weight, bodyweight);
  return `${ratio !== null ? `${ratio.toFixed(2)}× BW · ` : ''}at ${formatWeight(bodyweight, unit)} BW`;
}

/**
 * The one bodyweight every item was logged at, or null when they differ or none recorded one.
 * Lets a list say it once instead of repeating it on every row.
 */
export function sharedBodyweight(items: { bodyweight_kg: number | null }[]): number | null {
  const recorded = [
    ...new Set(items.map((item) => item.bodyweight_kg).filter((kg) => kg !== null)),
  ];
  return recorded.length === 1 ? recorded[0] : null;
}

/**
 * The set an exercise's bodyweight ratio is said on: its heaviest logged set (the first of equal
 * ones), or null before any is logged. Callers leave cardio out.
 */
export function heaviestLoggedSetKey(
  sets: readonly { key: string; completed: boolean; weight_kg: number | null }[],
): string | null {
  let best: (typeof sets)[number] | null = null;
  for (const item of sets)
    if (item.completed && (best === null || (item.weight_kg ?? 0) > (best.weight_kg ?? 0)))
      best = item;
  return best?.key ?? null;
}

/**
 * An exercise's bodyweight ratio as one line under its sets. It names the set it is about, since it
 * no longer sits on it: "Heaviest 82.5 kg · 0.99× BW (83.3 kg)", or "At 83.3 kg BW" when that
 * set has no weight. Null before a set is logged, or when no bodyweight is known.
 */
export function heaviestSetLine(
  sets: readonly {
    key: string;
    completed: boolean;
    weight_kg: number | null;
    bodyweight_kg?: number | null;
  }[],
  bodyweight: number | null | undefined,
  unit: WeightUnit,
): string | null {
  const key = heaviestLoggedSetKey(sets);
  const heaviest = sets.find((item) => item.key === key);
  const loggedAt = heaviest?.bodyweight_kg ?? bodyweight;
  if (!heaviest || loggedAt == null || loggedAt <= 0 || !Number.isFinite(loggedAt)) return null;
  const ratio = relativeStrength(heaviest.weight_kg, loggedAt);
  return ratio === null || heaviest.weight_kg === null
    ? `At ${formatWeight(loggedAt, unit)} BW`
    : `Heaviest ${formatWeight(heaviest.weight_kg, unit)} · ${ratio.toFixed(2)}× BW (${formatWeight(loggedAt, unit)})`;
}

/**
 * The bodyweight a saved workout was logged at, as it was opened for editing: its first set that
 * recorded one. An editor keeps this for the whole edit, so removing a set never changes the
 * other rows' ratio or what new sets are stamped with.
 */
export function savedWorkoutBodyweight(
  workout: { movements: readonly { sets: readonly { bodyweight_kg?: number | null }[] }[] } | null,
): number | null {
  return (
    workout?.movements.flatMap((movement) => movement.sets).find((set) => set.bodyweight_kg != null)
      ?.bodyweight_kg ?? null
  );
}
