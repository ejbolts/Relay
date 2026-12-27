import { describe, expect, it } from 'vitest';
import {
  activeSplitId,
  atPlannedMinimum,
  canAddSplitDayType,
  canPlanMore,
  hasSplitTemplate,
  legacySplitRoutine,
  movePlannedExercise,
  moveSplitDay,
  newRoutineMovement,
  nextSplitDayType,
  planFewer,
  planMore,
  routineFromTemplate,
  routineSaveError,
  scheduledSplit,
  splitChanged,
  splitDayContribution,
  splitDayExtraChoices,
  splitDayName,
  splitDaySummary,
  splitDayTotal,
  splitDayTypes,
  splitEditorStart,
  splitLostExercisesError,
  splitOpensInUse,
  splitPreviewDayLabel,
  splitSavedMessage,
  splitSaveSchedule,
  splitsActiveFirst,
  splitTypeNameError,
  swapPlannedExercise,
  typeLostExercisesError,
  withSplitDayExtraType,
  withSplitDayType,
  withSplitProgress,
  cardioBarWidth,
  MAX_SET_PIPS,
  splitSetPips,
} from './splitEditing';
import { CARDIO_ROW, splitVolumeRows } from './splitTargets';
import { SPLIT_TEMPLATES } from './trainingSplit';
import type { Exercise, Routine, RoutineDay, TrainingSplit } from './types';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

const exercise = (patch: Partial<Exercise> = {}): Exercise => ({
  id: 'bench',
  name: 'Bench press',
  category: 'push',
  kind: 'strength',
  muscle_group: 'Chest',
  equipment: null,
  is_custom: false,
  is_favorite: false,
  muscle_contributions: [],
  ...patch,
});
const run = exercise({ id: 'run', name: 'Run', kind: 'cardio', category: 'cardio' });
const type = (id: string) => DEFAULT_WORKOUT_TYPES.find((item) => item.id === id)!;
const day = (typeId: string | null, movements = [newRoutineMovement(exercise())]): RoutineDay => ({
  workout_type_id: typeId,
  workout_type: typeId ? type(typeId) : null,
  movements: typeId ? movements : [],
});
const routine = (patch: Partial<Routine> = {}): Routine => ({
  id: 'r1',
  name: 'Push / Pull',
  shared: false,
  days: [day('push'), day(null)],
  ...patch,
});

describe('split days', () => {
  it('summarises a day as the web lists it', () => {
    expect(splitDaySummary(day(null))).toBe('Rest');
    expect(splitDaySummary(day('push', []))).toBe('No exercises');
    expect(
      splitDaySummary(day('push', [newRoutineMovement(exercise()), newRoutineMovement(run)])),
    ).toBe('2 exercises · 3 sets · 30 min');
    expect(splitDayTotal(day('push'))).toBe('3 sets');
    expect(splitDayTotal(day(null))).toBe('');
  });

  it('says what a day adds to the selected volume row', () => {
    const push = day('push', [newRoutineMovement(exercise()), newRoutineMovement(run)]);
    expect(splitDayContribution(push, 'Chest')).toBe('+3 sets');
    expect(splitDayContribution(push, CARDIO_ROW)).toBe('30 min');
    expect(splitDayContribution(push, 'Back')).toBeNull();
    expect(splitDayContribution(day(null), 'Chest')).toBeNull();
  });

  it('moves days and clears exercises from a rest day', () => {
    const days = [day('push'), day(null), day('pull')];
    expect(moveSplitDay(days, 2, -1).map((item) => item.workout_type_id)).toEqual([
      'push',
      'pull',
      null,
    ]);
    expect(withSplitDayType(days[0], null)).toMatchObject({ workout_type_id: null, movements: [] });
    expect(withSplitDayType(days[0], type('pull')).movements).toHaveLength(1);
  });
});

