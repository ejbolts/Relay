// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  afterServerAnswer,
  dashboardWithChanges,
  dashboardWithoutDeleted,
  deletedSave,
  ON_ITS_WAY,
  readConfirmedSaves,
  withConfirmedSave,
  workoutsWithoutDeleted,
  writeConfirmedSaves,
  type ConfirmedSave,
} from './confirmedSaves';
import { LAST_USER_KEY } from './deviceAccount';
import type { FinishedWorkout } from './finishedWorkoutQueue';
import {
  clearOffline,
  replaceOfflineBackend,
  writeOffline,
  type OfflineBackend,
} from './offlineStore';
import type { DashboardData, TrackedWorkout } from './types';

const save = (id: string, changes: Partial<ConfirmedSave> = {}): ConfirmedSave => ({
  workout: { id, name: 'Running cardio', revision: 1, movements: [] } as unknown as TrackedWorkout,
  finished: { clientSessionId: id } as FinishedWorkout,
  isNew: true,
  unlisted: true,
  uncounted: true,
  refresh: 1,
  ...changes,
});

describe('what the server still has to include', () => {
  it('lets a save go once a later refresh brought both the list and the figures', () => {
    const saves = [save('run')];
    const listed = afterServerAnswer(saves, 'workouts', 2);
    expect(listed).toEqual([save('run', { unlisted: false })]);
    expect(afterServerAnswer(listed, 'dashboard', 2)).toEqual([]);
  });

  it('keeps a save the answer can be older than, because its question was asked before', () => {
    const saves = [save('earlier'), save('during', { refresh: 2 })];
    expect(afterServerAnswer(saves, 'workouts', 2)).toEqual([
      save('earlier', { unlisted: false }),
      save('during', { refresh: 2 }),
    ]);
    expect(afterServerAnswer(saves, 'workouts', 1)).toBe(saves);
  });

  it('holds one entry for a workout, and an edit leaves what Home still counts', () => {
    const edited = save('run', {
      workout: { ...save('run').workout, name: 'Morning run', revision: 2 },
      finished: null,
      isNew: false,
      uncounted: false,
      refresh: 3,
    });
    expect(withConfirmedSave([save('run', { unlisted: false })], edited)).toEqual([
      save('run', { workout: edited.workout, refresh: 3 }),
    ]);
    expect(withConfirmedSave([], edited)).toEqual([edited]);
    const uncounted = { ...edited, uncounted: true };
    expect(withConfirmedSave([save('run')], uncounted)).toEqual([
      save('run', { workout: edited.workout, refresh: 3 }),
    ]);
  });

  it('keeps a deletion in place of the save before it, until the server’s answers include it', () => {
    const { workout } = save('run');
    const saves = withConfirmedSave([save('run')], deletedSave(workout, 3));
    expect(saves).toEqual([deletedSave(workout, 3)]);
    // The figures can come from the server while the list is still this device's older copy.
    const counted = afterServerAnswer(saves, 'dashboard', 4);
    expect(counted).toEqual([{ ...deletedSave(workout, 3), uncounted: false }]);
    expect(afterServerAnswer(counted, 'workouts', 3)).toBe(counted);
    expect(afterServerAnswer(counted, 'workouts', 4)).toEqual([]);
  });

  it('takes no answer for one that includes a deletion still on its way', () => {
    const saves = [deletedSave(save('run').workout, ON_ITS_WAY)];
    expect(afterServerAnswer(saves, 'workouts', 9)).toBe(saves);
  });
});

