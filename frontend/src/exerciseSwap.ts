import { exerciseEquipment } from './exerciseEquipment';
import { rankExerciseSearchMatches } from './exerciseSearch';
import { hasUnassignedMachineSets } from './setMachines';
import type { Exercise } from './types';
import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';

/** At or above this overlap an alternative counts as training the same muscles. */
export const SAME_MUSCLES_MATCH = 90;
/** Alternatives below this overlap are too different to offer. */
export const MIN_SWAP_MATCH = 25;

export interface SwapAlternative {
  exercise: Exercise;
  /** Percentage of the original exercise's muscle credit the alternative also earns. */
  match: number | null;
  equipment: string;
}

/**
 * Muscle credit per working set, one entry per muscle. Uses the same source as the weekly muscle
 * sets, including half credits, so a swap keeps the week's totals close.
 */
export function swapMuscleCreditList(exercise: Exercise): { muscle: string; sets: number }[] {
  if (exercise.kind === 'cardio' || exercise.category === 'cardio') return [];
  const source = exercise.default_muscle_set_credits ??
    exercise.muscle_set_credits ?? [{ muscle_name: exercise.muscle_group, sets: 1 }];
  const credits = new Map<string, { muscle: string; sets: number }>();
  for (const credit of source) {
    const muscle = credit.muscle_name.trim();
    if (!muscle || !(credit.sets > 0)) continue;
    const key = muscle.toLowerCase();
    const current = credits.get(key);
    credits.set(key, {
      muscle: current?.muscle ?? muscle,
      sets: (current?.sets ?? 0) + credit.sets,
    });
  }
  return [...credits.values()];
}

/** {@link swapMuscleCreditList} keyed by lower-case muscle name. */
export function swapMuscleCredits(exercise: Exercise): Map<string, number> {
  return new Map(
    swapMuscleCreditList(exercise).map(({ muscle, sets }) => [muscle.toLowerCase(), sets]),
  );
}

/** Σ min(original, candidate) ÷ Σ original over the original's muscles, as a whole percentage. */
export function muscleMatchPercent(original: Exercise, candidate: Exercise): number {
  const from = swapMuscleCredits(original);
  const to = swapMuscleCredits(candidate);
  let total = 0;
  let shared = 0;
  for (const [muscle, sets] of from) {
    total += sets;
    shared += Math.min(sets, to.get(muscle) ?? 0);
  }
  return total > 0 ? Math.round((shared / total) * 100) : 0;
}

/** Whether `candidate` trains any of the muscles `original` gives the most credit to. */
function trainsMainMuscle(original: Exercise, candidate: Exercise): boolean {
  const from = swapMuscleCredits(original);
  const to = swapMuscleCredits(candidate);
  const most = Math.max(...from.values());
  return [...from].some(([muscle, sets]) => sets === most && to.has(muscle));
}

/** Muscle credit `candidate` earns beyond the original's: other muscles, or the same ones harder. */
function extraMuscleCredit(original: Exercise, candidate: Exercise): number {
  const from = swapMuscleCredits(original);
  let extra = 0;
  for (const [muscle, sets] of swapMuscleCredits(candidate)) {
    extra += Math.max(0, sets - (from.get(muscle) ?? 0));
  }
  return extra;
}

/**
 * Exercises that can replace `original`, best muscle match first. The match ignores what else an
 * exercise trains, so ties go to those that train a main muscle of the original, then to those
 * with the least extra muscle credit: a dumbbell Romanian deadlift before a clean and jerk. After
 * that come recently used exercises, then the name. Cardio exercises have no muscle credit, so any
 * other cardio exercise is offered without a match percentage.
 */
