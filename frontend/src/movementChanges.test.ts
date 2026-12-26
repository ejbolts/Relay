import { describe, expect, it } from 'vitest';
import { swapMovementExercise } from './exerciseSwap';
import { movementRemovedMessage, removeMovement, undoMovementChange } from './movementChanges';
import type { Exercise } from './types';
import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';
import { moveMovementTo } from './workoutMovements';
import { createWorkoutSet } from './workoutSets';
import { applySupersetSelection, clearSuperset } from './workoutSupersets';
import { applyWorkoutTypeSwap, workoutTypeSwap } from './workoutTypeSwap';
import type { SessionTemplate } from './trainingSummary';

const exercise = (id: string, kind: Exercise['kind'] = 'strength') =>
  ({ id, name: id, category: 'other', kind, muscle_group: 'Quads' }) as Exercise;

const set = (key: string, values: Partial<WorkoutDraftSet> = {}): WorkoutDraftSet => ({
  ...createWorkoutSet('strength', undefined, false),
  key,
  weight_kg: 60,
  reps: 8,
  ...values,
});

/** An exercise with three sets, the first `done` of them ticked. */
const row = (
  id: string,
  done = 0,
  values: Partial<WorkoutDraftMovement> = {},
): WorkoutDraftMovement => ({
  key: `row-${id}`,
  exercise: exercise(id),
  notes: '',
  machinePhotoIds: [],
  machinePhotosInitialized: true,
  supersetKey: null,
  isComplete: false,
  sets: [0, 1, 2].map((index) => set(`${id}-${index}`, { completed: index < done })),
  ...values,
});
const grouped = (id: string, supersetKey: string, done = 0) => row(id, done, { supersetKey });

/** Ticks a set, as logging it does. */
const tick = (movements: WorkoutDraftMovement[], key: string, index: number) =>
  movements.map((movement) =>
    movement.key === key
      ? {
          ...movement,
          sets: movement.sets.map((item, place) =>
            place === index ? { ...item, completed: true } : item,
          ),
        }
      : movement,
  );
const ids = (movements: WorkoutDraftMovement[]) => movements.map((item) => item.exercise.id);
const supersets = (movements: WorkoutDraftMovement[]) =>
  Object.fromEntries(movements.map((item) => [item.exercise.id, item.supersetKey]));

describe('removing an exercise', () => {
  it('ends a pair, and keeps the two left of a tri-set together', () => {
    const pair = [grouped('squat', 'pair'), grouped('curl', 'pair'), row('press')];
    expect(supersets(removeMovement(pair, 'row-curl'))).toEqual({ squat: null, press: null });

    const trio = [grouped('squat', 'tri'), grouped('curl', 'tri'), grouped('press', 'tri')];
    const two = removeMovement(trio, 'row-curl');
    expect(supersets(two)).toEqual({ squat: 'tri', press: 'tri' });
    expect(supersets(removeMovement(two, 'row-press'))).toEqual({ squat: null });
  });
});

describe('the toast after removing an exercise', () => {
  it('keeps its last word when the name is very long', () => {
    expect(movementRemovedMessage('Back Squat')).toBe('Back Squat removed');
    expect(
      movementRemovedMessage('Single-Arm Half-Kneeling Landmine Press with Rotation and Pause'),
    ).toBe('Single-Arm Half-Kneeling Landmine Pr… removed');
  });
});

