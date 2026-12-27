import {
  partnerSetOnSameLift,
  partnerSummary,
  type PartnerLastSet,
  type TrainPartnerWorkout,
} from './trainTogether';
import { formatWeight, type WeightUnit } from './weightUnits';

export { partnerStartTemplate, partnerWorkoutName, unmatchedExercisesNotice } from './partnerStart';

// Train together, beside trainTogether.ts: the words the live deck and pace strip show for a
// partner's workout. Plain TypeScript with no packages or browser APIs, so the web and the app
// share it.

/** The exercises a partner's workout uses, in its order, each with whether you have it. */
export function partnerExerciseChips(
  workout: TrainPartnerWorkout,
): { id: string; name: string; matched: boolean }[] {
  const byId = new Map(workout.exercises.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const chips: { id: string; name: string; matched: boolean }[] = [];
  for (const movement of workout.draft.movements ?? []) {
    const exercise = byId.get(movement.exerciseId);
    if (!exercise || seen.has(exercise.id)) continue;
    seen.add(exercise.id);
    chips.push({ id: exercise.id, name: exercise.name, matched: !!exercise.same_as_exercise_id });
  }
  return chips;
}

/** A partner's set in the viewer's unit: "80 kg × 8", "8 reps", "80 kg", "30 min · 4.8 km". */
export function partnerSetLabel(set: PartnerLastSet, unit: WeightUnit): string {
  if (set.duration_seconds || set.distance_km) {
    return [
      set.duration_seconds ? `${Math.round(set.duration_seconds / 60)} min` : null,
      set.distance_km ? `${Number(set.distance_km.toFixed(2))} km` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  const weight =
    set.weight_kg !== null && set.weight_kg > 0 ? formatWeight(set.weight_kg, unit) : null;
  if (weight && set.reps !== null) return `${weight} × ${set.reps}`;
  if (weight) return weight;
  if (set.reps !== null) return `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}`;
  return 'Set done';
}

/** The deck's live line for a partner: "Bench Press · 80 kg × 8", or "Bench Press · Starting". */
export function partnerTicker(
  workout: TrainPartnerWorkout | null,
  unit: WeightUnit,
  now: number,
): string {
  if (!workout) return 'No workout open';
  const summary = partnerSummary(workout, now);
  if (!summary.movementKey) return 'Starting';
  return `${summary.name} · ${summary.lastSet ? partnerSetLabel(summary.lastSet, unit) : 'Starting'}`;
}

/** The pace strip on your exercise card: the partner's latest set on this lift and its number. */
export function partnerPace(
  workout: TrainPartnerWorkout,
  myExerciseId: string,
  unit: WeightUnit,
): { label: string; setNumber: number } | null {
  const same = partnerSetOnSameLift(workout, myExerciseId);
  if (!same) return null;
  const movement = workout.draft.movements.find((item) => item.key === same.movementKey);
  const done = movement?.sets.filter((item) => item.completed) ?? [];
  const index = done.findIndex((item) => item.key === same.set.key);
  return {
    label: partnerSetLabel(
      {
        weight_kg: same.set.weight_kg ?? null,
        reps: same.set.reps ?? null,
        duration_seconds: same.set.duration_seconds ?? null,
        distance_km: same.set.distance_km ?? null,
      },
      unit,
    ),
    setNumber: index < 0 ? done.length : index + 1,
  };
}
