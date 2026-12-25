// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  afterServerAnswer,
  deletedSave,
  ON_ITS_WAY,
  readConfirmedSaves,
  withConfirmedSave,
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
import type { TrackedWorkout } from './types';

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