export function rankSwapAlternatives(
  original: Exercise,
  exercises: Exercise[],
  {
    excludedIds = [],
    recentExerciseIds = [],
  }: {
    excludedIds?: readonly string[];
    recentExerciseIds?: readonly string[];
  } = {},
): SwapAlternative[] {
  const excluded = new Set([original.id, ...excludedIds]);
  const recentRank = new Map(recentExerciseIds.map((id, index) => [id, index]));
  const cardio = original.kind === 'cardio';
  return exercises
    .filter(
      (exercise) =>
        !excluded.has(exercise.id) && !exercise.hidden && exercise.kind === original.kind,
    )
    .map((exercise) => ({
      exercise,
      match: cardio ? null : muscleMatchPercent(original, exercise),
      equipment: exerciseEquipment(exercise.equipment),
    }))
    .filter((item) => item.match === null || item.match >= MIN_SWAP_MATCH)
    .map((item) => ({
      item,
      main: trainsMainMuscle(original, item.exercise),
      extra: extraMuscleCredit(original, item.exercise),
      recent: recentRank.get(item.exercise.id) ?? recentExerciseIds.length,
    }))
    .sort(
      (a, b) =>
        (b.item.match ?? 0) - (a.item.match ?? 0) ||
        Number(b.main) - Number(a.main) ||
        a.extra - b.extra ||
        a.recent - b.recent ||
        a.item.exercise.name.localeCompare(b.item.exercise.name),
    )
    .map(({ item }) => item);
}

/**
 * The swap sheet's search: any exercise in the library, not only the close alternatives, ranked
 * as the exercise picker ranks a search, typos included. An exercise keeps its muscle match when
 * it is close enough to be offered as an alternative.
 */
export function searchSwapAlternatives(
  original: Exercise,
  exercises: Exercise[],
  query: string,
  {
    excludedIds = [],
    recentExerciseIds = [],
  }: {
    excludedIds?: readonly string[];
    recentExerciseIds?: readonly string[];
  } = {},
): SwapAlternative[] {
  if (!query.trim()) return [];
  const excluded = new Set([original.id, ...excludedIds]);
  const candidates = exercises.filter((exercise) => !excluded.has(exercise.id) && !exercise.hidden);
  return rankExerciseSearchMatches(candidates, query, recentExerciseIds).map((exercise) => {
    const match =
      original.kind === 'cardio' || exercise.kind !== original.kind
        ? null
        : muscleMatchPercent(original, exercise);
    return {
      exercise,
      match: match !== null && match >= MIN_SWAP_MATCH ? match : null,
      equipment: exerciseEquipment(exercise.equipment),
    };
  });
}

function isWarmup(set: WorkoutDraftSet): boolean {
  return set.set_type === 'warmup' || Boolean(set.warmup);
}

/**
 * Carry a planned set over to `replacement`. Reps, set type, rest and notes stay; the load
 * comes from the replacement's last session (`suggestion`) because a weight on one exercise
 * means nothing on another.
 */
function carrySet(
  set: WorkoutDraftSet,
  suggestion: WorkoutDraftSet | undefined,
  replacement: Exercise,
  key: string,
): WorkoutDraftSet {
  const carried: WorkoutDraftSet = {
    ...set,
    key,
    completed: false,
    machine_photo_id: null,
    failed: false,
    weight_kg: suggestion?.weight_kg ?? null,
  };
  if (replacement.kind === 'strength') {
    carried.suggested = {
      weight_kg: carried.weight_kg,
      reps: set.suggested ? set.suggested.reps : set.reps,
    };
  }
  if (replacement.kind === 'cardio') {
    carried.distance_km = suggestion?.distance_km ?? null;
    carried.steps_per_minute = suggestion?.steps_per_minute ?? null;
    carried.speed_kph = suggestion?.speed_kph ?? null;
    carried.incline_percent = suggestion?.incline_percent ?? null;
  }
  return carried;
}

/** A logged set moved to the replacement: what was done stays, the old exercise's machine doesn't. */
function carryLoggedSet(set: WorkoutDraftSet): WorkoutDraftSet {
  return set.machine_photo_id ? { ...set, machine_photo_id: null } : set;
}

