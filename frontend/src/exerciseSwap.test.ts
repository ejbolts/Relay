import { describe, expect, it } from 'vitest';
import {
  missingSwapMuscles,
  muscleMatchPercent,
  rankSwapAlternatives,
  searchSwapAlternatives,
  swapAlternativeGroups,
  swapMovementExercise,
  swapMuscleCreditList,
} from './exerciseSwap';
import type { Exercise } from './types';
import type { WorkoutDraftMovement, WorkoutDraftSet } from './workoutMovements';
import { createWorkoutSet } from './workoutSets';

function exercise(
  id: string,
  credits: Record<string, number>,
  overrides: Partial<Exercise> = {},
): Exercise {
  return {
    id,
    name: id,
    category: 'push',
    kind: 'strength',
    muscle_group: Object.keys(credits)[0] ?? 'Chest',
    equipment: 'Machine',
    is_custom: false,
    is_favorite: false,
    muscle_contributions: [],
    default_muscle_set_credits: Object.entries(credits).map(([muscle_name, sets]) => ({
      muscle_name,
      sets,
    })),
    ...overrides,
  };
}

const chestPress = exercise('Chest press machine', { Chest: 1, 'Front delts': 0.5, Triceps: 0.5 });
const dumbbellBench = exercise(
  'Dumbbell bench press',
  { Chest: 1, 'Front delts': 0.5, Triceps: 0.5 },
  { equipment: 'dumbbells' },
);
const pecDeck = exercise('Pec deck', { Chest: 1 });
const lateralRaise = exercise('Lateral raise', { 'Side delts': 1 });
const treadmill = exercise('Treadmill', {}, { kind: 'cardio', category: 'cardio' });
const bike = exercise('Bike', {}, { kind: 'cardio', category: 'cardio' });

function set(overrides: Partial<WorkoutDraftSet>): WorkoutDraftSet {
  return {
    ...createWorkoutSet('strength', undefined, false),
    key: crypto.randomUUID(),
    ...overrides,
  };
}

function movement(sets: WorkoutDraftSet[], overrides: Partial<WorkoutDraftMovement> = {}) {
  return {
    key: 'press',
    exercise: chestPress,
    notes: 'Seat 4',
    machinePhotoIds: ['photo'],
    machinePhotosInitialized: true,
    machineSettings: [{ name: 'Seat', value: '4' }],
    supersetKey: null,
    isComplete: false,
    sets,
    ...overrides,
  } satisfies WorkoutDraftMovement;
}

