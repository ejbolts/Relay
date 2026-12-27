import { describe, expect, it } from 'vitest';
import {
  ACTIVE_WORKOUT_DRAFT_KEY,
  clearActiveWorkoutDraft,
  isExpiredEmptyWorkoutDraft,
  readActiveWorkoutDraft,
  savedWorkoutMatchesOldDraft,
  writeActiveWorkoutDraft,
} from './workoutDraft';
import type { ActiveWorkoutDraft, DraftStorage } from './workoutDraft';
import { finishedAndSaved } from './sharedWorkoutTestServer';
import type {
  Exercise,
  ExerciseKind,
  MachinePhoto,
  TrackedSet,
  TrackedWorkout,
  WorkoutType,
} from './types';

class MemoryStorage implements DraftStorage {
  values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }

  removeItem(key: string) {
    this.values.delete(key);
  }
}

const draft: ActiveWorkoutDraft = {
  version: 1,
  startedAt: Date.UTC(2026, 7, 1, 9),
  updatedAt: Date.UTC(2026, 7, 1, 9, 30),
  lastActiveAt: Date.UTC(2026, 7, 1, 9, 25),
  name: 'Push workout',
  workoutDate: '2026-08-01',
  category: 'push',
  notes: 'Strong session',
  movements: [
    {
      key: 'movement-1',
      exerciseId: 'bench',
      notes: 'Pause reps',
      machinePhotoIds: ['photo-1'],
      supersetKey: null,
      isComplete: true,
      sets: [
        {
          key: 'set-1',
          reps: 5,
          weight_kg: 100,
          rpe: 8,
          rest_seconds: 180,
          duration_seconds: null,
          distance_km: null,
          incline_percent: null,
          speed_kph: null,
          notes: null,
          completed: true,
        },
      ],
    },
  ],
};

describe('empty workout expiration', () => {
  const finishAt = draft.startedAt + 3 * 60 * 60 * 1000;
  const empty = { ...draft, movements: [], notes: '', inactiveFinishAt: finishAt };

  it('expires an empty draft at its deadline, including after several days away', () => {
    expect(isExpiredEmptyWorkoutDraft(empty, finishAt - 1)).toBe(false);
    expect(isExpiredEmptyWorkoutDraft(empty, finishAt)).toBe(true);
    expect(isExpiredEmptyWorkoutDraft(empty, draft.startedAt + 72 * 60 * 60 * 1000)).toBe(true);
  });

  it('expires exercises that only hold untouched suggestions or blank sets', () => {
    const suggestion = { ...draft.movements[0].sets[0], completed: false, fromPrevious: true };
    const blank = { ...suggestion, reps: null, weight_kg: null, fromPrevious: false };
    const planned = {
      ...empty,
      movements: [{ ...draft.movements[0], notes: ' ', sets: [suggestion, blank] }],
    };
    expect(isExpiredEmptyWorkoutDraft(planned, finishAt - 1)).toBe(false);
    expect(isExpiredEmptyWorkoutDraft(planned, finishAt)).toBe(true);
    for (const logged of [
      { ...suggestion, completed: true },
      { ...suggestion, fromPrevious: false },
      { ...blank, duration_seconds: 600 },
    ]) {
      const movements = [{ ...planned.movements[0], sets: [suggestion, logged] }];
      expect(isExpiredEmptyWorkoutDraft({ ...planned, movements }, finishAt)).toBe(false);
    }
    const noted = [{ ...planned.movements[0], notes: 'Seat at 4' }];
    expect(isExpiredEmptyWorkoutDraft({ ...planned, movements: noted }, finishAt)).toBe(false);
    const setNoted = [
      { ...planned.movements[0], sets: [{ ...suggestion, notes: 'Try pause reps' }] },
    ];
    expect(isExpiredEmptyWorkoutDraft({ ...planned, movements: setNoted }, finishAt)).toBe(false);
  });

  it('respects an extended activity deadline', () => {
    const extended = { ...empty, inactiveFinishAt: finishAt + 10 * 60 * 1000 };
    expect(isExpiredEmptyWorkoutDraft(extended, finishAt)).toBe(false);
    expect(isExpiredEmptyWorkoutDraft(extended, extended.inactiveFinishAt)).toBe(true);
  });

  it('expires older empty drafts without a stored deadline after three hours', () => {
    const legacy = { ...empty, inactiveFinishAt: undefined };
    expect(isExpiredEmptyWorkoutDraft(legacy, finishAt - 1)).toBe(false);
    expect(isExpiredEmptyWorkoutDraft(legacy, finishAt)).toBe(true);
  });

  it.each<Partial<ActiveWorkoutDraft>>([
    { notes: 'Keep my workout notes' },
    { movements: draft.movements },
    { movements: [{ ...draft.movements[0], sets: [] }] },
    { pausedAt: draft.updatedAt },
    { resumingWorkoutId: 'saved-workout' },
    {
      pendingSave: {
        userId: 'sample-owner',
        finishedAt: finishAt,
        workoutId: null,
        payload: {
          name: draft.name,
          workout_date: draft.workoutDate,
          category: draft.category,
          notes: null,
          duration_minutes: 180,
          start_time: null,
          end_time: null,
          movements: [],
        },
      },
    },
  ])('preserves entered data and recovery state: %j', (overrides) => {
    expect(isExpiredEmptyWorkoutDraft({ ...empty, ...overrides }, finishAt)).toBe(false);
  });
});

