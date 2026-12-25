import type { SessionTemplateExercise } from './trainingSummary';
import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';

// A start can come before the newest history: on a slow connection the app has only its older
// saved copy by then. The line above an exercise follows the history as it arrives, and with
// these rules so do the rows below it. No packages or browser APIs, for the native app too.

/**
 * What each list of rows was filled in from. Any change to a row makes a new list, which is not in
 * here, so rows somebody changed are never filled in again. Entries are only ever added: React may
 * run a state update twice, and the second run must find what the first one found.
 */
export type StartedRows = WeakMap<WorkoutDraftSet[], SessionTemplateExercise>;

const valuesOf = (sets: WorkoutDraftSet[]) =>
  JSON.stringify(sets.map((set) => ({ ...set, key: 0 })));

/** Notes how a start filled in `drafts`, made from `items` in the same order. */
export function rememberStart(
  started: StartedRows,
  items: SessionTemplateExercise[],
  drafts: WorkoutDraftMovement[],
): void {
  drafts.forEach((draft, index) => started.set(draft.sets, items[index]));
}

/**
 * The exercises with the rows the newest history gives them, where nobody has changed a row since
 * the start. The exercises with the keys `inHand`, which somebody is using right now, wait. Rows
 * keep their keys. Answers `movements` itself when every row stays as it is.
 */
export function refillStart(
  movements: WorkoutDraftMovement[],
  started: StartedRows,
  fill: (items: SessionTemplateExercise[]) => WorkoutDraftMovement[],
  inHand: ReadonlySet<string> = new Set(),
): WorkoutDraftMovement[] {
  let changed = false;
  const next = movements.map((movement) => {
    const item = started.get(movement.sets);
    if (
      !item ||
      inHand.has(movement.key) ||
      movement.isComplete ||
      item.exercise.id !== movement.exercise.id
    )
      return movement;
    const [draft] = fill([item]);
    if (valuesOf(draft.sets) === valuesOf(movement.sets)) return movement;
    changed = true;
    const sets = draft.sets.map((set, index) => ({
      ...set,
      key: movement.sets[index]?.key ?? set.key,
    }));
    started.set(sets, item);
    return { ...movement, sets };
  });
  return changed ? next : movements;
}