/**
 * Replace a movement's exercise, in its place. Its sets move to `replacement` in order: logged
 * sets as they were done, planned sets with their reps, set type, rest and notes and the load of
 * the matching set in `suggestedSets`, the replacement's last session (warm-ups match warm-ups,
 * working sets working sets, logged sets included). With no sets to carry, `suggestedSets` is the
 * plan. Sets can't move between strength and cardio: a swap to the other kind keeps the logged
 * sets on the original, marked done, with the replacement and its own plan right after it.
 * `machine` is the replacement's machine choice; without one the logger restores its last machine.
 * `newKey` makes new row keys (crypto.randomUUID on the web).
 */
export function swapMovementExercise(
  movements: WorkoutDraftMovement[],
  movementKey: string,
  replacement: Exercise,
  suggestedSets: WorkoutDraftSet[],
  machine: Pick<
    WorkoutDraftMovement,
    'machinePhotoIds' | 'machinePhotosInitialized' | 'machineSettings'
  > = { machinePhotoIds: [], machinePhotosInitialized: false, machineSettings: undefined },
  newKey: () => string = () => crypto.randomUUID(),
): WorkoutDraftMovement[] {
  const index = movements.findIndex((movement) => movement.key === movementKey);
  if (index < 0) return movements;
  const original = movements[index];
  const logged = original.sets.filter((set) => set.completed);
  const sameKind = original.exercise.kind === replacement.kind;
  // Match warm-ups with warm-ups and working sets with working sets, in order.
  const pools = {
    warmup: suggestedSets.filter(isWarmup),
    working: suggestedSets.filter((set) => !isWarmup(set)),
  };
  const used = { warmup: 0, working: 0 };
  const sets =
    sameKind && original.sets.length
      ? original.sets.map((set) => {
          const group = isWarmup(set) ? 'warmup' : 'working';
          const pool = pools[group];
          const suggestion = pool[used[group]++] ?? pool.at(-1);
          return set.completed
            ? carryLoggedSet(set)
            : carrySet(set, suggestion, replacement, newKey());
        })
      : suggestedSets;
  // The other kind can't take the logged sets, so they stay behind on the original.
  const split = !sameKind && logged.length > 0;
  const replacementMovement: WorkoutDraftMovement = {
    ...original,
    key: split ? newKey() : original.key,
    exercise: replacement,
    notes: split ? '' : original.notes,
    ...machine,
    // A finished exercise stays finished when every set it carries was logged.
    isComplete:
      !split &&
      original.isComplete &&
      sets.length > 0 &&
      sets.every((set) => set.completed) &&
      !hasUnassignedMachineSets(machine.machinePhotoIds, sets),
    sets,
  };
  if (!split) {
    return movements.map((movement, i) => (i === index ? replacementMovement : movement));
  }
  const next = [...movements];
  next.splice(index, 1, { ...original, sets: logged, isComplete: true }, replacementMovement);
  return next;
}

/** The swap sheet's sections: same muscles first, then close matches; cardio in one list. */
export function swapAlternativeGroups(
  alternatives: SwapAlternative[],
  cardio: boolean,
): { label: string; items: SwapAlternative[] }[] {
  return cardio
    ? [{ label: 'Other cardio', items: alternatives }]
    : [
        {
          label: 'Same muscles',
          items: alternatives.filter((item) => (item.match ?? 0) >= SAME_MUSCLES_MATCH),
        },
        {
          label: 'Close match',
          items: alternatives.filter((item) => (item.match ?? 0) < SAME_MUSCLES_MATCH),
        },
      ];
}

/** The original's muscles an alternative does not train, shown crossed out beside its own. */
export function missingSwapMuscles(original: Exercise, alternative: Exercise): string[] {
  const trained = swapMuscleCredits(alternative);
  return swapMuscleCreditList(original)
    .filter(({ muscle }) => !trained.has(muscle.toLowerCase()))
    .map(({ muscle }) => muscle);
}
