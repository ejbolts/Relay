import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveWorkoutSynchronizer, type SharedWorkoutSnapshot } from './activeWorkoutSynchronizer';
import {
  addFinishedWorkout,
  finishedWorkoutKey,
  readFinishedWorkouts,
  removeFinishedWorkout,
  type FinishedWorkout,
} from './finishedWorkoutQueue';
import type { WorkoutInput } from './types';
import {
  finishAfterOwnLostSave,
  noteUnansweredDraftSave,
  readUnansweredDraftSaves,
} from './unansweredDraftSaves';
import type { ActiveWorkoutDraft, DraftStorage } from './workoutDraft';

const SESSION = '37be7007-c0dc-4df2-932f-eb40d4a5ecbc';

const draft = (notes: string, clientSessionId = SESSION): ActiveWorkoutDraft => ({
  version: 1,
  clientSessionId,
  startedAt: 1000,
  updatedAt: 2000,
  lastActiveAt: 2000,
  name: 'Upper',
  workoutDate: '2026-11-15',
  category: 'upper',
  notes,
  movements: [],
});

function memoryStorage(): DraftStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

function finished(local: ActiveWorkoutDraft, fields: Partial<WorkoutInput>): FinishedWorkout {
  return {
    ...local,
    pendingSave: {
      userId: 'me',
      finishedAt: 5000,
      workoutId: null,
      payload: {
        name: local.name,
        workout_date: local.workoutDate,
        category: local.category,
        notes: local.notes,
        duration_minutes: 45,
        start_time: null,
        end_time: null,
        movements: [
          {
            exercise_id: 'bench',
            notes: null,
            machine_photo_ids: [],
            sets: [{ reps: 8, weight_kg: 60, completed: true }],
          },
        ],
        client_session_id: local.clientSessionId,
        ...fields,
      } as unknown as WorkoutInput,
    },
  };
}

/**
 * A device whose first live-workout save reaches the server but loses its answer, then which
 * doesn't reach it at all, so the workout is finished offline. With `readable`, only its saves
 * keep failing.
 */
async function finishAfterLostAnswer(storage: DraftStorage, readable = false) {
  const server: { current: SharedWorkoutSnapshot } = {
    current: { revision: 3, draft: draft('Bench') },
  };
  const box = { local: draft('Bench, set 2 done') as ActiveWorkoutDraft | null, lost: false };
  const sync = new ActiveWorkoutSynchronizer(
    {
      read: async () => {
        if (box.lost && !readable) throw new TypeError('Failed to fetch');
        return structuredClone(server.current);
      },
      put: async (change) => {
        if (!box.lost) {
          box.lost = true;
          server.current = { revision: server.current.revision + 1, draft: change.draft };
        }
        throw new TypeError('Failed to fetch');
      },
      local: () => box.local,
      apply: () => true,
      saveBase: () => undefined,
      queued: () => false,
      changed: () => undefined,
      connectionFailure: () => true,
      newId: () => 'unused',
      unanswered: (put) => noteUnansweredDraftSave('me', put, storage),
    },
    structuredClone(server.current),
  );
  await sync.sync();
  box.local = draft('Bench, all sets done');
  const fields = await sync.finishFields();
  return { server, item: finished(box.local, fields) };
}