describe('active workout draft persistence', () => {
  it('keeps the high-rep preference with its draft and rejects malformed preferences', () => {
    const storage = new MemoryStorage();
    for (const skipHighRepWarning of [undefined, false, true]) {
      const value = { ...draft, skipHighRepWarning };
      writeActiveWorkoutDraft(value, storage);
      expect(readActiveWorkoutDraft(storage)?.skipHighRepWarning).toBe(skipHighRepWarning);
    }
    storage.setItem(
      ACTIVE_WORKOUT_DRAFT_KEY,
      JSON.stringify({ ...draft, skipHighRepWarning: 'false' }),
    );
    expect(readActiveWorkoutDraft(storage)).toBeNull();
  });

  it('round-trips an immutable completion and rejects a missing target or mismatched session', () => {
    const storage = new MemoryStorage();
    const sessionId = 'c911075b-8eb3-48b0-8790-f535d579fa52';
    const completed: ActiveWorkoutDraft = {
      ...draft,
      clientSessionId: sessionId,
      pendingSave: {
        userId: 'sample-owner',
        finishedAt: draft.updatedAt,
        workoutId: null,
        payload: {
          client_session_id: sessionId,
          name: draft.name,
          workout_date: draft.workoutDate,
          category: draft.category,
          notes: draft.notes,
          duration_minutes: 30,
          start_time: null,
          end_time: null,
          movements: draft.movements.map((movement) => ({
            exercise_id: movement.exerciseId,
            notes: movement.notes,
            machine_photo_ids: movement.machinePhotoIds,
            sets: movement.sets,
          })),
        },
      },
    };
    expect(writeActiveWorkoutDraft(completed, storage)).toBe(true);
    expect(readActiveWorkoutDraft(storage)).toEqual(completed);
    // A live workout's completion carries its clock times, both or neither.
    const timed = {
      ...completed,
      pendingSave: {
        ...completed.pendingSave!,
        payload: { ...completed.pendingSave!.payload, start_time: '16:15', end_time: '16:45' },
      },
    };
    expect(writeActiveWorkoutDraft(timed, storage)).toBe(true);
    expect(readActiveWorkoutDraft(storage)).toEqual(timed);
    for (const invalid of [
      {
        ...completed.pendingSave,
        payload: { ...completed.pendingSave!.payload, start_time: '16:15', end_time: null },
      },
      {
        ...completed.pendingSave,
        payload: { ...completed.pendingSave!.payload, start_time: 'soon', end_time: '16:45' },
      },
      { ...completed.pendingSave, workoutId: undefined },
      {
        ...completed.pendingSave,
        payload: { ...completed.pendingSave!.payload, client_session_id: 'different' },
      },
      {
        ...completed.pendingSave,
        payload: { ...completed.pendingSave!.payload, duration_minutes: null },
      },
    ]) {
      const raw = JSON.stringify({ ...completed, pendingSave: invalid });
      storage.setItem(ACTIVE_WORKOUT_DRAFT_KEY, raw);
      expect(readActiveWorkoutDraft(storage)).toBeNull();
      expect(storage.getItem(ACTIVE_WORKOUT_DRAFT_KEY)).toBe(raw);
    }
  });

  it('keeps what an exercise is made from, and never refuses a draft over it', () => {
    const storage = new MemoryStorage();
    const [movement] = draft.movements;
    const exercise = {
      id: 'bench',
      name: 'Bench press',
      category: 'push',
      kind: 'strength',
      muscle_group: 'Chest',
      equipment: 'Barbell',
      muscle_set_credits: [{ muscle_name: 'Chest', sets: 1 }],
    } as const;
    for (const stored of [undefined, exercise, null, 'Bench press', { id: 7 }]) {
      const value = { ...draft, movements: [{ ...movement, exercise: stored }] };
      writeActiveWorkoutDraft(value as ActiveWorkoutDraft, storage);
      expect(readActiveWorkoutDraft(storage)).toEqual(value);
    }
  });

  it('preserves custom machine settings and rejects malformed settings', () => {
    const storage = new MemoryStorage();
    const withSettings = structuredClone(draft);
    withSettings.movements[0].machineSettings = [{ name: 'Pad', value: 'B' }];
    writeActiveWorkoutDraft(withSettings, storage);
    expect(readActiveWorkoutDraft(storage)?.movements[0].machineSettings).toEqual([
      { name: 'Pad', value: 'B' },
    ]);
    const malformed = JSON.parse(storage.getItem(ACTIVE_WORKOUT_DRAFT_KEY)!);
    malformed.movements[0].machineSettings = [{ name: 'Pad', value: 5 }];
    storage.setItem(ACTIVE_WORKOUT_DRAFT_KEY, JSON.stringify(malformed));
    expect(readActiveWorkoutDraft(storage)).toBeNull();
  });
  it('restores the explicit custom type and rejects a malformed type identifier', () => {
    const storage = new MemoryStorage();
    const custom = {
      ...draft,
      category: 'other' as const,
      workoutTypeId: 'type-arms',
      workoutTypeExplicit: true,
    };
    expect(writeActiveWorkoutDraft(custom, storage)).toBe(true);
    expect(readActiveWorkoutDraft(storage)).toEqual(custom);
    storage.setItem(ACTIVE_WORKOUT_DRAFT_KEY, JSON.stringify({ ...custom, workoutTypeId: {} }));
    expect(readActiveWorkoutDraft(storage)).toBeNull();
  });
  it('recognizes an old draft after its matching completed sets are saved', () => {
    const stored = {
      ...draft,
      startedAt: Date.UTC(2026, 7, 23),
      workoutDate: '2026-08-23',
      movements: [
        {
          ...draft.movements[0],
          sets: [
            { ...draft.movements[0].sets[0], reps: 10, weight_kg: 69, warmup: true },
            {
              ...draft.movements[0].sets[0],
              key: 'set-2',
              reps: 5,
              weight_kg: 86,
              completed: false,
            },
            { ...draft.movements[0].sets[0], key: 'set-3', reps: 9, weight_kg: 96 },
          ],
        },
      ],
    };
    const trackedSet = (
      item: (typeof stored.movements)[0]['sets'][number],
      id: string,
      order_index: number,
    ): TrackedSet => ({
      ...item,
      id,
      order_index,
      incline_percent: item.incline_percent ?? null,
      speed_kph: item.speed_kph ?? null,
      bodyweight_kg: item.bodyweight_kg ?? null,
      percentile: item.percentile ?? null,
      warmup: item.warmup ?? false,
      set_type: item.set_type ?? 'normal',
      failed: item.failed ?? false,
      target_reps: item.target_reps ?? null,
    });
    const saved: TrackedWorkout = {
      id: 'saved',
      name: 'Push workout',
      workout_date: '2026-08-23',
      category: 'push',
      notes: 'Strong session',
      duration_minutes: 72,
      start_time: null,
      end_time: null,
      is_sample: false,
      created_at: '',
      updated_at: '',
      movements: [
        {
          id: 'movement',
          order_index: 0,
          notes: 'Pause reps',
          exercise: {
            id: 'bench',
            name: 'Bench',
            category: 'push',
            kind: 'strength',
            muscle_group: 'Chest',
            equipment: null,
            is_custom: true,
            is_favorite: false,
            muscle_contributions: [],
          },
          machine_photos: [{ id: 'photo-1' } as MachinePhoto],
          superset_group_id: null,
          superset_name: null,
          sets: [
            trackedSet(stored.movements[0].sets[0], 'one', 0),
            trackedSet(stored.movements[0].sets[1], 'two', 1),
            trackedSet(stored.movements[0].sets[2], 'three', 2),
          ],
        },
      ],
    };
    expect(savedWorkoutMatchesOldDraft(stored, saved, Date.UTC(2026, 8, 12))).toBe(true);
    const clientSessionId = '925d14de-9bfe-4d59-a081-4eaab99b714a';
    const identifiedDraft = { ...stored, clientSessionId, name: '' };
    const identifiedSaved = { ...saved, client_session_id: clientSessionId };
    // Exact save identity reconciles a lost response immediately, including auto-named sessions.
    expect(
      savedWorkoutMatchesOldDraft(identifiedDraft, identifiedSaved, stored.startedAt + 60_000),
    ).toBe(true);
    // Another device saved it without something entered here, or with a set removed here.
    const [movement] = stored.movements;
    const [first, second, third] = movement.sets;
    const withSets = (sets: typeof movement.sets) => [{ ...movement, sets }];
    const different: Partial<ActiveWorkoutDraft>[] = [
      { movements: withSets([first, second, third, { ...third, key: 'set-4' }]) },
      { movements: withSets([first, second, { ...third, reps: 10 }]) },
      { movements: withSets([first, { ...second, completed: true }, third]) },
      { movements: withSets([first, second, third, { ...third, reps: 12, completed: false }]) },
      { movements: withSets([first, second, { ...third, notes: 'Easy' }]) },
      { movements: withSets([first, second, { ...third, partial_reps: 2 }]) },
      { movements: withSets([first, second]) },
      { movements: [...stored.movements, { ...movement, exerciseId: 'row' }] },
      { movements: [{ ...movement, notes: 'Slow' }] },
      { notes: 'Felt great' },
    ];
    for (const change of different)
      expect(
        savedWorkoutMatchesOldDraft({ ...identifiedDraft, ...change }, identifiedSaved),
        JSON.stringify(change),
      ).toBe(false);
    // Suggested sets nobody entered are nothing to lose.
    const suggested = { ...third, key: 'set-4', completed: false, fromPrevious: true };
    expect(
      savedWorkoutMatchesOldDraft(
        { ...identifiedDraft, movements: withSets([first, second, third, suggested]) },
        identifiedSaved,
      ),
    ).toBe(true);
    expect(
      savedWorkoutMatchesOldDraft(
        { ...identifiedDraft, resumingWorkoutId: saved.id },
        identifiedSaved,
        stored.startedAt + 60_000,
      ),
    ).toBe(false);
    expect(savedWorkoutMatchesOldDraft(identifiedDraft, saved, stored.startedAt + 60_000)).toBe(
      false,
    );
    expect(
      savedWorkoutMatchesOldDraft(
        { ...stored, workoutTypeId: 'arms' },
        saved,
        Date.UTC(2026, 8, 12),
      ),
    ).toBe(false);
    expect(
      savedWorkoutMatchesOldDraft(
        { ...stored, workoutTypeId: 'arms' },
        { ...saved, workout_type_id: 'arms' },
        Date.UTC(2026, 8, 12),
      ),
    ).toBe(true);
    expect(
      savedWorkoutMatchesOldDraft(
        { ...stored, resumingWorkoutId: saved.id, previousDurationMinutes: 72 },
        saved,
        Date.UTC(2026, 8, 12),
      ),
    ).toBe(false);
    expect(savedWorkoutMatchesOldDraft(stored, saved, Date.UTC(2026, 7, 23, 1))).toBe(false);
    saved.movements[0].sets[2].reps = 8;
    expect(savedWorkoutMatchesOldDraft(stored, saved, Date.UTC(2026, 8, 12))).toBe(false);
  });
  it('clears every draft that is saved as it is, whatever finishing makes of it', () => {
    const exerciseOf = (id: string) =>
      ({ id, name: id, category: id === 'row' ? 'pull' : 'push', kind: kinds[id] }) as Exercise;
    const kinds: Record<string, ExerciseKind> = {
      bench: 'strength',
      row: 'strength',
      run: 'cardio',
    };
    const empty = { reps: null, weight_kg: null, rpe: null, notes: null, completed: true };
    const sets = [
      { ...empty, reps: 5, weight_kg: 100 / 2.2046226218 },
      { ...empty, partial_reps: 4, weight_kg: 60 },
      { ...empty, assisted_reps: 2, reps: 0 },
      { ...empty, partial_reps: 3, completed: false },
      { ...empty, reps: 8, completed: false },
      { ...empty, weight_kg: 40 },
      empty,
      { ...empty, reps: 8, completed: false, fromPrevious: true },
      { ...empty, reps: 8, completed: false, fromPrevious: true, notes: ' Slow ' },
      { ...empty, duration_seconds: 600, incline_percent: 1.5, warmup: true, notes: '  ' },
      { ...empty, reps: 3, set_type: 'drop' as const, failed: true },
    ];
    const names = ['', ' Push day ', 'Push workout', 'Run + Cardio', 'Cardio', 'x'.repeat(200)];
    const arms = { id: 'arms', name: 'Arms', is_custom: true } as WorkoutType;
    const orders = [['bench'], ['run'], ['bench', 'run'], ['run', 'bench', 'row', 'run']];
    let checked = 0;
    for (const name of names)
      for (const exercises of orders)
        for (const type of [undefined, arms])
          for (const workoutTypeExplicit of [false, true])
            for (const inactive of [false, true]) {
              const typed = {
                ...{ ...draft, name, workoutTypeExplicit, clientSessionId: 'one', notes: ' Good ' },
                ...(type && { category: 'other' as const, workoutTypeId: type.id }),
                movements: exercises.map((exerciseId, at) => ({
                  ...{
                    ...draft.movements[0],
                    key: `${at}`,
                    exerciseId,
                    notes: ' ',
                    supersetKey: 'a',
                    machineSettings: [{ name: ' Seat ', value: '4 ' }],
                  },
                  sets: sets.map((item, index) => ({ ...item, key: `${at}-${index}` })),
                })),
              } as ActiveWorkoutDraft;
              const saved = finishedAndSaved(typed, exerciseOf, { type, inactive })!;
              expect(savedWorkoutMatchesOldDraft(typed, saved), `${name}: ${saved.name}`).toBe(
                true,
              );
              checked += 1;
            }
    expect(checked).toBe(192);
  });
  describe('machines, type and date of a workout another device finished', () => {
    const exerciseOf = (id: string) => ({ id, category: 'push', kind: 'strength' }) as Exercise;
    const seat = [{ name: 'Seat', value: '4' }];
    const [row] = draft.movements;
    const [first] = row.sets;
    const second = { ...first, key: 'set-2', reps: 6 };
    /** The workout with two sets, on the machines pinned to the exercise and named by the sets. */
    const workout = (
      machinePhotoIds: string[],
      machines: (string | null)[] = [null, null],
      fields: Partial<ActiveWorkoutDraft> = {},
      machineSettings = seat,
    ): ActiveWorkoutDraft => ({
      ...draft,
      clientSessionId: 'one',
      ...fields,
      movements: [
        {
          ...row,
          machinePhotoIds,
          machineSettings,
          sets: [first, second].map((item, at) => ({ ...item, machine_photo_id: machines[at] })),
        },
      ],
    });
    const isSaved = (mine: ActiveWorkoutDraft, finished: ActiveWorkoutDraft) =>
      savedWorkoutMatchesOldDraft(mine, finishedAndSaved(finished, exerciseOf)!);
    /** As a server from before sets named their machine answers. */
    const onExerciseOnly = (finished: ActiveWorkoutDraft) => {
      const saved = finishedAndSaved(finished, exerciseOf)!;
      saved.movements[0].sets.forEach((item) => (item.machine_photo_id = null));
      return saved;
    };

    it('keeps the draft when a machine recorded here is missing or another one there', () => {
      const onPress = workout(['press'], ['press', 'press']);
      expect(isSaved(onPress, workout([]))).toBe(false);
      expect(isSaved(workout(['press']), workout([]))).toBe(false);
      expect(isSaved(onPress, workout(['smith'], ['smith', 'smith']))).toBe(false);
      // One set on another of the exercise's machines.
      const both = ['press', 'smith'];
      expect(isSaved(workout(both, both), workout(both, ['press', 'press']))).toBe(false);
      expect(isSaved(workout(both, both), workout(['press']))).toBe(false);
    });

    it('keeps the draft when a machine setting noted here is missing or another one there', () => {
      const mine = workout(['press']);
      const others = [[], [{ name: 'Seat', value: '5' }], [{ name: 'Pad', value: '4' }]];
      for (const settings of others)
        expect(isSaved(mine, workout(['press'], [null, null], {}, settings))).toBe(false);
    });

    it('keeps the draft when its date or the type chosen here was not saved', () => {
      const day = { workoutDate: '2026-07-31' };
      expect(isSaved(workout([], [null, null], day), workout([]))).toBe(false);
      const chosen = { category: 'upper' as const, workoutTypeExplicit: true };
      expect(isSaved(workout([], [null, null], chosen), workout([]))).toBe(false);
      const arms = { category: 'other' as const, workoutTypeId: 'arms' };
      expect(isSaved(workout([], [null, null], arms), workout([]))).toBe(false);
    });

    it('takes the same machine as the same, however it was recorded', () => {
      const onExercise = workout(['press']);
      const onSets = workout(['press'], ['press', 'press']);
      expect(isSaved(onExercise, onSets)).toBe(true);
      expect(isSaved(onSets, onExercise)).toBe(true);
      expect(savedWorkoutMatchesOldDraft(onSets, onExerciseOnly(onExercise))).toBe(true);
      expect(savedWorkoutMatchesOldDraft(onExercise, onExerciseOnly(onExercise))).toBe(true);
      // Pinned as well, but no set was done on it.
      expect(isSaved(workout(['press', 'smith'], ['press', 'press']), onExercise)).toBe(true);
      // Merged into another machine after this device last heard of it.
      const saved = finishedAndSaved(workout(['smith']), exerciseOf)!;
      expect(savedWorkoutMatchesOldDraft(onSets, saved)).toBe(false);
      saved.movements[0].machine_photos = [
        { id: 'smith', images: [{ id: 'smith' }, { id: 'press' }] } as MachinePhoto,
      ];
      expect(savedWorkoutMatchesOldDraft(onSets, saved)).toBe(true);
    });

    it('lets the draft go when the other device only recorded more', () => {
      const none = workout([], [null, null], {}, []);
      expect(isSaved(none, workout(['press']))).toBe(true);
      const more = [...seat, { name: 'Pad', value: '3' }];
      expect(isSaved(workout(['press']), workout(['press'], [null, null], {}, more))).toBe(true);
    });

    it('lets the draft go when only what Relay fills in by itself differs', () => {
      const mine = workout(['press']);
      const [movement] = mine.movements;
      const filled = { rest_seconds: 90, bodyweight_kg: 81, percentile: 40, target_reps: 8 };
      const changes: Partial<ActiveWorkoutDraft>[] = [
        { category: 'upper' },
        { category: 'cardio', workoutTypeExplicit: true },
        { durationOverrideMinutes: 72, pausedMs: 60_000, skipHighRepWarning: true },
        {
          movements: [
            {
              ...movement,
              isComplete: false,
              repRange: { min: 5, max: 8 },
              sets: movement.sets.map((item) => ({ ...item, ...filled })),
            },
          ],
        },
        // A machine and settings on an exercise without a set.
        {
          movements: [
            movement,
            {
              ...movement,
              key: 'dip',
              exerciseId: 'dip',
              notes: '',
              sets: [{ ...first, completed: false, fromPrevious: true, machine_photo_id: 'dips' }],
            },
          ],
        },
        { movements: [{ ...movement, machineSettings: undefined }] },
      ];
      for (const change of changes)
        expect(isSaved({ ...mine, ...change }, mine), JSON.stringify(change)).toBe(true);
      // Only a note on the exercise: its machine was pinned by Relay, no set was done on it.
      const planned = { ...movement, key: 'dip', exerciseId: 'dip', notes: 'Skipped' };
      planned.sets = [{ ...first, completed: false, fromPrevious: true }];
      const noted = { ...mine, movements: [movement, planned] };
      const plain = [movement, { ...planned, machinePhotoIds: [], machineSettings: [] }];
      expect(isSaved(noted, { ...mine, movements: plain })).toBe(true);
    });
  });
  it('keeps a draft whose typed name was not saved, but not one with only a suggested name', () => {
    const exerciseOf = (id: string) => ({ id, category: 'push', kind: 'strength' }) as Exercise;
    const mine = { ...draft, clientSessionId: 'one' };
    const saved = finishedAndSaved({ ...mine, name: 'Push day' }, exerciseOf)!;
    expect(savedWorkoutMatchesOldDraft(mine, saved)).toBe(true);
    expect(savedWorkoutMatchesOldDraft({ ...mine, name: 'Heavy day' }, saved)).toBe(false);
  });
  it('preserves a corrected duration when an old active workout is reopened', () => {
    const storage = new MemoryStorage();
    writeActiveWorkoutDraft({ ...draft, durationOverrideMinutes: 72 }, storage);
    expect(readActiveWorkoutDraft(storage)?.durationOverrideMinutes).toBe(72);
    expect(readActiveWorkoutDraft(storage)?.movements).toEqual(draft.movements);
    writeActiveWorkoutDraft({ ...draft, durationOverrideMinutes: 28_740 }, storage);
    expect(readActiveWorkoutDraft(storage)).toBeNull();
  });
  it('round-trips and clears a workout draft', () => {
    const storage = new MemoryStorage();

    expect(writeActiveWorkoutDraft(draft, storage)).toBe(true);
    expect(readActiveWorkoutDraft(storage)).toEqual(draft);

    clearActiveWorkoutDraft(storage);
    expect(readActiveWorkoutDraft(storage)).toBeNull();
  });

  it('keeps what each set was suggested, and still opens drafts without it or with junk in it', () => {
    const [movement] = draft.movements;
    const [set] = movement.sets;
    const withSuggestion = (suggested: unknown) =>
      ({
        ...draft,
        movements: [{ ...movement, sets: [{ ...set, suggested }] }],
      }) as ActiveWorkoutDraft;
    const storage = new MemoryStorage();
    writeActiveWorkoutDraft(withSuggestion({ weight_kg: 97.5, reps: 5 }), storage);
    expect(readActiveWorkoutDraft(storage)?.movements[0].sets[0].suggested).toEqual({
      weight_kg: 97.5,
      reps: 5,
    });
    for (const odd of [undefined, null, 'heavier', {}]) {
      writeActiveWorkoutDraft(withSuggestion(odd), storage);
      expect(readActiveWorkoutDraft(storage)?.movements[0].sets[0].weight_kg).toBe(100);
    }
  });

  it('keeps the saved workout identity and previous duration when a resumed session reloads', () => {
    const storage = new MemoryStorage();
    writeActiveWorkoutDraft(
      { ...draft, resumingWorkoutId: 'saved-workout', previousDurationMinutes: 45 },
      storage,
    );
    expect(readActiveWorkoutDraft(storage)).toMatchObject({
      resumingWorkoutId: 'saved-workout',
      previousDurationMinutes: 45,
      startedAt: draft.startedAt,
    });
  });

  it('keeps the revision a resumed workout was loaded from and rejects an invalid one', () => {
    const storage = new MemoryStorage();
    const resumed = { ...draft, resumingWorkoutId: 'saved-workout', previousDurationMinutes: 45 };
    writeActiveWorkoutDraft({ ...resumed, resumingWorkoutRevision: 4 }, storage);
    expect(readActiveWorkoutDraft(storage)?.resumingWorkoutRevision).toBe(4);
    // Drafts written before revisions existed stay readable.
    writeActiveWorkoutDraft(resumed, storage);
    expect(readActiveWorkoutDraft(storage)?.resumingWorkoutRevision).toBeUndefined();
    for (const resumingWorkoutRevision of [0, 1.5, Number.NaN]) {
      writeActiveWorkoutDraft({ ...resumed, resumingWorkoutRevision }, storage);
      expect(readActiveWorkoutDraft(storage)).toBeNull();
    }
  });

  it('persists the inactivity deadline and rejects one before the workout began', () => {
    const storage = new MemoryStorage();
    const inactiveFinishAt = draft.startedAt + 3 * 60 * 60 * 1000;

    writeActiveWorkoutDraft({ ...draft, inactiveFinishAt }, storage);
    expect(readActiveWorkoutDraft(storage)?.inactiveFinishAt).toBe(inactiveFinishAt);

    writeActiveWorkoutDraft({ ...draft, inactiveFinishAt: draft.startedAt - 1 }, storage);
    expect(readActiveWorkoutDraft(storage)).toBeNull();
  });

  it('keeps older drafts compatible and rejects activity before the workout began', () => {
    const storage = new MemoryStorage();
    const olderDraft = { ...draft };
    delete olderDraft.lastActiveAt;

    writeActiveWorkoutDraft(olderDraft, storage);
    expect(readActiveWorkoutDraft(storage)).toEqual(olderDraft);

    storage.setItem(
      ACTIVE_WORKOUT_DRAFT_KEY,
      JSON.stringify({ ...draft, lastActiveAt: draft.startedAt - 1 }),
    );
    expect(readActiveWorkoutDraft(storage)).toBeNull();
  });

  it('ignores corrupt or incompatible stored data', () => {
    const storage = new MemoryStorage();
    storage.setItem(ACTIVE_WORKOUT_DRAFT_KEY, '{not-json');
    expect(readActiveWorkoutDraft(storage)).toBeNull();

    storage.setItem(ACTIVE_WORKOUT_DRAFT_KEY, JSON.stringify({ ...draft, version: 2 }));
    expect(readActiveWorkoutDraft(storage)).toBeNull();
  });
});