describe('undoing a removed exercise', () => {
  const before = [row('squat'), grouped('curl', 'pair', 2), grouped('press', 'pair'), row('row')];
  const after = removeMovement(before, 'row-curl');
  const undo = (current: WorkoutDraftMovement[]) => undoMovementChange(current, { before, after });

  it('puts it back in its place with its sets and superset', () => {
    expect(undo(after)).toEqual(before);
    // The first and last exercises too.
    for (const key of ['row-squat', 'row-row']) {
      const change = { before, after: removeMovement(before, key) };
      expect(undoMovementChange(change.after, change)).toEqual(before);
    }
  });

  it('keeps what was ticked, added, moved and removed since', () => {
    const ticked = tick(after, 'row-press', 0);
    const current = moveMovementTo([...ticked, row('lunge', 1)], 'row-row', 'row-squat');
    const next = undo(current);
    // It follows the exercise it followed before.
    expect(ids(next)).toEqual(['row', 'squat', 'curl', 'press', 'lunge']);
    expect(next.find((item) => item.key === 'row-press')!.sets[0].completed).toBe(true);
    expect(next.at(-1)).toEqual(row('lunge', 1));
    expect(supersets(next)).toMatchObject({ curl: 'pair', press: 'pair' });

    // Another device removed the squat meanwhile: it stays removed.
    expect(ids(undo(removeMovement(after, 'row-squat')))).toEqual(['curl', 'press', 'row']);
  });

  it('comes back on its own when its partner joined another superset or was removed', () => {
    const regrouped = applySupersetSelection(after, 'row-press', ['row-row'], 'new');
    expect(supersets(undo(regrouped))).toEqual({
      squat: null,
      curl: null,
      press: 'new',
      row: 'new',
    });
    expect(supersets(undo(removeMovement(after, 'row-press')))).toEqual({
      squat: null,
      curl: null,
      row: null,
    });
  });

  it('rejoins a tri-set that is still there, and does not regroup one ended since', () => {
    const trio = [grouped('squat', 'tri'), grouped('curl', 'tri'), grouped('press', 'tri')];
    const change = { before: trio, after: removeMovement(trio, 'row-curl') };
    expect(undoMovementChange(change.after, change)).toEqual(trio);
    const ended = clearSuperset(change.after, 'row-squat');
    expect(supersets(undoMovementChange(ended, change))).toEqual({
      squat: null,
      curl: null,
      press: null,
    });
  });

  it('changes nothing when the exercise is back already', () => {
    expect(undo(before)).toEqual(before);
  });

  it('takes the place of the same exercise added again, unless something was logged on that', () => {
    const again = [...after, row('curl', 0, { key: 'new-row' })];
    expect(undo(again)).toEqual(before);
    expect(undo(tick(again, 'row-press', 0))).toEqual(tick(before, 'row-press', 0));

    // Logged on since: that one stays where it is and takes over what was logged before.
    const next = undo(tick(again, 'new-row', 0));
    expect(ids(next)).toEqual(['squat', 'press', 'row', 'curl']);
    expect(next.at(-1)!.key).toBe('new-row');
    expect(next.at(-1)!.sets.map((item) => [item.key, item.completed])).toEqual([
      ['curl-0', true],
      ['curl-1', true],
      ['curl-0', true],
      ['curl-1', false],
      ['curl-2', false],
    ]);
  });

  it('keeps the machine each set was logged on when both rows become one', () => {
    const machine = (id: string, done: number, key: string) => {
      const item = row('curl', done, { key, machinePhotoIds: [id], notes: `On ${id}` });
      return { ...item, sets: item.sets.map((one) => ({ ...one, machine_photo_id: id })) };
    };
    const old = [row('squat'), machine('old', 2, 'row-curl')];
    const change = { before: old, after: removeMovement(old, 'row-curl') };
    const [, curl] = undoMovementChange([...change.after, machine('new', 1, 'again')], change);
    expect(curl).toMatchObject({ key: 'again', notes: 'On new', machinePhotoIds: ['new', 'old'] });
    expect(curl.sets.map((item) => item.machine_photo_id)).toEqual([
      'old',
      'old',
      'new',
      'new',
      'new',
    ]);
  });

  it('keeps its logged sets when another exercise was swapped to it since', () => {
    const swapped = after.map((movement) =>
      movement.key === 'row-row' ? { ...movement, exercise: exercise('curl') } : movement,
    );
    const next = undo(swapped);
    expect(ids(next)).toEqual(['squat', 'press', 'curl']);
    expect(next[2].sets.map((item) => item.key)).toEqual([
      'curl-0',
      'curl-1',
      'row-0',
      'row-1',
      'row-2',
    ]);
  });
});