describe('planned exercises', () => {
  it('steps sets and cardio minutes, removing at the minimum', () => {
    const bench = newRoutineMovement(exercise());
    expect(planMore(bench).sets).toHaveLength(4);
    expect(planFewer(bench)!.sets).toHaveLength(2);
    expect(planFewer({ ...bench, sets: bench.sets.slice(0, 1) })).toBeNull();
    const cardio = newRoutineMovement(run);
    expect(planMore(cardio).sets[0].duration_seconds).toBe(35 * 60);
    expect(planFewer(cardio)!.sets[0].duration_seconds).toBe(25 * 60);
    expect(
      atPlannedMinimum({ ...cardio, sets: [{ ...cardio.sets[0], duration_seconds: 300 }] }),
    ).toBe(true);
    expect(canPlanMore({ ...bench, sets: Array(50).fill(bench.sets[0]) })).toBe(false);
  });

  it('moves an exercise one place earlier or later, staying put at either end', () => {
    const plan = ['bench', 'dip', 'fly'].map((id) => newRoutineMovement(exercise({ id })));
    const ids = (movements: typeof plan) => movements.map((item) => item.exercise_id);
    expect(ids(movePlannedExercise(plan, 2, -1))).toEqual(['bench', 'fly', 'dip']);
    expect(ids(movePlannedExercise(plan, 0, 1))).toEqual(['dip', 'bench', 'fly']);
    expect(movePlannedExercise(plan, 0, -1)).toBe(plan);
    expect(movePlannedExercise(plan, 2, 1)).toBe(plan);
  });

  it('keeps sets when swapping to the same kind of exercise only', () => {
    const bench = { ...newRoutineMovement(exercise()), rep_range: { min: 8, max: 12 } };
    expect(swapPlannedExercise(bench, exercise({ id: 'dip' })).sets).toHaveLength(3);
    const swapped = swapPlannedExercise(bench, run);
    expect(swapped.sets).toHaveLength(1);
    expect(swapped.rep_range).toBeNull();
  });
});

describe('saving a split', () => {
  it('checks the name, workout days, weights and removed types in order', () => {
    const types = DEFAULT_WORKOUT_TYPES;
    expect(routineSaveError(routine({ name: ' ' }), types)).toBe('Enter a split name.');
    expect(routineSaveError(routine({ days: [day(null)] }), types)).toBe(
      'Include at least one workout day.',
    );
    expect(routineSaveError(routine({ shared: true, days: [day('push', [])] }), types)).toBeNull();
    const heavy = newRoutineMovement(exercise());
    heavy.sets[0] = { ...heavy.sets[0], weight_kg: 10001 };
    expect(routineSaveError(routine({ days: [day('push', [heavy])] }), types)).toBe(
      'Starting weights must be no more than 10,000 kg.',
    );
    const removed = types.map((item) => (item.id === 'push' ? { ...item, archived: true } : item));
    expect(routineSaveError(routine(), removed)).toBe(
      'Choose an active workout type for every workout day.',
    );
    expect(routineSaveError(routine(), types)).toBeNull();
  });

  it('counts only what would be saved as a change', () => {
    const before = routine();
    const edit = (change: (day: RoutineDay) => RoutineDay) =>
      splitChanged(before, { ...before, days: [change(before.days[0]), before.days[1]] });
    const planned = before.days[0].movements[0];
    expect(splitChanged(before, structuredClone(before))).toBe(false);
    expect(splitChanged(before, { ...before, name: 'Mine' })).toBe(true);
    // Saving trims the name, so spaces around it change nothing.
    expect(splitChanged(before, { ...before, name: ` ${before.name}  ` })).toBe(false);
    expect(splitChanged(before, { ...before, days: moveSplitDay(before.days, 0, 1) })).toBe(true);
    expect(edit((item) => ({ ...item, movements: [planMore(planned)] }))).toBe(true);
    expect(edit((item) => ({ ...item, movements: [] }))).toBe(true);
    expect(
      edit((item) => ({
        ...item,
        movements: [{ ...planned, rep_range: { min: 8, max: 12 } }],
      })),
    ).toBe(true);
    expect(edit((item) => withSplitDayType(item, type('pull')))).toBe(true);
    expect(edit((item) => withSplitDayExtraType(item, 0, type('cardio')))).toBe(true);
    // Doing something and undoing it leaves the split as it was, whatever else came along.
    expect(edit((item) => ({ ...item, movements: [planFewer(planMore(planned))!] }))).toBe(false);
    expect(
      edit((item) =>
        withSplitDayExtraType(withSplitDayExtraType(item, 0, type('cardio')), 0, null),
      ),
    ).toBe(false);
    expect(
      edit((item) =>
        withSplitDayType(withSplitDayType(item, type('pull')), { ...type('push'), color: '#000' }),
      ),
    ).toBe(false);
  });

  it('refuses a new type name that is already used, removed types included', () => {
    expect(splitTypeNameError(' push ', DEFAULT_WORKOUT_TYPES)).toMatch(/already exists/);
    expect(splitTypeNameError('Arms', DEFAULT_WORKOUT_TYPES)).toBeNull();
  });

  it('says where exercises are that left the library, merged ones not among them', () => {
    const plan = (...ids: string[]) => ids.map((id) => newRoutineMovement(exercise({ id })));
    const library = [exercise({ merged_from_ids: ['old bench'] }), run];
    const days = [day('push', plan('gone', 'old bench')), day(null), day('pull', plan('run', 'x'))];
    expect(splitLostExercisesError(days, library)).toBe(
      'No longer in your library: day 1, exercise 1; day 3, exercise 2. ' +
        'Choose another exercise there or remove it.',
    );
    expect(typeLostExercisesError(plan('bench', 'gone'), library)).toBe(
      'No longer in your library: exercise 2. Choose another exercise there or remove it.',
    );
    expect(splitLostExercisesError([day('push')], library)).toBeNull();
    // Not loaded yet, which says nothing about the exercises.
    expect(splitLostExercisesError(days, [])).toBeNull();
  });
});

