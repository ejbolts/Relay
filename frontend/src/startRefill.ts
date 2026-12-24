import type { SessionTemplateExercise } from './trainingSummary';
import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';

// A start can come before the newest history: on a slow connection the app has only its older
// saved copy by then. The line above an exercise follows the history as it arrives, and with
// these rules so do the rows below it. No packages or browser APIs, for the native app too.

/** What a start filled an exercise in from, and the rows it gave it. */
export interface StartedExercise {
  item: SessionTemplateExercise;
  rows: string;
}

/** The exercises a start filled in, by their key in the workout. */
export type StartedExercises = Map<string, StartedExercise>;

const rowsOf = (sets: WorkoutDraftSet[]) => JSON.stringify(sets.map((set) => ({ ...set, key: 0 })));

/** Notes how a start filled in `drafts`, made from `items` in the same order. */
export function rememberStart(
  started: StartedExercises,
  items: SessionTemplateExercise[],
  drafts: WorkoutDraftMovement[],
): void {
  drafts.forEach((draft, index) =>
    started.set(draft.key, { item: items[index], rows: rowsOf(draft.sets) }),
  );
}

/**
 * The exercises with the rows the newest history gives them, where nobody has changed a row since
 * the start. Rows keep their keys. Answers `movements` itself when every row stays as it is.
 */
export function refillStart(
  movements: WorkoutDraftMovement[],
  started: StartedExercises,
  fill: (items: SessionTemplateExercise[]) => WorkoutDraftMovement[],
): WorkoutDraftMovement[] {
  let changed = false;
  const next = movements.map((movement) => {
    const start = started.get(movement.key);
    if (
      !start ||
      movement.isComplete ||
      start.item.exercise.id !== movement.exercise.id ||
      start.rows !== rowsOf(movement.sets)
    )
      return movement;
    const [draft] = fill([start.item]);
    const rows = rowsOf(draft.sets);
    if (rows === start.rows) return movement;
    changed = true;
    started.set(movement.key, { ...start, rows });
    return {
      ...movement,
      sets: draft.sets.map((set, index) => ({ ...set, key: movement.sets[index]?.key ?? set.key })),
    };
  });
  return changed ? next : movements;
}
