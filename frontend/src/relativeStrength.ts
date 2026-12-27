import type { BodyMeasurement } from './types';
import { formatWeight, KG_TO_LB, type WeightUnit } from './weightUnits';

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

const equipmentKey = (equipment: string | null | undefined) =>
  (equipment ?? '').replace(/\s/g, '').toLowerCase();

/** Whether an exercise lifts the body itself (pull-ups, dips), so its sets log added weight. */
export function carriesBodyweight(equipment: string | null | undefined): boolean {
  return equipmentKey(equipment) === 'bodyweight';
}

// The word an import gives exercises logged with help. On free weights the logged weight is what
// was lifted, whatever helped: a band-assisted bench press. The server's rule is the same
// (backend/app/relative_strength.py); recordRuleCases.json checks both.
const ASSISTED_WORD = /\bassisted\b/i;
const FREE_WEIGHTS = new Set([
  'barbell',
  'dumbbell',
  'ezbar',
  'kettlebell',
  'smithmachine',
  'trapbar',
  'weightplate',
]);

/**
 * How a strength exercise's logged weights count in a record. `body`: its sets lift the body too,
 * more by the logged weight. `help`: the body less the logged weight, as on an assisted pull-up.
 */
export type LoadKind = 'plain' | 'body' | 'help';

export function loadKind(exercise: { name: string; equipment?: string | null }): LoadKind {
  if (ASSISTED_WORD.test(exercise.name) && !FREE_WEIGHTS.has(equipmentKey(exercise.equipment)))
    return 'help';
  return carriesBodyweight(exercise.equipment) ? 'body' : 'plain';
}

/**
 * The load of a set as a share of the bodyweight: its logged weight, or on a lift that logs help
 * the body less it, so less help reads higher.
 */
export function loadRatio(
  kind: LoadKind,
  weight?: number | null,
  bodyweight?: number | null,
): number | null {
  if (kind !== 'help' || weight == null || bodyweight == null)
    return relativeStrength(weight, bodyweight);
  return relativeStrength(bodyweight - weight, bodyweight);
}

/**
 * One value for a weight, however it was entered. An import rounds pounds to grams and typing them
 * doesn't, so 185 lb is stored as 83.915 kg or 83.91459 kg, and one beat the other: half pounds
 * count as typed and anything else to the gram. A weight that rounds to a quarter kilogram counts
 * as that, since it can be kilograms: 167 lb rounds to 75.75 kg. The server's `typed_weight` is the
 * same.
 */
export function typedWeight(kg: number): number {
  const grams = Math.round(kg * 1000) / 1000;
  if ((grams * 4) % 1 === 0) return grams;
  const typed = Math.round(kg * KG_TO_LB * 2) / 2 / KG_TO_LB;
  return Math.round(typed * 1000) / 1000 === grams ? typed : grams;
}

/**
 * A set's weight as a record counts it: help is negative, and an empty weight is 0 on a bodyweight
 * exercise. Null when the set says too little to compare.
 */
export function countedWeight(kind: LoadKind, weight: number | null | undefined): number | null {
  if (weight == null) return kind === 'body' ? 0 : null;
  if (!Number.isFinite(weight) || weight < 0) return null;
  const typed = typedWeight(weight);
  return kind === 'help' ? 0 - typed : typed;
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
 * (added) weight, so 9 pull-ups beat 8 at the same bodyweight. Help on an assisted one is a
 * negative weight (see countedWeight); as much as the body, no ratio. The body weight too counts
 * the same however it was entered.
 */
export function strengthForSize(
  weight: number | null | undefined,
  reps: number | null | undefined,
  bodyweight: number | null | undefined,
  bodyweightExercise = false,
): number | null {
  if (weight == null || reps == null || reps < 1 || reps > 30) return null;
  const body = bodyweight == null ? null : typedWeight(bodyweight);
  const load = bodyweightExercise && body !== null ? weight + body : weight;
  return relativeStrength(load * (1 + reps / 30), body);
}

export function bodyweightContext(
  weight: number | null | undefined,
  bodyweight: number | null | undefined,
  unit: WeightUnit,
  kind: LoadKind = 'plain',
): string {
  if (bodyweight == null || bodyweight <= 0 || !Number.isFinite(bodyweight)) return '';
  const ratio = loadRatio(kind, weight, bodyweight);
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
 * The set an exercise's bodyweight ratio is said on: its heaviest logged set, or on a lift that
 * logs help the one with the least (the first of equal ones), or null before any is logged.
 * Callers leave cardio out.
 */
export function heaviestLoggedSetKey(
  sets: readonly { key: string; completed: boolean; weight_kg: number | null }[],
  kind: LoadKind = 'plain',
): string | null {
  let best: string | null = null;
  let most = -Infinity;
  for (const item of sets) {
    if (!item.completed) continue;
    const weight = countedWeight(kind, item.weight_kg) ?? -Infinity;
    if (best !== null && weight <= most) continue;
    best = item.key;
    most = weight;
  }
  return best;
}

/**
 * An exercise's bodyweight ratio as one line under its sets. It names the set it is about, since it
 * no longer sits on it: "Heaviest 82.5 kg · 0.99× BW (83.3 kg)", or "At 83.3 kg BW" when that
 * set has no weight. On a lift that logs help it names the least of it, and the ratio is of the
 * body less that help. Null before a set is logged, or when no bodyweight is known.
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
  kind: LoadKind = 'plain',
): string | null {
  const key = heaviestLoggedSetKey(sets, kind);
  const heaviest = sets.find((item) => item.key === key);
  const loggedAt = heaviest?.bodyweight_kg ?? bodyweight;
  if (!heaviest || loggedAt == null || loggedAt <= 0 || !Number.isFinite(loggedAt)) return null;
  const ratio = loadRatio(kind, heaviest.weight_kg, loggedAt);
  return ratio === null || heaviest.weight_kg === null
    ? `At ${formatWeight(loggedAt, unit)} BW`
    : `${kind === 'help' ? 'Least help' : 'Heaviest'} ${formatWeight(heaviest.weight_kg, unit)} · ${ratio.toFixed(2)}× BW (${formatWeight(loggedAt, unit)})`;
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