describe('muscle matching', () => {
  it('scores the share of the original muscle credit the alternative also earns', () => {
    expect(muscleMatchPercent(chestPress, dumbbellBench)).toBe(100);
    expect(muscleMatchPercent(chestPress, pecDeck)).toBe(50);
    expect(muscleMatchPercent(chestPress, lateralRaise)).toBe(0);
  });

  it('falls back to the muscle group and ignores case and blank credits', () => {
    const legacy = exercise('Legacy press', {}, { default_muscle_set_credits: undefined });
    expect(swapMuscleCreditList({ ...legacy, muscle_group: ' Chest ' })).toEqual([
      { muscle: 'Chest', sets: 1 },
    ]);
    const shouty = exercise('Shouty fly', { CHEST: 1, '': 1 });
    expect(muscleMatchPercent(pecDeck, shouty)).toBe(100);
  });

  it('ranks same-kind alternatives by match, then recent use, dropping poor matches', () => {
    const smith = exercise('Smith bench', { Chest: 1, 'Front delts': 0.5, Triceps: 0.5 });
    const ranked = rankSwapAlternatives(
      chestPress,
      [chestPress, pecDeck, smith, dumbbellBench, lateralRaise, treadmill],
      { recentExerciseIds: [dumbbellBench.id] },
    );
    expect(ranked.map((item) => [item.exercise.id, item.match, item.equipment])).toEqual([
      ['Dumbbell bench press', 100, 'Dumbbell'],
      ['Smith bench', 100, 'Machine'],
      ['Pec deck', 50, 'Machine'],
    ]);
    expect(
      rankSwapAlternatives(chestPress, [dumbbellBench, pecDeck], { excludedIds: [pecDeck.id] }),
    ).toHaveLength(1);
  });

  it('puts the simplest swap first among equal matches, before recent use and the name', () => {
    const romanianDeadlift = exercise('Romanian deadlift', {
      Hamstrings: 1,
      Glutes: 1,
      'Spinal erectors': 0.5,
    });
    const pullThrough = exercise('Pull-through', {
      Hamstrings: 1,
      Glutes: 1,
      'Spinal erectors': 0.5,
    });
    const powerClean = exercise('A power clean', {
      Glutes: 1,
      Hamstrings: 1,
      'Spinal erectors': 0.5,
      Quadriceps: 0.5,
      'Upper traps': 0.5,
    });
    // Works the lower back harder than the original does, which counts like another muscle.
    const stiffLeg = exercise('Stiff-leg deadlift', {
      Glutes: 1,
      Hamstrings: 1,
      'Spinal erectors': 1,
    });
    const ranked = rankSwapAlternatives(romanianDeadlift, [powerClean, stiffLeg, pullThrough], {
      recentExerciseIds: [powerClean.id],
    });
    expect(ranked.map((item) => [item.exercise.id, item.match])).toEqual([
      ['Pull-through', 100],
      ['Stiff-leg deadlift', 100],
      ['A power clean', 100],
    ]);
  });

  it('keeps an equal match that trains the main muscle before one that only helps', () => {
    const raise = exercise('Cable raise', { 'Side delts': 1, 'Upper traps': 0.5 });
    const shrug = exercise('A shrug', { 'Upper traps': 1, Forearms: 0.5 });
    const shoulderPress = exercise('Shoulder press', {
      'Front delts': 1,
      'Side delts': 0.5,
      Triceps: 0.5,
    });
    expect(
      rankSwapAlternatives(raise, [shrug, shoulderPress]).map((item) => [
        item.exercise.id,
        item.match,
      ]),
    ).toEqual([
      ['Shoulder press', 33],
      ['A shrug', 33],
    ]);
  });

  it('leaves hidden exercises out of the alternatives', () => {
    expect(
      rankSwapAlternatives(chestPress, [dumbbellBench, { ...pecDeck, hidden: true }]).map(
        (item) => item.exercise.id,
      ),
    ).toEqual([dumbbellBench.id]);
  });

  it('offers other cardio exercises without a match percentage', () => {
    expect(rankSwapAlternatives(treadmill, [bike, chestPress])).toEqual([
      { exercise: bike, match: null, equipment: 'Machine' },
    ]);
  });
});

describe('searching for a swap', () => {
  const hiddenPress = exercise('Hidden press', { Chest: 1 }, { hidden: true });
  const library = [chestPress, dumbbellBench, pecDeck, lateralRaise, treadmill, hiddenPress];
  const found = (query: string, options?: Parameters<typeof searchSwapAlternatives>[3]) =>
    searchSwapAlternatives(chestPress, library, query, options).map((item) => [
      item.exercise.id,
      item.match,
    ]);

  it('looks through the whole library, keeping a close alternative’s match', () => {
    // Lateral raise trains none of the press's muscles, yet a search still finds it.
    expect(found('lateral')).toEqual([['Lateral raise', null]]);
    expect(found('deck')).toEqual([['Pec deck', 50]]);
    // A typo still finds the bench press.
    expect(found('bemch')).toEqual([['Dumbbell bench press', 100]]);
  });

  it('leaves out the exercise being swapped, the workout’s others and hidden ones', () => {
    expect(found('press', { excludedIds: [dumbbellBench.id] })).toEqual([]);
    expect(found('   ')).toEqual([]);
  });

  it('gives cardio, and an exercise of the other kind, no match percentage', () => {
    expect(searchSwapAlternatives(treadmill, [bike, chestPress], 'bike')).toEqual([
      { exercise: bike, match: null, equipment: 'Machine' },
    ]);
    expect(found('tread')).toEqual([['Treadmill', null]]);
  });
});

