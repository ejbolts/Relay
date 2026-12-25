import { describe, expect, it, vi } from 'vitest';
import { ActiveWorkoutSynchronizer, type SyncDependencies } from './activeWorkoutSynchronizer';
import { SharedWorkoutServer } from './sharedWorkoutTestServer';
import { noteUnansweredDraftSave, UNANSWERED_DRAFT_SAVES_KEY } from './unansweredDraftSaves';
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

function memoryStorage(): DraftStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

let starts = 0;

/** A device in step with the server at revision 5, whose saves can lose their answers. */
function device(user = 'me') {
  const storage = memoryStorage();
  const server = new SharedWorkoutServer({ revision: 5, draft: started });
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
    return server.read();
  });
  const put = vi.fn<SyncDependencies['put']>(async (change) => {
    const fate = box.link.shift();
    if (!box.online || fate === 'unsent') throw new TypeError('Failed to fetch');
    const answer = server.put(change);
    if (fate === 'lost') throw new TypeError('Request timed out');
    return answer;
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
        savedBase: () => structuredClone(box.base),
        queued: (sessionId) => Boolean(sessionId) && sessionId === box.queued,
        changed: () => undefined,
        connectionFailure: (reason) => reason instanceof TypeError,
        newId: () => `start ${++starts}`,
        unanswered: (sent) => noteUnansweredDraftSave(box.user, sent, storage),
      },
      structuredClone(box.base),
    );
  return { box, server, read, put, open, storage };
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

  it("keeps an exercise brought back beside another device's edit", async () => {
    const { box, server, sync } = await removedAndLost();
    server.now = { revision: 7, draft: workout([row('curl', [12, 10])]) };
    box.local = started;
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(exercises(box.local)).toEqual(['squat 8,8', 'curl 12,10']);
    expect(exercises(server.now.draft)).toEqual(exercises(box.local));
  });

  it.each([false, true])(
    'asks when the server is too old to tell what arrived (app reopened: %s)',
    async (reopened) => {
      const phone = await removedAndLost();
      const { box, server, open } = phone;
      server.older = true;
      const theirs = { revision: 7, draft: workout([row('curl', [12, 10])]) };
      server.now = theirs;
      box.local = started;
      await phone.sync.sync();
      expect(phone.sync.status).toBe('conflict');
      // Still asked when the app closes before the choice.
      const sync = reopened ? open() : phone.sync;
      await sync.sync();
      expect(sync.status).toBe('conflict');
      expect(box.local).toBe(started);
      expect(server.now).toEqual(theirs);

      await sync.resolve(false);
      expect(exercises(box.local)).toEqual(['curl 12,10']);
      // Settled: the other device's next edit is taken without a question.
      server.now = { revision: 8, draft: workout([row('curl', [12, 10, 9])]) };
      await sync.sync();
      expect(sync.status).toBe('synced');
      expect(exercises(box.local)).toEqual(['curl 12,10,9']);
    },
  );

  it('asks when the note of the lost save was made by an older release', async () => {
    const { box, server, open, storage } = await removedAndLost();
    const note = JSON.parse(storage.getItem(UNANSWERED_DRAFT_SAVES_KEY)!);
    storage.setItem(UNANSWERED_DRAFT_SAVES_KEY, JSON.stringify({ ...note, saves: undefined }));
    server.now = { revision: 7, draft: workout([row('curl', [12, 10])]) };
    box.local = started;
    const sync = open();
    await sync.sync();
    expect(sync.status).toBe('conflict');
    expect(box.local).toBe(started);
    expect(server.now.revision).toBe(7);
  });

  it("merges another device's edit with a later one here", async () => {
    const { box, server, sync, put } = await removedAndLost();
    server.now = { revision: 7, draft: workout([curl, row('plank', [1])]) };
    box.local = workout([curl, row('press', [5])]);
    await sync.sync();
    expect(exercises(server.now.draft)).toEqual(['curl 12', 'press 5', 'plank 1']);
    expect(exercises(box.local)).toEqual(exercises(server.now.draft));
    // This device never saw revision 6 or 7, so the server picks what it is merged from.
    expect(put.mock.calls[0][0]).toMatchObject({
      revision: 5,
      base: null,
      unanswered: { base: { movements: [squat, curl] }, saves: [{ draft: { movements: [curl] } }] },
    });
  });

  it('asks when the workout was ended elsewhere without the exercise brought back here', async () => {
    const { box, server, sync } = await removedAndLost();
    server.now = { revision: 7, draft: null };
    box.local = started;
    await sync.sync();
    expect(sync.status).toBe('conflict');
    expect(box.local).toBe(started);
    expect(server.now).toEqual({ revision: 7, draft: null });
  });

  it('leaves a workout ended elsewhere ended when nothing here is missing from it', async () => {
    const { box, server, open } = device();
    const sync = open();
    box.link = ['unsent'];
    box.local = workout([curl]);
    await sync.sync();
    server.now = { revision: 6, draft: null };
    box.local = started;
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(box.local).toBeNull();
    expect(server.now).toEqual({ revision: 6, draft: null });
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

it('keeps an undone removal when the app was signed out while the save was on its way', async () => {
  const { box, server, open, put } = device();
  const answer = Promise.withResolvers<void>();
  const send = put.getMockImplementation()!;
  put.mockImplementationOnce(async (change) => {
    const result = await send(change);
    await answer.promise;
    return result;
  });
  const before = open();
  box.local = workout([curl]);
  const saving = before.sync();
  await vi.waitFor(() => expect(server.now.revision).toBe(6));
  before.stop();
  answer.resolve();
  await saving;
  // Signed in again: the answer reached nobody, so the save still counts as unanswered.
  box.local = started;
  await open().sync();
  expect(exercises(box.local)).toEqual(['squat 8,8', 'curl 12']);
  expect(exercises(server.now.draft)).toEqual(['squat 8,8', 'curl 12']);
});

it.each([
  ['at once', []],
  ['after the first tab could not send it', ['unsent']],
  ['after the first tab lost its answer', ['lost']],
])('keeps what one tab undid when another tab wakes, %s', async (_, link) => {
  const { box, server, open } = device();
  const [first, second] = [open(), open()];
  box.local = workout([curl]);
  await first.sync();
  // Both tabs show the same workout; the second still knows only the version before the removal.
  box.local = started;
  if (link.length) {
    box.link = link as typeof box.link;
    await first.sync();
  }
  await second.sync();
  await first.sync();
  expect([first.status, second.status]).toEqual(['synced', 'synced']);
  expect(exercises(box.local)).toEqual(['squat 8,8', 'curl 12']);
  expect(exercises(server.now.draft)).toEqual(['squat 8,8', 'curl 12']);
});

describe("another device's workout, live when one finished here waits to be sent", () => {
  const theirs = { revision: 7, draft: workout([row('plank', [1])], 'their-session') };

  it('is never ended with the next workout started here', async () => {
    const { box, server, open } = device();
    const sync = open();
    box.queued = SESSION;
    server.now = theirs;
    box.local = workout([curl], 'next-session');
    box.link = ['lost'];
    await sync.sync();
    expect(sync.status).toBe('conflict');
    // The next one ends here before the choice, and the app starts again.
    box.local = null;
    const again = open();
    await again.sync();
    expect(server.now).toEqual(theirs);
    expect(box.local).toEqual(theirs.draft);
  });

  it('is never ended when the finished one has yet to leave the screen', async () => {
    const { box, server, open } = device();
    const sync = open();
    box.queued = SESSION;
    server.now = theirs;
    await sync.sync();
    box.local = null;
    await sync.sync();
    expect(server.now).toEqual(theirs);
    expect(box.local).toEqual(theirs.draft);
  });
});

describe('the next workout, started on this device alone', () => {
  const next = () => workout([row('press', [5])], 'next-session');
  /** `started` ended here as `end` says, and the next one began before the server heard of it. */
  function nextStarted(end: 'finished' | 'discarded') {
    const phone = device();
    phone.box.local = null;
    if (end === 'finished') phone.box.queued = SESSION;
    return { ...phone, sync: phone.open() };
  }

  it.each(['lost', 'unsent'] as const)(
    'takes the place of one whose discard got no answer (%s)',
    async (fate) => {
      const { box, server, put, sync } = nextStarted('discarded');
      box.link = [fate];
      await sync.sync();
      box.local = next();
      await sync.sync();
      expect(sync.status).toBe('synced');
      expect(exercises(server.now.draft)).toEqual(['press 5']);
      expect(exercises(box.local)).toEqual(['press 5']);
      // The discard is sent by itself: replaced, a Train together partner would not hear of it.
      expect(put.mock.lastCall![0]).toMatchObject({ base: null, draft: box.local });
    },
  );

  it('asks when another device went on with the discarded one', async () => {
    const { box, server, sync } = nextStarted('discarded');
    box.link = ['unsent'];
    await sync.sync();
    const theirs = { revision: 6, draft: workout([squat, row('curl', [12, 10])]) };
    server.now = theirs;
    box.local = next();
    await sync.sync();
    expect(sync.status).toBe('conflict');
    expect(server.now).toEqual(theirs);
  });

  it('asks when another device started one', async () => {
    const { box, server, sync } = nextStarted('discarded');
    box.link = ['lost'];
    await sync.sync();
    const theirs = { revision: 7, draft: workout([row('plank', [1])], 'their-session') };
    server.now = theirs;
    box.local = next();
    await sync.sync();
    expect(sync.status).toBe('conflict');
    expect(server.now).toEqual(theirs);
  });

  it.each([500, 422, 429])(
    'can be finished while the server refuses the discard before it (%s)',
    async (status) => {
      const { box, server, put, sync } = nextStarted('discarded');
      const real = put.getMockImplementation()!;
      put.mockImplementation(async (change) => {
        if (!change.draft) throw new Error(`Refused with ${status}`);
        return real(change);
      });
      await sync.sync();
      box.local = next();
      await sync.sync();
      const fields = await sync.finishFields();
      expect(fields).toEqual({
        active_workout_session_id: 'next-session',
        active_workout_unanswered: true,
      });
      expect(server.finish('next-session', fields, box.local.movements)).toBe(true);
      // The discard goes through once the server takes it.
      box.local = null;
      put.mockImplementation(real);
      await sync.sync();
      expect([server.now.draft, box.local, sync.status]).toEqual([null, null, 'synced']);
    },
  );

  it.each([true, false])(
    'follows one whose finish was just accepted (heard of it first: %s)',
    async (announced) => {
      const { box, server, sync } = nextStarted('finished');
      box.local = next();
      await sync.sync();
      // Not sent while the finished one is still live there.
      expect(server.now.draft?.clientSessionId).toBe(SESSION);
      server.finish(SESSION, { active_workout_revision: 5 }, []);
      if (announced) await sync.sync();
      box.queued = null;
      await sync.sync();
      expect(sync.status).toBe('synced');
      expect(exercises(server.now.draft)).toEqual(['press 5']);
    },
  );

  it('leaves the note of the lost save which the finish before it has to name', async () => {
    const { box, server, open, storage } = device();
    server.now = { revision: 5, draft: null };
    box.base = structuredClone(server.now);
    box.link = ['lost'];
    const sync = open();
    await sync.sync();
    box.queued = SESSION;
    box.local = next();
    await sync.sync();
    expect(noteUnansweredDraftSave('me', undefined, storage)?.sessionId).toBe(SESSION);
    server.finish(SESSION, { active_workout_revision: 6 }, []);
    box.queued = null;
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(exercises(server.now.draft)).toEqual(['press 5']);
  });
});

describe('finishing a workout whose first save lost its answer', () => {
  /** Finished offline, and the server refused it: another device logged a set there meanwhile. */
  async function refused() {
    const { box, server, open } = device();
    server.now = { revision: 5, draft: null };
    box.base = structuredClone(server.now);
    box.link = ['lost'];
    const sync = open();
    await sync.sync();
    box.online = false;
    const fields = await sync.finishFields();
    box.queued = SESSION;
    box.local = null;
    const theirs = { revision: 7, draft: workout([squat, row('curl', [12, 10])]) };
    server.now = theirs;
    box.online = true;
    await sync.sync();
    expect(server.finish(SESSION, fields, started.movements)).toBe(false);
    return { box, server, sync, theirs };
  }

  it('asks before the other device’s workout ends with the refused one thrown away here', async () => {
    const { box, server, sync, theirs } = await refused();
    box.queued = null;
    await sync.sync();
    expect(sync.status).toBe('conflict');
    expect(server.now).toEqual(theirs);
    await sync.resolve(false);
    expect(box.local).toEqual(theirs.draft);
  });

  it('has the sets of both devices when it is opened again for review', async () => {
    const { box, server, sync } = await refused();
    box.queued = null;
    box.local = workout([squat, curl, row('press', [5])]);
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(exercises(server.now.draft)).toEqual(['squat 8,8', 'curl 12,10', 'press 5']);
    expect(exercises(box.local)).toEqual(exercises(server.now.draft));
  });
});

describe('a question', () => {
  it('is settled by the choice while a refused finish still waits for its review', async () => {
    const { box, server, open } = device();
    box.queued = SESSION;
    box.local = workout([row('press', [5])], 'next-session');
    server.now = { revision: 8, draft: workout([row('plank', [1])], 'their-session') };
    const sync = open();
    await sync.sync();
    expect(sync.status).toBe('conflict');
    await sync.resolve(true);
    expect(sync.status).toBe('synced');
    expect(exercises(server.now.draft)).toEqual(['press 5']);
    expect(exercises(box.local)).toEqual(['press 5']);
  });

  it('goes away when both devices have ended the workout meanwhile', async () => {
    const { box, server, open } = device();
    const sync = open();
    server.now = { revision: 6, draft: null };
    box.local = workout([squat]);
    await sync.sync();
    expect(sync.status).toBe('conflict');
    box.local = null;
    await sync.sync();
    expect([sync.status, box.base]).toEqual(['synced', { revision: 6, draft: null }]);
  });
});

describe('the size of a save on a weak connection', () => {
  /** How many drafts each request carried, `tries` in a row without an answer. */
  async function requests(tries: number, edit: boolean, moved: boolean) {
    const phone = device();
    const sync = phone.open();
    phone.box.link = Array.from({ length: tries }, () => 'unsent');
    phone.box.local = workout([squat, row('curl', [12, 1])]);
    if (moved) {
      await sync.sync();
      phone.put.mockClear();
      phone.server.now = { revision: 6, draft: workout([squat, curl, row('plank', [1])]) };
    }
    for (let count = 2; phone.box.link.length; count += 1) {
      if (edit) phone.box.local = workout([squat, row('curl', [12, count])]);
      await sync.sync();
    }
    const drafts = phone.put.mock.calls.map(
      ([change]) => JSON.stringify(change).split('"movements"').length - 1,
    );
    await sync.sync();
    expect(sync.status).toBe('synced');
    return { drafts, ...phone };
  }

  it.each([false, true])(
    'stays the same while the server has not moved on (edited in between: %s)',
    async (edit) => {
      const { drafts, server } = await requests(8, edit, false);
      expect(drafts).toEqual(Array(8).fill(2));
      expect(exercises(server.now.draft)).toEqual(['squat 8,8', `curl 12,${edit ? 9 : 1}`]);
    },
  );

  it.each([false, true])(
    'is limited when another device saved meanwhile (edited in between: %s)',
    async (edit) => {
      const { drafts, server } = await requests(9, edit, true);
      expect(Math.max(...drafts)).toBe(edit ? 6 : 2);
      expect(exercises(server.now.draft)).toEqual([
        'squat 8,8',
        `curl 12,${edit ? 9 : 1}`,
        'plank 1',
      ]);
    },
  );

  it('sends the drafts after all when a save arrives between reading and sending', async () => {
    const { box, server, open, read, put } = device();
    const sync = open();
    box.link = ['unsent'];
    box.local = workout([curl]);
    await sync.sync();
    const [late] = put.mock.calls[0];
    read.mockImplementationOnce(async () => {
      const before = server.read();
      server.put(late);
      return before;
    });
    box.local = workout([squat, curl, row('press', [5])]);
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(exercises(server.now.draft)).toEqual(['squat 8,8', 'curl 12', 'press 5']);
  });

  it('asks when the last save that arrived is older than the drafts it keeps', async () => {
    const { box, server, open, put } = device();
    const sync = open();
    box.link = Array.from({ length: 5 }, () => 'unsent');
    for (let count = 1; count <= 5; count += 1) {
      box.local = workout([row('curl', [12, count])]);
      await sync.sync();
    }
    server.put(put.mock.calls[0][0]);
    server.now = { revision: 7, draft: workout([row('curl', [12, 1]), row('plank', [1])]) };
    box.local = workout([squat, row('curl', [12, 1])]);
    await sync.sync();
    expect(sync.status).toBe('conflict');
    expect(exercises(box.local)).toContain('squat 8,8');
  });
});

describe('discarding a workout whose first save lost its answer', () => {
  async function startedAndDiscarded() {
    const phone = device();
    phone.server.now = { revision: 5, draft: null };
    phone.box.base = structuredClone(phone.server.now);
    phone.box.link = ['lost'];
    phone.box.local = started;
    const sync = phone.open();
    await sync.sync();
    expect(phone.server.now.draft).not.toBeNull();
    phone.box.local = null;
    return { ...phone, sync };
  }

  it.each([
    ['at once', ['ok'], false],
    ['when that is not sent at first', ['unsent', 'ok'], false],
    ['when that loses its answer too', ['lost', 'ok'], false],
    ['after the app reopened', ['unsent', 'ok'], true],
  ])('ends it on the server %s', async (_, link, reopened) => {
    const phone = await startedAndDiscarded();
    phone.box.link = link.filter((fate) => fate !== 'ok') as typeof phone.box.link;
    let sync = phone.sync;
    for (let attempt = 0; attempt < link.length; attempt += 1) {
      await sync.sync();
      if (reopened) sync = phone.open();
    }
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(phone.box.local).toBeNull();
    expect(phone.server.now.draft).toBeNull();
  });

  it('asks when another device went on with it, also after the app reopened', async () => {
    const { box, server, open, sync } = await startedAndDiscarded();
    const theirs = { revision: 7, draft: workout([squat, row('curl', [12, 10])]) };
    server.now = theirs;
    await sync.sync();
    expect(sync.status).toBe('conflict');
    const again = open();
    await again.sync();
    expect(again.status).toBe('conflict');
    expect(box.local).toBeNull();
    expect(server.now).toEqual(theirs);
  });

  it("takes another device's new workout", async () => {
    const { box, server, sync } = await startedAndDiscarded();
    server.now = { revision: 7, draft: workout([curl], 'another-session') };
    await sync.sync();
    expect(sync.status).toBe('synced');
    expect(box.local).toEqual(server.now.draft);
  });

  it('leaves it to the queue when it was finished instead', async () => {
    const { box, server, put, sync } = await startedAndDiscarded();
    box.queued = SESSION;
    put.mockClear();
    await sync.sync();
    expect(put).not.toHaveBeenCalled();
    expect(box.local).toBeNull();
    expect(server.now.draft).not.toBeNull();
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
