import { describe, expect, it, vi } from 'vitest';
import {
  ActiveWorkoutSynchronizer,
  type SharedWorkoutSnapshot,
  type SyncDependencies,
} from './activeWorkoutSynchronizer';
import { noteUnansweredDraftSave } from './unansweredDraftSaves';
import type { ActiveWorkoutDraft, DraftStorage } from './workoutDraft';

// A save reaches the server but its answer never comes back, and the workout is then changed
// here before the next sync: most often by Undo, back to what this device last agreed.

type Movement = ActiveWorkoutDraft['movements'][number];

const SESSION = '6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c';

/** An exercise with one set per entry of `reps`, all ticked. */
const row = (key: string, reps: number[], exerciseId = key): Movement => ({
  key,
  exerciseId,
  notes: '',
  machinePhotoIds: [],
  supersetKey: null,
  isComplete: false,
  sets: reps.map((count, index) => ({
    key: `${key}-${index}`,
    weight_kg: 60,
    reps: count,
    completed: true,
  })) as Movement['sets'],
});

let clock = 2000;
const workout = (movements: Movement[], clientSessionId = SESSION): ActiveWorkoutDraft => ({
  version: 1,
  clientSessionId,
  startedAt: 1000,
  updatedAt: ++clock,
  lastActiveAt: clock,
  name: 'Legs',
  workoutDate: '2026-12-24',
  category: 'lower',
  notes: '',
  movements,
});

const squat = row('squat', [8, 8]);
const curl = row('curl', [12]);
const started = workout([squat, curl]);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The server's three-way merge of exercises and sets (`merge` in backend/app/active_workouts.py). */
function mergeRows(base: Movement[], local: Movement[], remote: Movement[]): Movement[] {
  const find = (rows: Movement[], key: string) => rows.find((item) => item.key === key);
  const order = remote.map((item) => item.key);
  local.forEach(({ key }, index) => {
    // An addition goes in after the exercise it follows.
    const earlier = local.slice(0, index).reverse();
    const previous = earlier.find((item) => order.includes(item.key));
    if (!order.includes(key)) order.splice(previous ? order.indexOf(previous.key) + 1 : 0, 0, key);
  });
  return order.flatMap((key) => {
    const [was, mine, theirs] = [base, local, remote].map((rows) => find(rows, key));
    if (same(mine, theirs) || same(theirs, was)) return mine ? [mine] : [];
    if (same(mine, was)) return theirs ? [theirs] : [];
    throw new Error('Both devices changed the same exercise.');
  });
}

function memoryStorage(): DraftStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

/** A device in step with the server at revision 5, whose saves can lose their answers. */
function device(user = 'me') {
  const storage = memoryStorage();
  const server: { now: SharedWorkoutSnapshot } = { now: { revision: 5, draft: started } };
  const box = {
    local: started as ActiveWorkoutDraft | null,
    base: structuredClone(server.now),
    queued: null as string | null,
    /** What happens to the next saves: the answer is lost, or the save never arrives. */
    link: [] as ('lost' | 'unsent')[],
    online: true,
    user,
  };
  const read = vi.fn(async () => {
    if (!box.online) throw new TypeError('Failed to fetch');
    return structuredClone(server.now);
  });
  const put = vi.fn<SyncDependencies['put']>(async (change) => {
    const fate = box.link.shift();
    if (!box.online || fate === 'unsent') throw new TypeError('Failed to fetch');
    const { revision, draft: remote } = server.now;
    if (!same(change.draft, remote)) {
      const { base, draft } = change;
      if (draft && (!remote || remote.clientSessionId !== draft.clientSessionId))
        return { ...structuredClone(server.now), conflict: true };
      if (!draft && change.revision !== revision)
        return { ...structuredClone(server.now), conflict: true };
      try {
        const movements = draft && mergeRows(base!.movements, draft.movements, remote!.movements);
        server.now = {
          revision: revision + 1,
          draft: draft && { ...draft, movements: movements! },
        };
      } catch {
        return { ...structuredClone(server.now), conflict: true };
      }
    }
    if (fate === 'lost') throw new TypeError('Request timed out');
    return { ...structuredClone(server.now), conflict: false };
  });
  const open = () =>
    new ActiveWorkoutSynchronizer(
      {
        read,
        put,
        local: () => box.local,
        apply: (draft) => {
          box.local = draft;
          return true;
        },
        saveBase: (base) => {
          box.base = structuredClone(base);
        },
        queued: (sessionId) => Boolean(sessionId) && sessionId === box.queued,
        changed: () => undefined,
        connectionFailure: () => true,
        newId: () => 'unused',
        unanswered: (sent) => noteUnansweredDraftSave(box.user, sent, storage),
      },
      structuredClone(box.base),
    );
  return { box, server, read, put, open };
}