describe('the split library', () => {
  it('starts templates once, and a custom split on the first active type', () => {
    const ppl = SPLIT_TEMPLATES.find((item) => item.id === 'ppl')!;
    const fromTemplate = routineFromTemplate('ppl', DEFAULT_WORKOUT_TYPES);
    expect(fromTemplate.days.map((item) => item.workout_type_id)).toEqual(ppl.types);
    expect(hasSplitTemplate([{ ...fromTemplate, id: 'saved' }], ppl)).toBe(true);
    expect(routineFromTemplate('fbeod', DEFAULT_WORKOUT_TYPES).name).toBe('Full body / Rest');
    const custom = routineFromTemplate(
      'custom',
      DEFAULT_WORKOUT_TYPES.map((item) => ({ ...item, archived: item.id === 'upper' })),
    );
    expect(custom).toMatchObject({ id: '', name: 'My split' });
    expect(custom.days.map((item) => item.workout_type_id)).toEqual(['lower']);
  });

  it('shows a split from before the library as one, and the active split first', () => {
    const split: TrainingSplit = {
      name: 'Old split',
      enabled: true,
      start_date: '2026-11-01',
      steps: [{ workout_type_id: 'upper' }, { workout_type_id: null }],
    };
    const legacy = legacySplitRoutine(split, DEFAULT_WORKOUT_TYPES)!;
    expect(legacy.id).toBe('current-split');
    expect(legacy.days[0].workout_type?.name).toBe('Upper body');
    expect(legacySplitRoutine({ ...split, routine_id: 'r1' }, DEFAULT_WORKOUT_TYPES)).toBeNull();
    expect(splitsActiveFirst([routine({ id: 'a' }), routine({ id: 'b' })], 'b')[0].id).toBe('b');
  });

  it('takes the server progress only for the schedule still shown', () => {
    const shown: TrainingSplit = {
      name: 'Split',
      enabled: true,
      start_date: '2026-11-01',
      routine_id: 'r1',
      steps: [],
    };
    const fresh = { ...shown, next_step: 2 };
    expect(withSplitProgress(shown, fresh)?.next_step).toBe(2);
    const from = { ...fresh, any_order_from: '2026-11-09' };
    expect(withSplitProgress(shown, from)?.any_order_from).toBe('2026-11-09');
    expect(withSplitProgress(shown, { ...fresh, start_date: '2026-11-02' })).toBe(shown);
  });

  it('labels preview days', () => {
    expect(splitPreviewDayLabel(DEFAULT_WORKOUT_TYPES, null)).toBe('Rest');
    expect(splitPreviewDayLabel(DEFAULT_WORKOUT_TYPES, undefined)).toBe('Not started');
    expect(splitPreviewDayLabel(DEFAULT_WORKOUT_TYPES, 'gone')).toBe('Removed type');
    expect(splitPreviewDayLabel(DEFAULT_WORKOUT_TYPES, 'pull')).toBe('Pull');
  });
});