describe("a finish refused because of this device's own lost save", () => {
  it('is sent again against the revision that save made', async () => {
    const storage = memoryStorage();
    const { server, item } = await finishAfterLostAnswer(storage);
    // The finish still names the revision this device last agreed, which the lost save moved on.
    expect(item.pendingSave.payload.active_workout_revision).toBe(3);
    expect(server.current.revision).toBe(4);
    expect(readUnansweredDraftSaves(storage)).toMatchObject({ revision: 3, sessionId: SESSION });
    expect(addFinishedWorkout(item, storage)).toBe(true);

    const again = await finishAfterOwnLostSave(item, async () => server.current, storage);
    expect(again?.pendingSave.payload.active_workout_revision).toBe(4);
    expect(readFinishedWorkouts(storage)).toEqual([again]);
  });

  it('is not refused at all when the server could be read before finishing', async () => {
    const { server, item } = await finishAfterLostAnswer(memoryStorage(), true);
    // Its copy is this device's own save, so the finish names the revision that save made.
    expect(server.current.revision).toBe(4);
    expect(item.pendingSave.payload.active_workout_revision).toBe(4);
  });

  it('still waits for review when another device changed the workout', async () => {
    const storage = memoryStorage();
    const { server, item } = await finishAfterLostAnswer(storage);
    addFinishedWorkout(item, storage);
    server.current = { revision: 5, draft: draft('Bench, set 2 done; edited on the web') };
    await expect(
      finishAfterOwnLostSave(item, async () => server.current, storage),
    ).resolves.toBeNull();
    // Another device's new workout is not this one either.
    server.current = { revision: 5, draft: draft('Bench, set 2 done', 'another-session') };
    await expect(
      finishAfterOwnLostSave(item, async () => server.current, storage),
    ).resolves.toBeNull();
    expect(readFinishedWorkouts(storage)).toEqual([item]);
  });

  it('is recognised when it was the first of the workout, so no revision was agreed', async () => {
    const storage = memoryStorage();
    const local = draft('Bench, set 1 done');
    // The last agreed state was another workout's end.
    noteUnansweredDraftSave('me', { revision: 6, draft: local }, storage);
    const fields = { active_workout_session_id: SESSION, active_workout_unanswered: true };
    const item = finished(draft('Bench, all sets done'), fields);
    addFinishedWorkout(item, storage);
    const read = vi.fn(async (): Promise<SharedWorkoutSnapshot> => ({ revision: 7, draft: local }));
    const again = await finishAfterOwnLostSave(item, read, storage);
    expect(again?.pendingSave.payload.active_workout_revision).toBe(7);
    // Another device logged a set in it, or ended it.
    read.mockResolvedValue({ revision: 8, draft: draft('Bench, set 1 done; one more') });
    await expect(finishAfterOwnLostSave(item, read, storage)).resolves.toBeNull();
    read.mockResolvedValue({ revision: 8, draft: null });
    await expect(finishAfterOwnLostSave(item, read, storage)).resolves.toBeNull();
  });

  describe('when the look at the server gets no answer', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    async function look(...answers: (SharedWorkoutSnapshot | Error)[]) {
      const storage = memoryStorage();
      const { item } = await finishAfterLostAnswer(storage);
      addFinishedWorkout(item, storage);
      const read = vi.fn(async () => {
        const answer = answers.shift()!;
        if (answer instanceof Error) throw answer;
        return answer;
      });
      return { storage, item, read, result: finishAfterOwnLostSave(item, read, storage) };
    }
    const failure = (status?: number) => Object.assign(new Error('No answer'), { status });
    const own = { revision: 4, draft: draft('Bench, set 2 done') };

    it('looks again until it does, instead of calling it changed elsewhere', async () => {
      const { result, read } = await look(failure(), failure(503), own);
      await vi.runAllTimersAsync();
      expect((await result)?.pendingSave.payload.active_workout_revision).toBe(4);
      expect(read).toHaveBeenCalledTimes(3);
    });

    it('stops when the finish was thrown away meanwhile, without bringing it back', async () => {
      const { result, item, storage } = await look(failure(), own);
      removeFinishedWorkout(finishedWorkoutKey(item), storage);
      await vi.runAllTimersAsync();
      await expect(result).resolves.toBe(item);
      expect(readFinishedWorkouts(storage)).toEqual([]);
    });

    it('leaves it for review when the server refuses the look', async () => {
      const { result } = await look(failure(403));
      await expect(result).resolves.toBeNull();
    });
  });

  it('is not checked for a finish against another revision or account', async () => {
    const storage = memoryStorage();
    const { item } = await finishAfterLostAnswer(storage);
    const read = vi.fn(async () => ({ revision: 4, draft: draft('Bench, set 2 done') }));
    const older = finished(item, {
      active_workout_revision: 2,
      active_workout_session_id: SESSION,
    });
    await expect(finishAfterOwnLostSave(older, read, storage)).resolves.toBeNull();
    const otherAccount = { ...item, pendingSave: { ...item.pendingSave, userId: 'friend' } };
    await expect(finishAfterOwnLostSave(otherAccount, read, storage)).resolves.toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
});

describe('unanswered live-workout saves', () => {
  it('are kept per agreed revision and settled by the next answer', () => {
    const storage = memoryStorage();
    noteUnansweredDraftSave('me', { revision: 3, draft: draft('a') }, storage);
    noteUnansweredDraftSave('me', { revision: 3, draft: draft('b') }, storage);
    expect(readUnansweredDraftSaves(storage)?.signatures).toHaveLength(2);
    // A save against a newer revision starts again.
    noteUnansweredDraftSave('me', { revision: 4, draft: draft('c') }, storage);
    expect(readUnansweredDraftSaves(storage)).toMatchObject({ revision: 4 });
    expect(readUnansweredDraftSaves(storage)?.signatures).toHaveLength(1);
    noteUnansweredDraftSave('me', null, storage);
    expect(readUnansweredDraftSaves(storage)).toBeNull();
  });

  it('are settled once a save is answered', async () => {
    const storage = memoryStorage();
    let server: SharedWorkoutSnapshot = { revision: 3, draft: draft('Bench') };
    const sync = new ActiveWorkoutSynchronizer(
      {
        read: async () => server,
        put: async (change) => {
          expect(readUnansweredDraftSaves(storage)).toMatchObject({ revision: 3 });
          server = { revision: 4, draft: change.draft };
          return { ...server, conflict: false };
        },
        local: () => draft('Bench, set 2 done'),
        apply: () => true,
        saveBase: () => undefined,
        queued: () => false,
        changed: () => undefined,
        connectionFailure: () => true,
        newId: () => 'unused',
        unanswered: (put) => noteUnansweredDraftSave('me', put, storage),
      },
      server,
    );
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(readUnansweredDraftSaves(storage)).toBeNull();
  });
});