describe('swapping a movement', () => {
  const lastSession = [
    set({ set_type: 'warmup', warmup: true, weight_kg: 10, reps: 12, fromPrevious: true }),
    set({ weight_kg: 24, reps: 10, fromPrevious: true }),
    set({ weight_kg: 26, reps: 8, fromPrevious: true }),
  ];

  it('replaces the movement in place, carrying logged sets and planning the rest anew', () => {
    const logged = set({
      weight_kg: 60,
      reps: 10,
      rpe: 8,
      completed: true,
      machine_photo_id: 'photo',
    });
    const plannedWarmup = set({ set_type: 'warmup', warmup: true, weight_kg: 30, reps: 12 });
    const planned = [
      set({ weight_kg: 60, reps: 10, rest_seconds: 120, notes: 'Pause' }),
      set({ weight_kg: 60, reps: 8, set_type: 'drop' }),
    ];
    const next = swapMovementExercise(
      [movement([logged, plannedWarmup, ...planned]), movement([], { key: 'other' })],
      'press',
      dumbbellBench,
      lastSession,
    );

    expect(next.map((item) => item.key)).toEqual(['press', 'other']);
    const [replacement] = next;
    expect(replacement).toMatchObject({
      exercise: dumbbellBench,
      notes: 'Seat 4',
      machinePhotoIds: [],
      machinePhotosInitialized: false,
      machineSettings: undefined,
      isComplete: false,
    });
    // The logged set keeps what was done, and the old machine is dropped.
    expect(replacement.sets[0]).toEqual({ ...logged, machine_photo_id: null });
    // It took the first working load, so the planned working sets follow on from the second.
    expect(
      replacement.sets.map((item) => [item.set_type, item.weight_kg, item.reps, item.completed]),
    ).toEqual([
      ['normal', 60, 10, true],
      ['warmup', 10, 12, false],
      ['normal', 26, 10, false],
      ['drop', 26, 8, false],
    ]);
    expect(replacement.sets[2]).toMatchObject({ rest_seconds: 120, notes: 'Pause' });
    expect(new Set(replacement.sets.map((item) => item.key)).size).toBe(4);
  });

  it('keeps a finished exercise finished when every carried set was logged', () => {
    const done = [set({ weight_kg: 60, completed: true }), set({ weight_kg: 62, completed: true })];
    const [replacement] = swapMovementExercise(
      [movement(done, { isComplete: true })],
      'press',
      dumbbellBench,
      lastSession,
    );
    expect(replacement).toMatchObject({ key: 'press', exercise: dumbbellBench, isComplete: true });
    expect(replacement.sets).toEqual(done);

    // Two machines pinned and the logged sets on neither: it has to be finished again.
    const [unassigned] = swapMovementExercise(
      [movement(done, { isComplete: true })],
      'press',
      dumbbellBench,
      lastSession,
      { machinePhotoIds: ['a', 'b'], machinePhotosInitialized: true, machineSettings: undefined },
    );
    expect(unassigned.isComplete).toBe(false);
  });

  it('keeps logged sets on the original when the replacement is the other kind', () => {
    const logged = set({ weight_kg: 60, reps: 10, completed: true });
    const [original, replacement] = swapMovementExercise(
      [movement([logged, set({ weight_kg: 60 })])],
      'press',
      treadmill,
      [],
    );
    expect(original).toMatchObject({ key: 'press', exercise: chestPress, isComplete: true });
    expect(original.sets).toEqual([logged]);
    expect(replacement.key).not.toBe('press');
    expect(replacement).toMatchObject({ exercise: treadmill, notes: '', isComplete: false });
    expect(replacement.sets).toEqual([]);
  });

  it('replaces the movement in place when nothing is logged yet', () => {
    const next = swapMovementExercise(
      [movement([set({ weight_kg: 60, reps: 10 })]), movement([], { key: 'other' })],
      'press',
      pecDeck,
      [set({})],
      { machinePhotoIds: ['deck'], machinePhotosInitialized: true, machineSettings: undefined },
    );
    expect(next.map((item) => item.key)).toEqual(['press', 'other']);
    expect(next[0]).toMatchObject({
      exercise: pecDeck,
      notes: 'Seat 4',
      machinePhotoIds: ['deck'],
      machinePhotosInitialized: true,
    });
    // No history for the replacement: the load is left for the lifter to enter.
    expect(next[0].sets.map((item) => [item.weight_kg, item.reps])).toEqual([[null, 10]]);
  });

  it('uses the replacement plan when there are no sets to carry or the kind changes', () => {
    const empty = swapMovementExercise([movement([])], 'press', dumbbellBench, lastSession);
    expect(empty).toHaveLength(1);
    expect(empty[0].sets).toBe(lastSession);
    expect(empty[0].isComplete).toBe(false);

    const toCardio = swapMovementExercise(
      [movement([set({ weight_kg: 60 })])],
      'press',
      treadmill,
      lastSession,
    );
    expect(toCardio[0].sets).toBe(lastSession);
  });

  it('keeps no note of the exercise it replaced', () => {
    const once = swapMovementExercise([movement([set({})])], 'press', pecDeck, [set({})]);
    const twice = swapMovementExercise(once, 'press', dumbbellBench, [set({})]);
    expect(twice[0].exercise).toBe(dumbbellBench);
    expect('swappedFrom' in once[0]).toBe(false);
    expect('swappedFrom' in twice[0]).toBe(false);
  });

  it('leaves the workout unchanged for an unknown movement', () => {
    const movements = [movement([set({})])];
    expect(swapMovementExercise(movements, 'missing', pecDeck, [])).toBe(movements);
  });
});

