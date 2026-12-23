import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';
import { dissolveLoneSupersets } from './workoutSupersets';

// Removing an exercise from the workout being logged, and undoing that, a swap or a change of
// type. Plain functions with no React or browser APIs, so the native app (mobile/) can use them.

/** The workout without an exercise. A superset it leaves with one exercise ends. */
export function removeMovement(
  movements: WorkoutDraftMovement[],
  movementKey: string,
): WorkoutDraftMovement[] {
  return dissolveLoneSupersets(movements.filter((movement) => movement.key !== movementKey));
}

/** The workout's exercises on either side of one change, kept for its Undo. */
export interface MovementChange {
  before: WorkoutDraftMovement[];
  after: WorkoutDraftMovement[];
}

const isLogged = (movement: WorkoutDraftMovement) => movement.sets.some((set) => set.completed);
const keys = (movements: WorkoutDraftMovement[]) => movements.map((movement) => movement.key);
const byKey = (movements: WorkoutDraftMovement[]) =>
  new Map(movements.map((movement) => [movement.key, movement]));

/**
 * An exercise's sets as they were before a swap. A set logged since takes the place of the one it
 * was planned from, as the swap itself carries logged sets, but not the replacement's machine.
 */
function setsBefore(before: WorkoutDraftSet[], now: WorkoutDraftSet[]): WorkoutDraftSet[] {
  const known = new Set(before.map((set) => set.key));
  const loggedSince = now.filter((set) => set.completed && !known.has(set.key));
  const sets = before.map((set, index) => {
    const current =
      now.find((item) => item.key === set.key) ?? loggedSince.find((item) => item === now[index]);
    return current ? { ...current, machine_photo_id: set.machine_photo_id } : set;
  });
  const placed = new Set(sets.map((set) => set.key));
  return [
    ...sets,
    ...loggedSince
      .filter((set) => !placed.has(set.key))
      .map((set) => ({ ...set, machine_photo_id: null })),
  ];
}

/**
 * Undoes one change to a workout's exercises and nothing else: `current` keeps every set logged
 * and exercise added since. An exercise the change took out returns to its place, unless it is
 * back already; one it brought in goes, unless something was logged on it; a swapped one is itself
 * again. Its superset returns only with a partner that has not left it since.
 */
export function undoMovementChange(
  current: WorkoutDraftMovement[],
  { before, after }: MovementChange,
): WorkoutDraftMovement[] {
  const old = byKey(before);
  const changed = byKey(after);
  // A workout holds each exercise once.
  const isElsewhere = ({ key, exercise }: WorkoutDraftMovement) =>
    current.some((movement) => movement.key !== key && movement.exercise.id === exercise.id);

  const rows = current.flatMap((movement) => {
    const was = old.get(movement.key);
    const became = changed.get(movement.key);
    if (!was) return became && !isLogged(movement) ? [] : [movement];
    if (!became) return [movement];
    const supersetKey =
      movement.supersetKey === became.supersetKey ? was.supersetKey : movement.supersetKey;
    const isSwapped = became.sets !== was.sets && movement.exercise.id === became.exercise.id;
    // Sets logged since can't move between strength and cardio, so that replacement stays.
    const canReturn = was.exercise.kind === movement.exercise.kind || !isLogged(movement);
    if (isSwapped && canReturn && !isElsewhere(was)) {
      const sets = setsBefore(was.sets, movement.sets);
      const isComplete = was.isComplete && sets.every((set) => set.completed);
      return [{ ...was, notes: movement.notes, supersetKey, isComplete, sets }];
    }
    return [supersetKey === movement.supersetKey ? movement : { ...movement, supersetKey }];
  });
  const isHere = byKey(current);
  const returning = before.filter(
    (movement) => !changed.has(movement.key) && !isHere.has(movement.key) && !isElsewhere(movement),
  );

  // The order before the change, unless the exercises were moved since; any others go in after the
  // exercise they followed.
  const next = byKey([...rows, ...returning]);
  const staying = (movements: WorkoutDraftMovement[]) =>
    keys(movements)
      .filter((key) => isHere.has(key) && changed.has(key))
      .join();
  const isReordered = staying(after) !== staying(current);
  const order = isReordered ? keys(rows) : keys(before).filter((key) => next.has(key));
  for (const list of [keys(before), keys(rows)]) {
    list.forEach((key, index) => {
      if (!next.has(key) || order.includes(key)) return;
      const previous = list
        .slice(0, index)
        .reverse()
        .find((item) => order.includes(item));
      order.splice(previous === undefined ? 0 : order.indexOf(previous) + 1, 0, key);
    });
  }
  return dissolveLoneSupersets(order.map((key) => next.get(key)!));
}
