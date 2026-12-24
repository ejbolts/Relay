// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { useActiveWorkoutSync } from './activeWorkoutSync';
import type { SharedWorkoutSnapshot } from './activeWorkoutSynchronizer';
import { endExpiredSession } from './authSession';
import {
  clearAfterAccountDeletion,
  clearUserDeviceData,
  endedSessionAccount,
  hasUnsentChanges,
  reconcileSignedInUser,
  rememberUser,
  signOutAndClear,
} from './sessionCleanup';
import { BODY_MEASUREMENT_QUEUE_KEY } from './bodyMeasurementQueue';
import {
  addFinishedWorkout,
  readFinishedWorkouts,
  type FinishedWorkout,
} from './finishedWorkoutQueue';
import { LIVE_REST_TIMER_KEY } from './liveRestTimer';
import { addPendingComment, pendingComment, readPendingComments } from './pendingCommentQueue';
import { PENDING_REACTIONS_KEY } from './pendingReactionQueue';
import type { User } from './types';
import { noteUnansweredDraftSave, readUnansweredDraftSaves } from './unansweredDraftSaves';
import {
  clearActiveWorkoutDraft,
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';

// The whole path of a live workout whose save got no answer, through the browser's real sync and
// sign-out, against a small stand-in for the server.

vi.mock('./presence', () => ({
  isPresenceConnected: () => true,
  onPresenceConnectionChange: () => () => undefined,
}));

const user = (id: string): User => ({
  id,
  username: id,
  display_name: id,
  is_admin: false,
  can_upload_videos: true,
  created_at: '2026-10-01T10:00:00Z',
});

const row = (key: string) =>
  ({
    key,
    exerciseId: key,
    notes: '',
    machinePhotoIds: [],
    supersetKey: null,
    isComplete: false,
    sets: [{ key: `${key}-1`, weight_kg: 80, reps: 8, notes: null, completed: true }],
  }) as unknown as ActiveWorkoutDraft['movements'][number];

const startedAt = Date.parse('2026-12-24T10:00:00Z');
const workout = (...keys: string[]): ActiveWorkoutDraft => ({
  version: 1,
  clientSessionId: '6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c',
  startedAt,
  updatedAt: startedAt,
  lastActiveAt: startedAt,
  name: 'Sample legs',
  workoutDate: '2026-12-24',
  category: 'lower',
  notes: '',
  movements: keys.map(row),
});

let server: SharedWorkoutSnapshot;
/** What happens to the next saves; past these, every save is answered. */
let link: ('answer lost' | 'never arrives')[];
let online: boolean;
let root: Root | null;

const onPhone = () => readActiveWorkoutDraft()?.movements.map((item) => item.key) ?? null;
const onServer = () => server.draft?.movements.map((item) => item.key) ?? null;
const deps = { storage: localStorage, clearCache: () => Promise.resolve() };
const signOut = () =>
  signOutAndClear({
    ...deps,
    releasePush: () => Promise.resolve(),
    logout: () => Promise.resolve(),
  });

function Sync() {
  useActiveWorkoutSync('a');
  return null;
}

async function openApp() {
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(<Sync />));
  await act(async () => vi.advanceTimersByTimeAsync(0));
}

async function closeApp() {
  await act(async () => root?.unmount());
  root = null;
}

/** Changes the workout as the logger does, and lets the sync send it. */
async function change(draft: ActiveWorkoutDraft | null, send = true) {
  await act(async () => {
    if (draft) writeActiveWorkoutDraft(draft);
    else clearActiveWorkoutDraft();
    if (send) await vi.advanceTimersByTimeAsync(400);
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ now: startedAt + 60_000 });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  server = { revision: 5, draft: workout('squat', 'curl') };
  link = [];
  online = true;
  vi.spyOn(api, 'activeWorkout').mockImplementation(async () => {
    if (!online) throw new TypeError('Failed to fetch');
    return structuredClone(server);
  });
  vi.spyOn(api, 'syncActiveWorkout').mockImplementation(async (sent) => {
    const fate = link.shift();
    if (!online || fate === 'never arrives') throw new TypeError('Failed to fetch');
    if (sent.revision !== server.revision) return { ...structuredClone(server), conflict: true };
    server = { revision: server.revision + 1, draft: structuredClone(sent.draft) };
    if (fate === 'answer lost') throw new TypeError('Request timed out');
    return { ...structuredClone(server), conflict: false };
  });
  rememberUser(user('a'), localStorage);
  await openApp();
  expect(onPhone()).toEqual(['squat', 'curl']);
});

