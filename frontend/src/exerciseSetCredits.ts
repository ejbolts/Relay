import type { Exercise } from './types';

/** The muscles an exercise credits per working set, matching the weekly sets on Home. */
export function exerciseSetCredits(exercise: Exercise): { muscle: string; sets: number }[] {
  if (exercise.kind === 'cardio' || exercise.category === 'cardio') return [];
  if (exercise.muscle_set_credits)
    return exercise.muscle_set_credits
      .filter((credit) => credit.sets > 0)
      .map((credit) => ({ muscle: credit.muscle_name, sets: credit.sets }));
  const muscle = exercise.muscle_group.trim();
  return muscle ? [{ muscle, sets: 1 }] : [];
}
