def patch(p, pairs):
    s=open(p).read()
    for a,b in pairs:
        assert s.count(a)==1,(p,s.count(a),a)
        s=s.replace(a,b)
    open(p,'w').write(s)

patch('movementChanges.ts',[
("""import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';
""","""import { movementWithMachines } from './setMachines';
import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';
"""),
("""/**
 * Undoes one change to a workout's exercises and nothing else: `current` keeps every set logged
 * and exercise added since. An exercise the change took out returns to its place, unless it is
 * back already; one it brought in goes, unless something was logged on it; a swapped one is itself
 * again. Its superset returns only with a partner that has not left it since.
 */
""","""/** An exercise with what was logged on it before it was removed and added again. */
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
"""),
("""  // A workout holds each exercise once.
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
""","""  const isHere = byKey(current);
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
  const removed = before.filter((movement) => !changed.has(movement.key));

  const rows = current.flatMap((movement) => {
    const was = old.get(movement.key);
    const became = changed.get(movement.key);
    if (givesWay(movement) && (became || backExercises.has(movement.exercise.id))) return [];
    if (!was || !became) {
      const earlier = removed.find(
        (item) => !isHere.has(item.key) && item.exercise.id === movement.exercise.id,
      );
      return [earlier ? withSetsLoggedEarlier(movement, earlier) : movement];
    }
    const supersetKey =
      movement.supersetKey === became.supersetKey ? was.supersetKey : movement.supersetKey;
    if (backKeys.has(movement.key)) {
"""),
("""  const isHere = byKey(current);
  const returning = before.filter(
    (movement) => !changed.has(movement.key) && !isHere.has(movement.key) && !isElsewhere(movement),
  );
""","""  const returning = back.filter((movement) => !isHere.has(movement.key));
"""),
])