afterEach(async () => {
  await closeApp();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Removes the squat, loses the answer, and undoes it before the next sync. */
async function undoAfterLostAnswer() {
  link = ['answer lost'];
  await change(workout('curl'));
  expect(onServer()).toEqual(['curl']);
  await change(workout('squat', 'curl'), false);
}

describe('signing out after an Undo, before the next successful sync', () => {
  it('asks, keeps the workout, and sends it when the same account signs back in', async () => {
    expect(hasUnsentChanges()).toBe(false);
    await undoAfterLostAnswer();
    expect(hasUnsentChanges()).toBe(true);

    await closeApp();
    await signOut();
    expect(onPhone()).toEqual(['squat', 'curl']);

    await reconcileSignedInUser(user('a'), deps);
    await openApp();
    expect(onPhone()).toEqual(['squat', 'curl']);
    expect(onServer()).toEqual(['squat', 'curl']);
    expect(hasUnsentChanges()).toBe(false);
  });

  it('still asks after a reload with no connection', async () => {
    await undoAfterLostAnswer();
    online = false;
    await closeApp();
    await openApp();
    expect(hasUnsentChanges()).toBe(true);
  });

  it('keeps it when the session expires or is ended from another device', async () => {
    await undoAfterLostAnswer();
    await closeApp();
    const { state, cleaned } = endExpiredSession(deps);
    await cleaned;
    expect(state).toMatchObject({ notice: 'signed-out-workout-saved', username: 'a' });

    await reconcileSignedInUser(user('a'), deps);
    await openApp();
    expect(onServer()).toEqual(['squat', 'curl']);
  });

  it('never shows it to another account', async () => {
    await undoAfterLostAnswer();
    await closeApp();
    await signOut();
    await reconcileSignedInUser(user('b'), deps);
    expect(onPhone()).toBeNull();
  });
});

describe('deleting the account', () => {
  const comment = (userId: string) =>
    pendingComment(
      { id: `from-${userId}`, userId, workoutId: 'w1', body: `By ${userId}`, now: startedAt },
      null,
    );
  /** What is stored under a key of its own for each account, and for the device. */
  const perAccount = (id: string) => [
    `relay:finished-workout:v1:${id}`,
    `relay:tips:v1:${id}`,
    `relay:tips:sync-hold:v1:${id}`,
    `gym-logger-release-seen:${id}:1.4.0`,
    `gym-logger-body-figure:${id}`,
  ];
  const kept = ['gym-logger-colour-mode', `${BODY_MEASUREMENT_QUEUE_KEY}.held`];

  // The server also closes the socket, and the app may hear that before the answer.
  it.each([false, true])(
    'leaves nothing of it here, only of others (session seen to end first: %s)',
    async (endedFirst) => {
      await undoAfterLostAnswer();
      await closeApp();
      for (const id of ['a', 'b']) {
        addPendingComment(localStorage, comment(id));
        for (const key of perAccount(id)) localStorage.setItem(key, '1');
      }
      localStorage.setItem(LIVE_REST_TIMER_KEY, '{}');
      localStorage.setItem(BODY_MEASUREMENT_QUEUE_KEY, '{"owner":"a","changes":[{}]}');
      for (const key of kept) localStorage.setItem(key, 'kept');

      if (endedFirst) await endExpiredSession(deps).cleaned;
      await clearAfterAccountDeletion('a', { ...deps, releasePush: () => Promise.resolve() });

      expect(Object.keys(localStorage).sort()).toEqual(
        [...perAccount('b'), ...kept, 'relay.pending-comments.v1'].sort(),
      );
      expect(readPendingComments(localStorage, 'a')).toEqual([]);
      expect(readPendingComments(localStorage, 'b')).toHaveLength(1);
    },
  );

  it('keeps the notes of another account’s unanswered saves', async () => {
    noteUnansweredDraftSave('b', { revision: 3, draft: workout('row') });
    await clearAfterAccountDeletion('a', { ...deps, releasePush: () => Promise.resolve() });
    expect(readUnansweredDraftSaves()?.userId).toBe('b');
  });

  /** Another account signs in here and leaves a workout, a comment and a rest behind, unsent. */
  const usedByAnother = async () => {
    await endExpiredSession(deps).cleaned;
    await reconcileSignedInUser(user('b'), deps);
    writeActiveWorkoutDraft(workout('plank'), localStorage);
    addPendingComment(localStorage, comment('b'));
    localStorage.setItem(LIVE_REST_TIMER_KEY, '{}');
  };
  const heldForAnother = () => [
    readActiveWorkoutDraft(localStorage)?.movements.map(({ exerciseId }) => exerciseId),
    readPendingComments(localStorage, 'b').length,
    localStorage.getItem(LIVE_REST_TIMER_KEY),
  ];

  it('leaves another account’s unsent work alone when the answer comes after its session', async () => {
    addPendingComment(localStorage, comment('a'));
    await usedByAnother();
    await endExpiredSession(deps).cleaned;
    await clearAfterAccountDeletion('a', { ...deps, releasePush: () => Promise.resolve() });
    expect(heldForAnother()).toEqual([['plank'], 1, '{}']);
    expect(readPendingComments(localStorage, 'a')).toEqual([]);
  });

  it('clears at once, without waiting for the push subscription', async () => {
    addPendingComment(localStorage, comment('a'));
    let released!: () => void;
    const clearing = clearAfterAccountDeletion('a', {
      ...deps,
      releasePush: () => new Promise<void>((resolve) => (released = resolve)),
    });
    await act(async () => Promise.resolve());
    expect(readPendingComments(localStorage, 'a')).toEqual([]);

    await usedByAnother();
    released();
    await clearing;
    expect(heldForAnother()).toEqual([['plank'], 1, '{}']);
  });
});

describe('two open tabs whose session ends at the same moment', () => {
  it('always leaves the second one the account, so it keeps the workout', async () => {
    await undoAfterLostAnswer();
    const seenByOtherTab: (string | undefined)[] = [];
    const watched = new Proxy(localStorage, {
      get: (target, key) => {
        const value = Reflect.get(target, key) as unknown;
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          const result = (value as (...rest: unknown[]) => unknown).apply(target, args);
          if (key === 'setItem' || key === 'removeItem')
            seenByOtherTab.push(endedSessionAccount(localStorage)?.id);
          return result;
        };
      },
    });
    await clearUserDeviceData({ ...deps, storage: watched }, { keepUnsyncedWorkout: true });
    expect(new Set(seenByOtherTab)).toEqual(new Set(['a']));
  });
});

describe('signing out with everything sent', () => {
  it('does not ask, and clears the workout the server holds', async () => {
    await change(workout('squat', 'curl', 'plank'));
    expect(onServer()).toEqual(['squat', 'curl', 'plank']);
    expect(hasUnsentChanges()).toBe(false);
    await closeApp();
    await signOut();
    expect(onPhone()).toBeNull();
  });

  it('does not ask once the next sync has sent the workout after a lost answer', async () => {
    await undoAfterLostAnswer();
    await act(async () => vi.advanceTimersByTimeAsync(400));
    expect(onServer()).toEqual(['squat', 'curl']);
    expect(hasUnsentChanges()).toBe(false);
  });

  it('does not ask once the server turns out never to have got the save that was undone', async () => {
    link = ['never arrives'];
    await change(workout('curl'));
    await change(workout('squat', 'curl'), false);
    expect(hasUnsentChanges()).toBe(true);
    await act(async () => vi.advanceTimersByTimeAsync(400));
    expect(hasUnsentChanges()).toBe(false);

    // A later save that gets no answer counts again.
    link = ['answer lost'];
    await change(workout('curl'));
    await change(workout('squat', 'curl'), false);
    expect(hasUnsentChanges()).toBe(true);
  });

  it('does not ask for a workout that was discarded here', async () => {
    link = ['answer lost'];
    await change(workout('curl'));
    await change(null);
    expect(server.draft).toBeNull();
    expect(hasUnsentChanges()).toBe(false);
  });
});

it('removes the deleted account’s held check-ins even after a second sign-in', async () => {
  await closeApp();
  const key = BODY_MEASUREMENT_QUEUE_KEY;
  const queue = (owner: string, weight: number) => {
    const date = '2026-12-24';
    const payload = { measurement_date: date, weight_kg: weight, body_fat_pct: null, notes: null };
    const change = { token: owner, date, createdAt: new Date(startedAt).toISOString(), payload };
    return JSON.stringify({ owner, changes: [change] });
  };
  localStorage.setItem(key, queue('a', 80));
  await endExpiredSession(deps).cleaned;
  await reconcileSignedInUser(user('b'), deps);
  const held = () => JSON.parse(localStorage.getItem(key + '.held') ?? '{}');
  expect(held().a).toBeDefined();
  const waiting = queue('b', 65);
  localStorage.setItem(key, waiting);
  await endExpiredSession(deps).cleaned;
  await clearAfterAccountDeletion('a', { ...deps, releasePush: () => Promise.resolve() });
  expect(localStorage.getItem(key)).toBe(waiting);
  expect(held().a).toBeUndefined();
});

describe('unsent work of several accounts on one device', () => {
  /** Leaves a check-in, a reaction and a finished workout of the account signed in here unsent. */
  const leavesWork = (owner: string) => {
    localStorage.setItem(BODY_MEASUREMENT_QUEUE_KEY, JSON.stringify({ owner, changes: [owner] }));
    localStorage.setItem(PENDING_REACTIONS_KEY, JSON.stringify({ owner, items: { [owner]: {} } }));
    const finished = { ...workout('squat'), clientSessionId: crypto.randomUUID() };
    const payload = {
      client_session_id: finished.clientSessionId,
      name: finished.name,
      workout_date: finished.workoutDate,
      category: finished.category,
      notes: null,
      duration_minutes: 15,
      start_time: null,
      end_time: null,
      movements: [
        {
          exercise_id: 'squat',
          notes: null,
          machine_photo_ids: [],
          sets: [{ reps: 8, weight_kg: 80, completed: true }],
        },
      ],
    };
    const pendingSave = { userId: owner, finishedAt: startedAt, workoutId: null, payload };
    addFinishedWorkout({ ...finished, pendingSave } as unknown as FinishedWorkout, localStorage);
  };
  /** Whose check-ins, reactions and finished workouts the account signed in here has. */
  const work = () => [
    ...[BODY_MEASUREMENT_QUEUE_KEY, PENDING_REACTIONS_KEY].map(
      (key) => JSON.parse(localStorage.getItem(key) ?? 'null')?.owner,
    ),
    ...readFinishedWorkouts(localStorage).map((item) => item.pendingSave.userId),
  ];
  /** Each account signs in, leaves work unsent and has its session end. */
  const useDevice = async (...accounts: string[]) => {
    await closeApp();
    for (const account of accounts) {
      await reconcileSignedInUser(user(account), deps);
      leavesWork(account);
      await endExpiredSession(deps).cleaned;
    }
  };
  const signsIn = async (account: string) => {
    await reconcileSignedInUser(user(account), deps);
    return work();
  };

  it.each([
    ['the last one here', ['b', 'a']],
    ['followed by another', ['a', 'b']],
    ['followed by two others', ['a', 'b', 'c']],
  ])('removes only the deleted account’s, %s', async (_, accounts) => {
    await useDevice(...accounts);
    await clearAfterAccountDeletion('a', { ...deps, releasePush: () => Promise.resolve() });
    const left = Object.keys(localStorage).map((key) => localStorage.getItem(key));
    expect(left.join()).not.toMatch(/"a"/);
    for (const other of accounts.filter((account) => account !== 'a'))
      expect(await signsIn(other)).toEqual([other, other, other]);
  });

  it('gives every account its own back after its session only expired', async () => {
    await useDevice('a', 'b', 'c');
    for (const account of ['a', 'b', 'c'])
      expect(await signsIn(account)).toEqual([account, account, account]);
  });
});