describe('the swap sheet', () => {
  it('groups same-muscle alternatives first, and offers cardio as one list', () => {
    const alternatives = rankSwapAlternatives(chestPress, [dumbbellBench, pecDeck, lateralRaise]);
    expect(
      swapAlternativeGroups(alternatives, false).map((group) => [
        group.label,
        group.items.map((item) => item.exercise.id),
      ]),
    ).toEqual([
      ['Same muscles', ['Dumbbell bench press']],
      ['Close match', ['Pec deck']],
    ]);
    expect(swapAlternativeGroups(rankSwapAlternatives(treadmill, [bike]), true)).toEqual([
      { label: 'Other cardio', items: [expect.objectContaining({ exercise: bike })] },
    ]);
  });

  it('says which muscles an alternative misses', () => {
    expect(missingSwapMuscles(chestPress, pecDeck)).toEqual(['Front delts', 'Triceps']);
  });

  it('makes new keys with the given maker', () => {
    let next = 0;
    const logged = set({ completed: true, reps: 8 });
    const swapped = swapMovementExercise(
      [movement([logged, set({ reps: 8 })])],
      'press',
      pecDeck,
      [set({ weight_kg: 50 })],
      undefined,
      () => `key-${++next}`,
    );
    // The row and its logged set keep their keys; the planned set is new.
    expect(swapped[0].key).toBe('press');
    expect(swapped[0].sets.map((item) => item.key)).toEqual([logged.key, 'key-1']);

    next = 0;
    const toCardio = swapMovementExercise(
      [movement([logged])],
      'press',
      treadmill,
      [],
      undefined,
      () => `key-${++next}`,
    );
    expect(toCardio[1].key).toBe('key-1');
  });
});