describe('weekly volume rows', () => {
  it('compares planned sets and cardio with the goals', () => {
    const days = [
      day('push', [newRoutineMovement(exercise()), newRoutineMovement(run)]),
      day(null),
    ];
    const volume = splitVolumeRows(days, 10, { Chest: 6 }, 60);
    expect(volume.rows).toEqual([
      expect.objectContaining({ key: 'Chest', value: 10.5, goal: 6, status: 'met' }),
    ]);
    expect(volume.cardio).toMatchObject({ key: CARDIO_ROW, value: 105, goal: 60, status: 'met' });
    expect(volume).toMatchObject({ cycleDays: 2, goals: 2, met: 2 });
    expect(splitVolumeRows([day(null)], 10, undefined, null).cardio).toBeNull();
  });
});

describe('mixed split days', () => {
  const types = DEFAULT_WORKOUT_TYPES;
  const mixed = (...extras: string[]): RoutineDay => ({
    ...day('upper'),
    extra_workout_type_ids: extras,
  });

  it('names and colours every type of a mixed day', () => {
    expect(splitDayName(mixed('cardio'), types)).toBe('Upper body + Cardio');
    expect(splitDayName(mixed('gone'), types)).toBe('Upper body + Removed type');
    expect(splitDayName(day(null), types)).toBe('Rest');
    expect(splitDayTypes(mixed('cardio', 'gone'), types).map((item) => item.id)).toEqual([
      'upper',
      'cardio',
    ]);
    // A friend's type you don't have comes resolved from the server.
    const friend = { ...type('cardio'), id: 'friend-mobility', name: 'Mobility', is_custom: true };
    expect(
      splitDayName({ ...mixed('friend-mobility'), extra_workout_types: [friend] }, types),
    ).toBe('Upper body + Mobility');
    expect(splitPreviewDayLabel(types, 'upper', ['upper', 'cardio'])).toBe('Upper body + Cardio');
  });

  it('adds, changes and removes extra types without repeating one', () => {
    const start = day('upper');
    expect(canAddSplitDayType(start, types)).toBe(true);
    expect(canAddSplitDayType(day(null), types)).toBe(false);
    const added = withSplitDayExtraType(start, 0, nextSplitDayType(start, types));
    expect(added.extra_workout_type_ids).toEqual(['lower']);
    const changed = withSplitDayExtraType(added, 0, type('cardio'));
    expect(changed.extra_workout_type_ids).toEqual(['cardio']);
    expect(splitDayExtraChoices(changed, 0, types).map((item) => item.id)).not.toContain('upper');
    expect(splitDayExtraChoices(changed, 0, types).map((item) => item.id)).toContain('cardio');
    expect(withSplitDayExtraType(changed, 0, null).extra_workout_type_ids).toEqual([]);
    const full = mixed('lower', 'push', 'cardio');
    expect(canAddSplitDayType(full, types)).toBe(false);
    // A main type the day already has as an extra moves up; Rest clears the extras.
    expect(withSplitDayType(mixed('cardio'), type('cardio')).extra_workout_type_ids).toEqual([]);
    expect(withSplitDayType(mixed('cardio'), null).extra_workout_type_ids).toEqual([]);
  });

  it('keeps extras in saved and legacy splits, and refuses removed ones', () => {
    const saved = routine({ days: [mixed('cardio'), day(null)] });
    expect(
      scheduledSplit(saved, { start_date: '2026-11-01', enabled: true, progression: 'workouts' })
        .steps[0],
    ).toEqual({ workout_type_id: 'upper', extra_workout_type_ids: ['cardio'] });
    const legacy = legacySplitRoutine(
      {
        name: 'Old',
        enabled: true,
        start_date: '2026-11-01',
        steps: [{ workout_type_id: 'upper', extra_workout_type_ids: ['cardio'] }],
      },
      types,
    );
    expect(legacy?.days[0].extra_workout_type_ids).toEqual(['cardio']);
    expect(routineSaveError(routine({ days: [mixed('gone')] }), types)).toBe(
      'Choose an active workout type for every workout day.',
    );
    expect(
      hasSplitTemplate(
        [routine({ days: [mixed('cardio'), day('lower'), day(null)] })],
        SPLIT_TEMPLATES[0],
      ),
    ).toBe(false);
  });
});