const exercises = (draft: ActiveWorkoutDraft | null) =>
  draft?.movements.map((item) => `${item.exerciseId} ${item.sets.map((set) => set.reps)}`);

describe('changing the workout after a save whose answer was lost', () => {
  const changes: [string, Movement[]][] = [
    ['a removed exercise', [curl]],
    ['a swapped exercise', [row('squat', [8, 8], 'leg-press'), curl]],
    ['a deleted set', [row('squat', [8]), curl]],
  ];
  const reopening: [string, boolean][] = [
    ['', false],
    [' after the app reopened', true],
  ];
  it.each(
    changes.flatMap(([change, movements]) =>
      reopening.map(([when, reopened]) => [`${change} brought back${when}`, movements, reopened]),
    ) as [string, Movement[], boolean][],
  )('keeps %s', async (_, movements, reopened) => {
    const { box, server, open, read, put } = device();
    let sync = open();
    box.link = ['lost'];
    box.local = workout(movements);
    await sync.sync();
    expect(sync.status).toBe('offline');
    expect(exercises(server.now.draft)).toEqual(exercises(box.local));

    if (reopened) sync = open();
    // Undo puts back exactly what this device and the server last agreed.
    box.local = started;
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(exercises(box.local)).toEqual(['squat 8,8', 'curl 12']);
    expect(exercises(server.now.draft)).toEqual(['squat 8,8', 'curl 12']);
    // One look at the server is enough to tell.
    expect([read.mock.calls.length, put.mock.calls.length]).toEqual([1, 2]);
  });

  it('keeps an exercise brought back together with a set logged after it', async () => {
    const { box, server, open } = device();
    const sync = open();
    box.link = ['lost'];
    box.local = workout([curl]);
    await sync.sync();
    box.local = workout([squat, row('curl', [12, 10])]);
    await sync.sync();
    expect(exercises(server.now.draft)).toEqual(['squat 8,8', 'curl 12,10']);
    expect(exercises(box.local)).toEqual(exercises(server.now.draft));
  });

  it('never asks to choose between two versions made on this device', async () => {
    const { box, server, open } = device();
    const sync = open();
    box.link = ['lost'];
    box.local = workout([squat, row('curl', [11])]);
    await sync.sync();
    box.local = workout([squat, row('curl', [10])]);
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(exercises(server.now.draft)).toEqual(['squat 8,8', 'curl 10']);
  });

  it('holds when several answers in a row are lost', async () => {
    const { box, server, open } = device();
    let sync = open();
    box.link = ['lost', 'lost', 'lost'];
    box.local = workout([curl]);
    await sync.sync();
    box.local = workout([row('curl', [12, 10])]);
    await sync.sync();
    sync = open();
    box.local = workout([squat, row('curl', [12, 10])]);
    await sync.sync();
    expect(sync.status).toBe('offline');
    box.local = workout([squat, row('curl', [12, 10, 9])]);
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(exercises(server.now.draft)).toEqual(['squat 8,8', 'curl 12,10,9']);
    expect(exercises(box.local)).toEqual(exercises(server.now.draft));
  });

  it('can be finished at once, without a review of this device’s own change', async () => {
    const { box, server, open } = device();
    const sync = open();
    box.link = ['lost'];
    box.local = workout([curl]);
    await sync.sync();
    box.local = started;
    await expect(sync.finishFields()).resolves.toEqual({
      active_workout_revision: 7,
      active_workout_session_id: SESSION,
    });
    expect(server.now.revision).toBe(7);
    expect(exercises(server.now.draft)).toEqual(['squat 8,8', 'curl 12']);
  });

  it('can be discarded: only this device changed it', async () => {
    const { box, server, open } = device();
    const sync = open();
    box.link = ['lost'];
    box.local = workout([curl]);
    await sync.sync();
    box.local = null;
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(server.now.draft).toBeNull();
  });
});

