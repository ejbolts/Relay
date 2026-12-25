import { describe, expect, it, vi } from 'vitest';
import {
  ActiveWorkoutSynchronizer,
  type SharedWorkoutSnapshot,
  type SyncDependencies,
} from './activeWorkoutSynchronizer';
import type { ActiveWorkoutDraft } from './workoutDraft';

const draft = (clientSessionId: string, notes = ''): ActiveWorkoutDraft => ({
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

function harness(
  overrides: Partial<SyncDependencies>,
  local: ActiveWorkoutDraft | null,
  base: SharedWorkoutSnapshot | null = null,
) {
  const box = { local, server: { revision: 0, draft: null } as SharedWorkoutSnapshot };
  const deps: SyncDependencies = {
    local: () => box.local,
    read: vi.fn(async () => structuredClone(box.server)),
    put: vi.fn(async (change) => {
      box.server = { revision: box.server.revision + 1, draft: change.draft };
      return { ...structuredClone(box.server), conflict: false };
    }),
    apply: (value) => {
      box.local = structuredClone(value);
      return true;
    },
    saveBase: vi.fn(),
    queued: () => false,
    changed: vi.fn(),
    connectionFailure: () => true,
    newId: () => '5a5b2b6a-1111-4c8a-9b1e-2f2f2f2f2f2f',
    ...overrides,
  };
  return { sync: new ActiveWorkoutSynchronizer(deps, base), box, deps };
}

describe('the shared synchronizer', () => {
  it.each([
    ['nothing on either side', null, null],
    ['the server workout', null, draft('6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c', 'Web')],
    [
      'the same workout',
      draft('6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c'),
      draft('6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c'),
    ],
  ])('reads the server once on a first sync that finds %s', async (_, local, remote) => {
    const { sync, box, deps } = harness({}, local);
    box.server = { revision: 3, draft: remote };
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(deps.read).toHaveBeenCalledOnce();
    expect(deps.put).not.toHaveBeenCalled();
    expect(box.local).toEqual(remote);
    expect(deps.saveBase).toHaveBeenLastCalledWith({ revision: 3, draft: remote });
  });

  it('reads once when the server still holds a finished workout waiting to save', async () => {
    const finished = draft('6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c');
    const { sync, box, deps } = harness({ queued: (id) => id === finished.clientSessionId }, null);
    box.server = { revision: 4, draft: finished };
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(deps.read).toHaveBeenCalledOnce();
    expect(box.local).toBeNull();
  });

  it('still sends a workout only this device has after the first read', async () => {
    const mine = draft('6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c', 'Phone');
    const { sync, box, deps } = harness({}, mine);
    await sync.sync();
    expect(deps.read).toHaveBeenCalledOnce();
    expect(deps.put).toHaveBeenCalledOnce();
    expect(box.server.draft?.notes).toBe('Phone');
  });

  it("keeps this device's ended workout as a new session made by the platform", async () => {
    const mine = draft('37be7007-c0dc-4df2-932f-eb40d4a5ecbc', 'Phone');
    const { sync, box } = harness({}, mine);
    box.server = { revision: 2, draft: draft('9c1d0a54-2a3b-4c5d-8e9f-0a1b2c3d4e5f', 'Web') };
    await sync.sync();
    expect(sync.status).toBe('conflict');
    await sync.resolve(true);
    expect(box.server.draft?.clientSessionId).toBe('5a5b2b6a-1111-4c8a-9b1e-2f2f2f2f2f2f');
    expect(box.server.draft?.notes).toBe('Phone');
  });

  it('finishes offline only when the server could not be reached and surfaces refusal reasons', async () => {
    const failing = vi.fn(async () => {
      throw new Error('Set 1: average heart rate (1,132 bpm) must be at most 250 bpm.');
    });
    const offline = harness(
      { read: failing, put: failing },
      draft('37be7007-c0dc-4df2-932f-eb40d4a5ecbc'),
    );
    // No revision was ever agreed, so the server is to refuse it when it has a live copy.
    await expect(offline.sync.finishFields()).resolves.toEqual({
      active_workout_session_id: '37be7007-c0dc-4df2-932f-eb40d4a5ecbc',
      active_workout_unanswered: true,
    });
    const refused = harness(
      { read: failing, put: failing, connectionFailure: () => false },
      draft('37be7007-c0dc-4df2-932f-eb40d4a5ecbc'),
    );
    await expect(refused.sync.finishFields()).rejects.toThrow(
      'Could not sync the workout: Set 1: average heart rate (1,132 bpm) must be at most 250 bpm.',
    );
    const silentRefusal = harness(
      {
        read: vi.fn(async () => {
          throw new Error('');
        }),
        put: failing,
        connectionFailure: () => false,
      },
      draft('37be7007-c0dc-4df2-932f-eb40d4a5ecbc'),
    );
    await expect(silentRefusal.sync.finishFields()).rejects.toThrow(
      'Could not sync the workout. Try again before finishing.',
    );
  });
});

describe('a finished workout on a flaky link', () => {
  const finishedId = '37be7007-c0dc-4df2-932f-eb40d4a5ecbc';
  const finished = draft(finishedId, 'Finished');
  const elsewhere = draft('9c1d0a54-2a3b-4c5d-8e9f-0a1b2c3d4e5f', 'Started on the phone');

  /** A device whose finished workout is (or is about to be) in the finished-workout queue. */
  function queuedHarness(local: ActiveWorkoutDraft | null, base: SharedWorkoutSnapshot | null) {
    const queue = new Set<string>();
    const harnessed = harness(
      { queued: (sessionId) => Boolean(sessionId && queue.has(sessionId)) },
      local,
      base,
    );
    return { ...harnessed, queue };
  }
  const lostConnection = vi.fn(async () => {
    throw new TypeError('Failed to fetch');
  });

  it('never sends the finished draft while the queue takes it over', async () => {
    const { sync, box, deps, queue } = queuedHarness(finished, null);
    const put = deps.put;
    deps.put = lostConnection;
    // The workout's first draft save is lost, and so is the one made when finishing: no
    // revision is ever agreed for it.
    await sync.sync();
    expect(sync.status).toBe('offline');
    expect(await sync.finishFields()).toEqual({
      active_workout_session_id: finishedId,
      active_workout_unanswered: true,
    });
    // The link is back as the queue announces the finished workout, which happens before
    // the finish clears it from the active draft.
    deps.put = put;
    queue.add(finishedId);
    await sync.sync();
    box.local = null;
    await sync.sync();
    expect(put).not.toHaveBeenCalled();
    expect(box.server.draft).toBeNull();
    expect(box.local).toBeNull();
    expect(sync.status).toBe('synced');
  });

  it('does not reopen a finished workout the server still holds as live', async () => {
    const { sync, box, deps, queue } = queuedHarness(null, { revision: 0, draft: null });
    queue.add(finishedId);
    // A draft save the phone gave up on reached the server after all.
    box.server = { revision: 1, draft: finished };
    await sync.sync();
    expect(box.local).toBeNull();
    expect(deps.put).not.toHaveBeenCalled();
    expect(sync.status).toBe('synced');
    // Once saved, the server has ended it (as the save does) and nothing comes back.
    queue.clear();
    box.server = { revision: 2, draft: null };
    await sync.sync();
    expect(box.local).toBeNull();
  });

  it("never ends another device's new workout after finishing", async () => {
    // This device agreed the finished workout before going offline; meanwhile the phone ended
    // it there and started a new one.
    const { sync, box, deps, queue } = queuedHarness(null, { revision: 3, draft: finished });
    queue.add(finishedId);
    box.server = { revision: 5, draft: elsewhere };
    await sync.sync();
    expect(deps.put).not.toHaveBeenCalled();
    expect(box.server.draft).toEqual(elsewhere);
    expect(box.local).toEqual(elsewhere);
    expect(sync.status).toBe('synced');
  });

  it("takes another device's new workout when the one ended here is already gone", async () => {
    const { sync, box, deps } = harness({}, null, { revision: 3, draft: finished });
    box.server = { revision: 5, draft: elsewhere };
    deps.put = vi.fn(async () => ({ ...structuredClone(box.server), conflict: true }));
    await sync.sync();
    expect(deps.put).toHaveBeenCalledTimes(1);
    expect(box.server.draft).toEqual(elsewhere);
    expect(box.local).toEqual(elsewhere);
    expect(sync.status).toBe('synced');
  });
});
