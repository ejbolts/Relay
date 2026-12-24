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
  hasUnsentChanges,
  reconcileSignedInUser,
  rememberUser,
  signOutAndClear,
} from './sessionCleanup';
import type { User } from './types';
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

  it('never shows it to another account, and deleting the account removes it', async () => {
    await undoAfterLostAnswer();
    await closeApp();
    await signOut();
    await reconcileSignedInUser(user('b'), deps);
    expect(onPhone()).toBeNull();

    writeActiveWorkoutDraft(workout('squat'));
    await clearAfterAccountDeletion({ ...deps, releasePush: () => Promise.resolve() });
    expect(onPhone()).toBeNull();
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
