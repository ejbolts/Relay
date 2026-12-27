import { movementWithMachines } from './setMachines';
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

/** Longer names are cut here in a toast, so the word after them still fits on a small phone. */
const TOAST_NAME_LENGTH = 36;

/** What the toast says once an exercise is removed. */
export function movementRemovedMessage(name: string): string {
  const characters = Array.from(name);
  if (characters.length <= TOAST_NAME_LENGTH) return `${name} removed`;
  return `${characters.slice(0, TOAST_NAME_LENGTH).join('').trimEnd()}… removed`;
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

/** An exercise with what was logged on it before it was removed and added again. */
function withSetsLoggedEarlier(
  movement: WorkoutDraftMovement,
  removed: WorkoutDraftMovement,
): WorkoutDraftMovement {
  const logged = removed.sets.filter((set) => set.completed);
  if (!logged.length) return movement;
  const machines = [
    ...movement.machinePhotoIds,
    ...logged.flatMap((set) => set.machine_photo_id ?? []),
  ];
  return movementWithMachines(
    {
      ...movement,
      notes: movement.notes || removed.notes,
      sets: [...logged, ...movement.sets],
    },
    [...new Set(machines)],
    undefined,
    false,
  );
}

/**
 * Undoes one change to a workout's exercises and nothing else: `current` keeps every set logged
 * and exercise added since. An exercise the change took out returns to its place; one it brought
 * in goes, unless something was logged on it; a swapped one is itself again. Its superset returns
 * only with a partner that has not left it since. A workout holds each exercise once, so the same
 * exercise added again since gives way to the one coming back; with something logged on it, it
 * stays instead and takes over the sets logged on the removed one.
 */
export function undoMovementChange(
  current: WorkoutDraftMovement[],
  { before, after }: MovementChange,
): WorkoutDraftMovement[] {
  const old = byKey(before);
  const changed = byKey(after);
  const isHere = byKey(current);
  const givesWay = (movement: WorkoutDraftMovement) =>
    !old.has(movement.key) && !isLogged(movement);
  const hasRoom = ({ key, exercise }: WorkoutDraftMovement) =>
    current.every(
      (movement) =>
        movement.key === key || movement.exercise.id !== exercise.id || givesWay(movement),
    );
  /** Whether an exercise the change removed or swapped is itself again. */
  const returns = (was: WorkoutDraftMovement) => {
    const now = isHere.get(was.key);
    const became = changed.get(was.key);
    if (!now || !became) return !now && !became && hasRoom(was);
    const isSwapped = became.sets !== was.sets && now.exercise.id === became.exercise.id;
    // Sets logged since can't move between strength and cardio, so that replacement stays.
    const canMove = was.exercise.kind === now.exercise.kind || !isLogged(now);
    return isSwapped && canMove && hasRoom(was);
  };
  const back = before.filter(returns);
  const backKeys = new Set(keys(back));
  const backExercises = new Set(back.map((movement) => movement.exercise.id));

  const kept = current.flatMap((movement) => {
    const was = old.get(movement.key);
    const became = changed.get(movement.key);
    if (givesWay(movement) && (became || backExercises.has(movement.exercise.id))) return [];
    if (!was || !became) return [movement];
    const supersetKey =
      movement.supersetKey === became.supersetKey ? was.supersetKey : movement.supersetKey;
    if (backKeys.has(movement.key)) {
      const sets = setsBefore(was.sets, movement.sets);
      const isComplete = was.isComplete && sets.every((set) => set.completed);
      return [{ ...was, notes: movement.notes, supersetKey, isComplete, sets }];
    }
    return [supersetKey === movement.supersetKey ? movement : { ...movement, supersetKey }];
  });
  const gone = before.filter(({ key }) => !changed.has(key) && !isHere.has(key));
  const returning = gone.filter((movement) => backKeys.has(movement.key));
  const rows = kept.map((movement) => {
    const removed = gone.find((item) => item.exercise.id === movement.exercise.id);
    return removed ? withSetsLoggedEarlier(movement, removed) : movement;
  });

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