describe('what was read before a deletion', () => {
  const movement = (kind: string) => ({ exercise: { kind }, sets: [] });
  const lift = { id: 'lift', movements: [movement('strength')] } as unknown as TrackedWorkout;
  const run = { id: 'run', movements: [movement('cardio')] } as unknown as TrackedWorkout;
  const entry = (id: string, category: string, set_count: number) => ({
    id,
    category,
    exercises: [{ exercise_name: id, set_count }],
  });
  const day = (workout_date: string, ...workouts: ReturnType<typeof entry>[]) => ({
    workout_date,
    categories: workouts.map(({ category }) => category),
    workout_count: workouts.length,
    set_count: workouts.reduce((sum, { exercises }) => sum + exercises[0].set_count, 0),
    workouts,
  });
  const dashboard = () =>
    ({
      heatmap: [
        day('2026-11-20', entry('kept', 'upper', 5), entry('run', 'cardio', 1)),
        day('2026-11-21', entry('lift', 'lower', 4)),
      ],
      recent_workouts: [{ id: 'lift' }, { id: 'kept' }],
      history: { total_workouts: 10, strength_workouts: 8 },
    }) as unknown as DashboardData;

  it('leaves it off its day, the recent ones and the totals', () => {
    const next = dashboardWithoutDeleted(
      dashboard(),
      [deletedSave(run, 1), deletedSave(lift, 1)],
      [],
    );
    expect(next.heatmap).toEqual([
      expect.objectContaining({ workout_count: 1, set_count: 5, categories: ['upper'] }),
    ]);
    expect(next.recent_workouts.map(({ id }) => id)).toEqual(['kept']);
    expect(next.history).toEqual({ total_workouts: 8, strength_workouts: 7 });
  });

  it('changes nothing in an answer that no longer has it, or is known to be newer', () => {
    const read = dashboard();
    const elsewhere = { ...lift, id: 'elsewhere' };
    expect(dashboardWithoutDeleted(read, [deletedSave(elsewhere, 1)], [])).toBe(read);
    const counted = { ...deletedSave(lift, 1), uncounted: false };
    expect(dashboardWithoutDeleted(read, [counted], [])).toBe(read);
    const bare = { recommendation: null } as unknown as DashboardData;
    expect(dashboardWithoutDeleted(bare, [deletedSave(lift, 1)], [])).toBe(bare);
  });

  it('shows a changed one on the calendar as it was saved, at its own place', () => {
    const changed = (changes: Partial<TrackedWorkout>) => ({
      ...run,
      name: 'Long run',
      duration_minutes: 95,
      workout_date: '2026-11-20',
      ...changes,
    });
    const read = dashboard();
    read.heatmap[0].workouts.reverse();
    const edit = (workout: TrackedWorkout) => [{ ...deletedSave(workout, 1), deleted: undefined }];
    const names = (next: DashboardData) =>
      next.heatmap.map((item) => [
        item.workout_date,
        item.workout_count,
        ...item.workouts.map(({ name, duration_minutes }) => [name, duration_minutes]),
      ]);
    const same = dashboardWithChanges(read, edit(changed({})), [], []);
    expect(names(same)).toEqual([
      ['2026-11-20', 2, ['Long run', 95], [undefined, undefined]],
      ['2026-11-21', 1, [undefined, undefined]],
    ]);
    // With the bodyweight only the server knows.
    const done = {
      reps: 5,
      completed: true,
      warmup: false,
      set_type: 'normal',
      bodyweight_kg: null,
    };
    const bench = { exercise: { name: 'run', kind: 'strength' }, sets: [done] };
    Object.assign(read.heatmap[0].workouts[0].exercises[0], { bodyweight_kg: 84 });
    const heavy = changed({ movements: [bench] as unknown as TrackedWorkout['movements'] });
    expect(
      dashboardWithChanges(read, edit(heavy), [], []).heatmap[0].workouts[0].exercises,
    ).toMatchObject([{ exercise_name: 'run', set_count: 1, bodyweight_kg: 84 }]);
    // To another day, which can be empty.
    const moved = dashboardWithChanges(read, edit(changed({ workout_date: '2026-11-22' })), [], []);
    expect(names(moved)).toEqual([
      ['2026-11-20', 1, [undefined, undefined]],
      ['2026-11-21', 1, [undefined, undefined]],
      ['2026-11-22', 1, ['Long run', 95]],
    ]);
    // A new workout is counted elsewhere, and one the calendar has not loaded stays out of it.
    expect(dashboardWithChanges(read, [{ ...edit(run)[0], isNew: true }], [], [])).toBe(read);
    expect(dashboardWithChanges(read, edit(changed({ id: 'older' })), [], [])).toBe(read);
  });

  it('leaves it out of the list, until the server itself has listed again', () => {
    const list = [run, lift];
    expect(workoutsWithoutDeleted(list, [deletedSave(lift, 1)])).toEqual([run]);
    expect(workoutsWithoutDeleted(list, [{ ...deletedSave(lift, 1), unlisted: false }])).toBe(list);
    expect(workoutsWithoutDeleted(list, [])).toBe(list);
  });
});

describe('the note on this device', () => {
  const signIn = (id: string) =>
    localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id, display_name: 'Sample Lifter' }));

  beforeEach(() => {
    const values = new Map<string, unknown>();
    replaceOfflineBackend({
      get: async (key) => values.get(key),
      put: async (key, value) => void values.set(key, value),
      delete: async (keys) => keys.forEach((key) => values.delete(key)),
      clear: async () => values.clear(),
    } satisfies OfflineBackend);
    signIn('account-a');
  });
  afterEach(() => localStorage.clear());

  it('comes back for its own account, where any refresh of the new visit can include it', async () => {
    await writeConfirmedSaves([save('run', { refresh: 7 })], 'account-a');
    expect(await readConfirmedSaves('account-a')).toEqual([save('run', { refresh: 0 })]);
    expect(await readConfirmedSaves('account-b')).toEqual([]);
    expect(await readConfirmedSaves(null)).toEqual([]);
  });

  it('is never written for an account that is no longer signed in, and goes on sign-out', async () => {
    signIn('account-b');
    await writeConfirmedSaves([save('run')], 'account-a');
    expect(await readConfirmedSaves('account-a')).toEqual([]);
    expect(await readConfirmedSaves('account-b')).toEqual([]);

    await writeConfirmedSaves([save('run')], 'account-b');
    await clearOffline();
    expect(await readConfirmedSaves('account-b')).toEqual([]);
  });

  it('remembers a deletion, also one sent as the app closed, until any answer of the next visit', async () => {
    const { workout } = save('run');
    await writeConfirmedSaves([save('lift'), deletedSave(workout, ON_ITS_WAY)], 'account-a');
    const stored = await readConfirmedSaves('account-a');
    expect(stored).toEqual([save('lift', { refresh: 0 }), deletedSave(workout, 0)]);
    expect(afterServerAnswer(stored.slice(1), 'workouts', 1)).toEqual([
      { ...deletedSave(workout, 0), unlisted: false },
    ]);
  });

  it('ignores entries it cannot read', async () => {
    await writeOffline('confirmed-saves-v1', [null, { workout: { id: 'run' } }], 'account-a');
    expect(await readConfirmedSaves('account-a')).toEqual([]);
    await writeOffline('confirmed-saves-v1', { newer: true }, 'account-a');
    expect(await readConfirmedSaves('account-a')).toEqual([]);
  });
});