describe('saving and using a split in one step', () => {
  const inUse = { enabled: true, routine_id: 'a', start_date: '2026-10-05', steps: [], name: 'A' };

  it('opens a first split ready to use, and never replaces the one in use unasked', () => {
    expect(splitOpensInUse({ id: '' }, undefined, null)).toBe(true);
    expect(splitOpensInUse({ id: '' }, undefined, 'a')).toBe(false);
    expect(splitOpensInUse({ id: 'b' }, undefined, 'a', true)).toBe(false);
    expect(splitOpensInUse({ id: 'b' }, undefined, null)).toBe(false);
    // The setup guide is there to start the split it works on.
    expect(splitOpensInUse({ id: 'b' }, undefined, null, true)).toBe(true);
    expect(splitOpensInUse({ id: 'a' }, inUse, 'a')).toBe(true);
    expect(splitOpensInUse({ id: 'a' }, { enabled: false }, null)).toBe(false);
  });

  it('sends a schedule only for a split that is, or was, in use', () => {
    expect(splitSaveSchedule(false, '2026-10-12', undefined)).toBeUndefined();
    expect(splitSaveSchedule(true, '2026-10-12', undefined)).toEqual({
      start_date: '2026-10-12',
      enabled: true,
      progression: 'workouts',
    });
    expect(splitSaveSchedule(false, '2026-10-05', { ...inUse, progression: 'calendar' })).toEqual({
      start_date: '2026-10-05',
      enabled: false,
      progression: 'calendar',
    });
  });

  it('keeps the start of the split in use and starts others today', () => {
    expect(splitEditorStart(inUse, '2026-10-12')).toBe('2026-10-05');
    expect(splitEditorStart({ ...inUse, enabled: false }, '2026-10-12')).toBe('2026-10-12');
    expect(splitEditorStart(undefined, '2026-10-12')).toBe('2026-10-12');
    expect(splitSavedMessage('A', true)).toBe('Split saved. Now using A.');
    expect(splitSavedMessage('A', false)).toBe('Split saved.');
  });

  it('knows the split in use, including one from before the library', () => {
    expect(activeSplitId(inUse)).toBe('a');
    expect(activeSplitId({ ...inUse, routine_id: null })).toBe('current-split');
    expect(activeSplitId({ ...inUse, enabled: false })).toBeNull();
    expect(activeSplitId(null)).toBeNull();
  });
});

describe('split cycle drawing', () => {
  it('draws a block per set up to the cap, then counts the rest', () => {
    expect(splitSetPips(3)).toEqual({ shown: 3, more: 0 });
    expect(splitSetPips(MAX_SET_PIPS)).toEqual({ shown: 10, more: 0 });
    expect(splitSetPips(12)).toEqual({ shown: 10, more: 2 });
  });

  it('sizes a cardio bar by its minutes, within a floor and a cap', () => {
    expect(cardioBarWidth(0)).toBe(6);
    expect(cardioBarWidth(30)).toBe(18);
    expect(cardioBarWidth(500)).toBe(72);
  });
});
