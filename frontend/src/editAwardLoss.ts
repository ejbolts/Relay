import type { TrackedWorkout, WorkoutBorderImpact, WorkoutInput, WorkoutSetInput } from './types';

// Correcting a saved workout can take away a border or badge it was holding up. The app then asks
// the server to refuse the save once and list them (`awards_at_stake`), and the person decides.
// Plain functions with no React or browser APIs, so the native app (mobile/) can use them too.

/** What more of only ever adds to an award. */
const MORE_IS_SAFE = [
  'reps',
  'weight_kg',
  'distance_km',
  'incline_percent',
  'speed_kph',
  'steps_per_minute',
] as const satisfies readonly (keyof WorkoutSetInput)[];

/** What changes how a set counts, whichever way it goes. */
const COUNTED_AS = [
  'set_type',
  'failed',
  'target_reps',
  'bodyweight_kg',
] as const satisfies readonly (keyof WorkoutSetInput)[];

interface Movement {
  exercise: string;
  /** A set without a machine of its own was done on the exercise's only one. */
  machine: string | null;
  sets: WorkoutSetInput[];
}

/** The exercises something was done in: those with a ticked set. */
function done(movements: Movement[]): Movement[] {
  return movements.filter((movement) => movement.sets.some((set) => set.completed));
}

const onlyOne = (machines: string[]) => (machines.length === 1 ? machines[0] : null);

function holds(after: Movement, set: WorkoutSetInput, before: Movement, saved: WorkoutSetInput) {
  const seconds = set.duration_seconds ?? 0;
  const savedSeconds = saved.duration_seconds ?? 0;
  return (
    set.completed &&
    MORE_IS_SAFE.every((field) => (set[field] ?? 0) >= (saved[field] ?? 0)) &&
    COUNTED_AS.every((field) => (set[field] ?? null) === (saved[field] ?? null)) &&
    (set.machine_photo_id ?? after.machine) === (saved.machine_photo_id ?? before.machine) &&
    // Longer over the same distance is a slower time.
    (saved.distance_km ? seconds === savedSeconds : seconds >= savedSeconds)
  );
}

/** Whether every ticked set is still there, in order, with nothing in it smaller. */
function holdsEverySet(after: Movement, before: Movement): boolean {
  const saved = before.sets.filter((set) => set.completed);
  let found = 0;
  for (const set of after.sets)
    if (found < saved.length && holds(after, set, before, saved[found])) found += 1;
  return found === saved.length;
}

/**
 * Whether saving an edit could cost a border or badge: something in the workout got smaller, went
 * away or moved to another time. A note, a name, a type, a photo or an added set can't, so those
 * saves never ask the server to look.
 */
export function editCanCostAwards(saved: TrackedWorkout, edited: WorkoutInput): boolean {
  const before = done(
    saved.movements.map((movement) => ({
      exercise: movement.exercise.id,
      machine: onlyOne(movement.machine_photos.map((photo) => photo.id)),
      sets: movement.sets,
    })),
  );
  const after = done(
    edited.movements.map((movement) => ({
      exercise: movement.exercise_id,
      machine: onlyOne(movement.machine_photo_ids),
      sets: movement.sets,
    })),
  );
  return (
    edited.workout_date !== saved.workout_date ||
    // Early and late sessions count by their start. The editor has it to the minute.
    (saved.start_time !== null &&
      edited.start_time?.slice(0, 5) !== saved.start_time.slice(0, 5)) ||
    (edited.duration_minutes ?? 0) < (saved.duration_minutes ?? 0) ||
    // Repeating the same exercises counts too, so one more makes it another session.
    after.length !== before.length ||
    before.some((movement) => {
      const now = after.find((item) => item.exercise === movement.exercise);
      return !now || !holdsEverySet(now, movement);
    })
  );
}

/** What a refused save would take away, or null when it was refused for another reason. */
export function awardsAtStake(reason: unknown): WorkoutBorderImpact | null {
  const error = reason as { code?: unknown; awards?: WorkoutBorderImpact } | null;
  if (typeof error !== 'object' || error?.code !== 'awards_at_stake') return null;
  return error.awards ?? { borders: [], badges: [] };
}

/** The person chose to keep editing instead: nothing was saved, and nothing went wrong. */
export class WorkoutEditKeptOpen extends Error {}