describe('undoing a swapped exercise', () => {
  const original = grouped('squat', 'pair', 1);
  const before = [original, grouped('curl', 'pair'), row('press')];
  let made = 0;
  const swap = (replacement: Exercise) =>
    swapMovementExercise(before, 'row-squat', replacement, [set('last')], undefined, () => {
      made += 1;
      return `made-${made}`;
    });

  it('puts the exercise back and keeps sets ticked and exercises added since', () => {
    const after = swap(exercise('leg-press'));
    expect(undoMovementChange(after, { before, after })).toEqual(before);

    const current = [...tick(after, 'row-press', 1), row('lunge')];
    const next = undoMovementChange(current, { before, after });
    expect(ids(next)).toEqual(['squat', 'curl', 'press', 'lunge']);
    expect(next[0]).toEqual(original);
    expect(next[2].sets.map((item) => item.completed)).toEqual([false, true, false]);
  });

  it('keeps a set logged on the replacement, without its machine', () => {
    const after = swap(exercise('leg-press'));
    const logged = after.map((movement) =>
      movement.key === 'row-squat'
        ? {
            ...movement,
            notes: 'Felt strong',
            sets: [
              ...movement.sets.map((item, index) =>
                index === 1
                  ? { ...item, weight_kg: 100, completed: true, machine_photo_id: 'leg-press' }
                  : item,
              ),
              set('extra', { completed: true, machine_photo_id: 'leg-press' }),
              set('not-ticked'),
            ],
          }
        : movement,
    );
    const [squat] = undoMovementChange(logged, { before, after });
    expect(squat).toMatchObject({ exercise: original.exercise, notes: 'Felt strong' });
    expect(squat.sets.map((item) => [item.weight_kg, item.completed])).toEqual([
      [60, true],
      [100, true],
      [60, false],
      [60, true],
    ]);
    expect(squat.sets.every((item) => !item.machine_photo_id)).toBe(true);
  });

  it('joins an exercise split between strength and cardio, but keeps logged cardio', () => {
    const after = swap(exercise('bike', 'cardio'));
    expect(ids(after)).toEqual(['squat', 'bike', 'curl', 'press']);
    expect(undoMovementChange(after, { before, after })).toEqual(before);

    const ridden = tick(after, after[1].key, 0);
    const next = undoMovementChange(ridden, { before, after });
    expect(ids(next)).toEqual(['squat', 'bike', 'curl', 'press']);
    expect(next[0].sets).toEqual(original.sets);

    // Nothing was logged on the squat, so the bike took its row; its logged ride stays there.
    const unlogged = [row('squat'), row('press')];
    const swapped = swapMovementExercise(unlogged, 'row-squat', exercise('bike', 'cardio'), [
      set('ride'),
    ]);
    const change = { before: unlogged, after: swapped };
    expect(undoMovementChange(swapped, change)).toEqual(unlogged);
    const logged = tick(swapped, 'row-squat', 0);
    expect(undoMovementChange(logged, change)).toEqual(logged);
  });

  it('takes the place of the same exercise added again, unless something was logged on that', () => {
    const after = swap(exercise('leg-press'));
    const again = [...after, row('squat', 0, { key: 'new-row' })];
    expect(undoMovementChange(again, { before, after })).toEqual(before);
    // Both hold logged sets, so both stay.
    const logged = tick(again, 'new-row', 0);
    expect(undoMovementChange(logged, { before, after })).toEqual(logged);
  });
});

describe('undoing a change of workout type', () => {
  const before = [grouped('curl', 'pair'), grouped('squat', 'pair', 1), row('press')];
  const template = {
    exercises: [{ exercise: exercise('row') }, { exercise: exercise('pulldown') }],
  } as SessionTemplate;
  const after = applyWorkoutTypeSwap(before, workoutTypeSwap(before, template)!, [
    row('row'),
    row('pulldown'),
  ]);

  it('puts the old exercises back in order and takes the new ones out', () => {
    expect(ids(after)).toEqual(['squat', 'row', 'pulldown']);
    expect(undoMovementChange(after, { before, after })).toEqual(before);
  });

  it('keeps new exercises something was logged on, and sets ticked since', () => {
    const current = tick(tick(after, 'row-row', 0), 'row-squat', 1);
    const next = undoMovementChange(current, { before, after });
    expect(ids(next)).toEqual(['curl', 'squat', 'row', 'press']);
    expect(next[1].sets.map((item) => item.completed)).toEqual([true, true, false]);
    expect(supersets(next)).toMatchObject({ curl: 'pair', squat: 'pair' });
  });
});