describe('a lost answer when something else happened too', () => {
  /** Loses the answer to removing the squat, then lets another device act. */
  async function removedAndLost(user?: string) {
    const phone = device(user);
    const sync = phone.open();
    phone.box.link = ['lost'];
    phone.box.local = workout([curl]);
    await sync.sync();
    phone.read.mockClear();
    phone.put.mockClear();
    return { ...phone, sync };
  }

  it("takes another device's edit, as without a lost answer", async () => {
    const { box, server, sync, put } = await removedAndLost();
    const theirs = workout([row('curl', [12, 10])]);
    server.now = { revision: 7, draft: theirs };
    box.local = started;
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(box.local).toEqual(theirs);
    expect(server.now).toEqual({ revision: 7, draft: theirs });
    expect(put).not.toHaveBeenCalled();
  });

  it("merges another device's edit with a later one here", async () => {
    const { box, server, sync, put } = await removedAndLost();
    server.now = { revision: 7, draft: workout([curl, row('plank', [1])]) };
    box.local = workout([curl, row('press', [5])]);
    await sync.sync();
    expect(exercises(server.now.draft)).toEqual(['curl 12', 'press 5', 'plank 1']);
    expect(exercises(box.local)).toEqual(exercises(server.now.draft));
    // Against what the two last agreed: this device never saw revision 6 or 7.
    expect(put.mock.calls[0][0]).toMatchObject({ revision: 5, base: { movements: [squat, curl] } });
  });

  it('leaves a workout ended on another device ended', async () => {
    const { box, server, sync } = await removedAndLost();
    server.now = { revision: 7, draft: null };
    box.local = started;
    await sync.sync();
    expect(box.local).toBeNull();
    expect(server.now).toEqual({ revision: 7, draft: null });
  });

  it('leaves a workout finished here to the queue', async () => {
    const { box, server, read, put, sync } = await removedAndLost();
    box.local = workout([row('curl', [12, 10])]);
    read.mockImplementationOnce(async () => {
      // Finished while the server was being read.
      box.local = null;
      box.queued = SESSION;
      return structuredClone(server.now);
    });
    await sync.sync();
    expect(put).not.toHaveBeenCalled();
    expect(box.local).toBeNull();
  });

  it("ignores another account's lost save on the same device", async () => {
    const { box, server, open, read, put } = await removedAndLost('someone-else');
    box.user = 'me';
    box.local = started;
    await open().sync();
    // The copy on the server is then another device's edit.
    expect(exercises(box.local)).toEqual(['curl 12']);
    expect(server.now.revision).toBe(6);
    expect([read.mock.calls.length, put.mock.calls.length]).toEqual([1, 0]);
  });

  it('sends the change again when the save never arrived', async () => {
    const { box, server, open, read, put } = device();
    const sync = open();
    box.link = ['unsent'];
    box.local = workout([curl]);
    await sync.sync();
    expect(server.now.revision).toBe(5);
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(exercises(server.now.draft)).toEqual(['curl 12']);
    expect([read.mock.calls.length, put.mock.calls.length]).toEqual([1, 2]);
    // Answered: later saves go straight out again.
    box.local = started;
    await sync.sync();
    expect([read.mock.calls.length, put.mock.calls.length]).toEqual([1, 3]);
  });

  it('asks once per attempt while the server stays out of reach', async () => {
    const { box, read, put, sync } = await removedAndLost();
    box.online = false;
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      box.local = workout([squat, row('curl', [12, attempt])]);
      await sync.sync();
      expect(sync.status).toBe('offline');
      expect([read.mock.calls.length, put.mock.calls.length]).toEqual([attempt, 0]);
    }
  });
});

it('keeps an undone removal or asks when a second device adds a set after the lost reply', async () => {
  const { box, server, open } = device();
  const sync = open();
  box.link = ['lost'];
  box.local = workout([curl]);
  await sync.sync();
  expect(server.now.revision).toBe(6);
  // The phone undoes the removal and logs another exercise while offline.
  box.local = workout([squat, curl, row('press', [5])]);
  // Another device, starting from revision 6, logs a curl set.
  server.now = { revision: 7, draft: workout([row('curl', [12, 10])]) };
  await sync.sync();
  expect(exercises(box.local)).toContain('squat 8,8');
  if (sync.status !== 'conflict') {
    expect(sync.status).toBe('synced');
    expect(exercises(server.now.draft)).toEqual(
      expect.arrayContaining(['squat 8,8', 'curl 12,10', 'press 5']),
    );
  }
});
