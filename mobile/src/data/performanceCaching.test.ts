import { onlineManager, QueryClient } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { POLL_INTERVALS_MS } from '../../../frontend/src/pollCadence';
import { nextSessionEpoch } from '../session/sessionEpoch';
import { apiGet } from './api';
import { forgetSessionToken, saveSessionToken } from './session';
import {
  authorisedImageHeaders,
  clearAuthorisedImageCache,
  rememberAuthorisedImage,
  useAuthorisedImageSource,
} from './authorisedImage';
import { reportPresenceSocketOpen } from './presenceSocketState';
import { reportServerRevision } from './serverRevision';
import { createTrainingRevisionSync, RESUMED_CHECK_DELAY_MS } from './trainingRevisionSync';

jest.mock('./api', () => ({
  apiOrigin: 'https://relay.test',
  clientVersionHeaders: () => ({ 'X-Relay-Version': '1.0.0' }),
  apiGet: jest.fn(),
}));

const mockImage = {
  clearMemoryCache: jest.fn(async () => true),
  clearDiskCache: jest.fn(async () => true),
};
// Read when used: this file's imports load expo-image before mockImage is set.
jest.mock('expo-image', () => ({
  get Image() {
    return mockImage;
  },
}));

const mockKeychain = new Map<string, string>();
const mockGetItemSpy = jest.fn(async (key: string) => mockKeychain.get(key) ?? null);
jest.mock('expo-secure-store', () => ({
  getItemAsync: (key: string) => mockGetItemSpy(key),
  setItemAsync: async (key: string, value: string) => void mockKeychain.set(key, value),
  deleteItemAsync: async (key: string) => void mockKeychain.delete(key),
}));

describe('createTrainingRevisionSync', () => {
  let changeAppState: (state: AppStateStatus) => void;
  const originalAppState = AppState.currentState;
  let client: QueryClient;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    nextSessionEpoch();
    AppState.currentState = 'active';
    onlineManager.setOnline(true);
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      changeAppState = listener;
      return { remove: jest.fn() };
    });
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  });

  afterEach(() => {
    client.clear();
    jest.useRealTimers();
    jest.restoreAllMocks();
    AppState.currentState = originalAppState;
  });

  test('invalidates training queries only when revision actually changes and suppresses self-echo on local writes', async () => {
    const cancelSpy = jest.spyOn(client, 'cancelQueries');
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');
    const sync = createTrainingRevisionSync(client);
    try {
      // First observation records baseline without spurious refetch.
      sync.noteRevision('rev-1');
      await Promise.resolve();
      expect(invalidateSpy).not.toHaveBeenCalled();

      // Same revision via WS or header is a no-op.
      sync.noteRevision('rev-1');
      reportServerRevision('rev-1');
      await Promise.resolve();
      expect(invalidateSpy).not.toHaveBeenCalled();

      // Local write advances knownRevision without triggering a full training invalidation,
      // and the subsequent WS echo of the same revision is also ignored.
      reportServerRevision('rev-local', undefined, { fromLocalWrite: true });
      sync.noteRevision('rev-local');
      await Promise.resolve();
      expect(invalidateSpy).not.toHaveBeenCalled();

      // Moving to rev-2 from another device cancels in-flight reads then invalidates families.
      sync.noteRevision('rev-2');
      await jest.advanceTimersByTimeAsync(0);
      expect(cancelSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['workouts'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['personal-records'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['body'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['collection'], refetchType: 'all' });

      invalidateSpy.mockClear();
      // Duplicate rev-2 arrival causes zero extra invalidations.
      sync.noteRevision('rev-2');
      await Promise.resolve();
      expect(invalidateSpy).not.toHaveBeenCalled();
    } finally {
      sync.stop();
    }
  });

  test('coalesces foreground resume + reconnect checks and adapts fallback interval to socket state', async () => {
    jest.mocked(apiGet).mockResolvedValue({ revision: 'rev-1' });
    const sync = createTrainingRevisionSync(client);
    let socketOpen = false;
    try {
      sync.noteRevision('rev-1');
      // Socket open: the pushed revision leaves only a slow safety check.
      socketOpen = reportPresenceSocketOpen(socketOpen, true);
      const { connected } = POLL_INTERVALS_MS.training_revision_mobile;
      await jest.advanceTimersByTimeAsync(connected - 1_000);
      expect(apiGet).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(1_000);
      expect(apiGet).toHaveBeenCalledTimes(1);
      expect(apiGet).toHaveBeenCalledWith('/api/workouts/revision');

      // Background -> foreground + immediate reconnect coalesce to a single check, made shortly
      // after, as nothing else reported the revision meanwhile.
      jest.mocked(apiGet).mockClear();
      await jest.advanceTimersByTimeAsync(5_000);
      changeAppState('background');
      changeAppState('active');
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
      await Promise.resolve();
      expect(apiGet).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(RESUMED_CHECK_DELAY_MS);
      expect(apiGet).toHaveBeenCalledTimes(1);

      // When the session check on resume reports the revision, nothing more is asked.
      jest.mocked(apiGet).mockClear();
      await jest.advanceTimersByTimeAsync(5_000);
      changeAppState('background');
      changeAppState('active');
      reportServerRevision('rev-1');
      await jest.advanceTimersByTimeAsync(RESUMED_CHECK_DELAY_MS);
      expect(apiGet).not.toHaveBeenCalled();

      // Socket closes: mobile fallback cadence speeds up to 20s (conserving battery/cellular).
      jest.mocked(apiGet).mockClear();
      socketOpen = reportPresenceSocketOpen(socketOpen, false);
      await jest.advanceTimersByTimeAsync(10_000);
      expect(apiGet).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(10_000);
      expect(apiGet).toHaveBeenCalledTimes(1);
    } finally {
      reportPresenceSocketOpen(socketOpen, false);
      sync.stop();
    }
  });
});

describe('authorisedImage session isolation', () => {
  const origin = 'https://relay.test';
  // Sessions change through the session module, as in the app (which may keep the token it last
  // read until the saved session changes).
  const saveToken = (token: string) => saveSessionToken(origin, token);

  beforeEach(async () => {
    nextSessionEpoch();
    clearAuthorisedImageCache();
    mockKeychain.clear();
    await saveToken('tok-1');
    jest.clearAllMocks();
  });

  test('own images go out with the session token and are cached under their address alone', async () => {
    const url = '/api/profile/photo?v=abc&variant=small';
    const { result } = await renderHook(() => useAuthorisedImageSource(url));
    await waitFor(() => expect(result.current.source).not.toBeNull());
    expect(result.current).toEqual({
      source: {
        uri: `${origin}${url}`,
        headers: { Authorization: 'Bearer tok-1', 'X-Relay-Version': '1.0.0' },
        cacheKey: `${origin}${url}`,
      },
      unavailable: false,
      shared: false,
    });
  });

  test('a session change clears the image caches, and the next session reads its own token', async () => {
    await expect(authorisedImageHeaders()).resolves.toMatchObject({
      Authorization: 'Bearer tok-1',
    });
    nextSessionEpoch();
    clearAuthorisedImageCache();
    expect(mockImage.clearMemoryCache).toHaveBeenCalledTimes(1);
    expect(mockImage.clearDiskCache).toHaveBeenCalledTimes(1);
    await saveToken('tok-2');
    await expect(authorisedImageHeaders()).resolves.toMatchObject({
      Authorization: 'Bearer tok-2',
    });
  });

  test('a token read that answers after the session changed is discarded', async () => {
    let answer!: () => void;
    const gate = new Promise<void>((resolve) => (answer = resolve));
    mockGetItemSpy.mockImplementationOnce(async (key: string) => {
      await gate;
      return mockKeychain.get(key) ?? null;
    });
    const late = authorisedImageHeaders();
    nextSessionEpoch();
    answer();
    await expect(late).resolves.toBeNull();
    await saveToken('tok-2');
    await expect(authorisedImageHeaders()).resolves.toMatchObject({
      Authorization: 'Bearer tok-2',
    });
  });

  test('a just-uploaded photo shows from its file, but never in the next session', async () => {
    const url = '/api/profile/photo?v=new';
    rememberAuthorisedImage(url, 'file:///picked.jpg');
    const first = await renderHook(() => useAuthorisedImageSource(url));
    expect(first.result.current.source).toEqual({ uri: 'file:///picked.jpg' });
    nextSessionEpoch();
    const next = await renderHook(() => useAuthorisedImageSource(url));
    await waitFor(() =>
      expect(next.result.current.source).toMatchObject({ uri: `${origin}${url}` }),
    );
  });

  test('nothing loads without a session, and views are told so', async () => {
    await forgetSessionToken();
    const { result } = await renderHook(() => useAuthorisedImageSource('/api/profile/photo?v=1'));
    await waitFor(() => expect(result.current.unavailable).toBe(true));
    expect(result.current.source).toBeNull();
    await expect(authorisedImageHeaders()).resolves.toBeNull();
  });

  test('the session token is only sent to the API server', async () => {
    const elsewhere = await renderHook(() =>
      useAuthorisedImageSource('https://elsewhere.test/api/profile/photo?v=1'),
    );
    await waitFor(() => expect(elsewhere.result.current.unavailable).toBe(true));
    expect(elsewhere.result.current.source).toBeNull();
    const absolute = `${origin}/api/profile/photo?v=1`;
    const own = await renderHook(() => useAuthorisedImageSource(absolute));
    await waitFor(() => expect(own.result.current.source).toMatchObject({ uri: absolute }));
  });
});

describe('session keychain coalescing and journal fast-path', () => {
  beforeEach(() => {
    mockKeychain.clear();
    mockGetItemSpy.mockClear();
    mockKeychain.set(
      'relay.session',
      JSON.stringify({ origin: 'https://relay.test', token: 'tok-1' }),
    );
  });

  test('coalesces simultaneous sessionToken calls and skips repeat empty journal scans', async () => {
    let sessionMod!: typeof import('./session');
    // The note the phone keeps between launches.
    let noted = false;
    const note = {
      read: () => noted,
      write: (empty: boolean) => {
        noted = empty;
        return true;
      },
    };
    const launch = () =>
      jest.isolateModules(() => {
        sessionMod = jest.requireActual<typeof import('./session')>('./session');
        sessionMod.keepJournalNote(note);
      });
    launch();

    const tokens = await Promise.all([
      sessionMod.sessionToken('https://relay.test'),
      sessionMod.sessionToken('https://relay.test'),
      sessionMod.sessionToken('https://relay.test'),
      sessionMod.sessionToken('https://relay.test'),
    ]);
    expect(tokens).toEqual(['tok-1', 'tok-1', 'tok-1', 'tok-1']);
    expect(mockGetItemSpy).toHaveBeenCalledTimes(1);
    // Later requests reuse it until the session changes.
    await expect(sessionMod.sessionToken('https://relay.test')).resolves.toBe('tok-1');
    expect(mockGetItemSpy).toHaveBeenCalledTimes(1);

    mockGetItemSpy.mockClear();
    expect(await sessionMod.pendingSignOuts('https://relay.test')).toEqual([]);
    expect(mockGetItemSpy).toHaveBeenCalledTimes(33); // 32 slots + legacy once on cold launch

    // Second check uses the known-empty fast path: zero Keychain reads.
    mockGetItemSpy.mockClear();
    expect(await sessionMod.pendingSignOuts('https://relay.test')).toEqual([]);
    expect(mockGetItemSpy).toHaveBeenCalledTimes(0);

    // So does the next launch, from the note the phone keeps.
    expect(noted).toBe(true);
    launch();
    expect(await sessionMod.pendingSignOuts('https://relay.test')).toEqual([]);
    expect(mockGetItemSpy).toHaveBeenCalledTimes(0);

    // Until a sign-out is journaled: then that launch looks again, and finds it.
    await sessionMod.startSignOut('https://relay.test');
    expect(noted).toBe(false);
    launch();
    expect(
      (await sessionMod.pendingSignOuts('https://relay.test')).map((item) => item.token),
    ).toEqual(['tok-1']);
  });

  test('migrating multiple legacy pending sign-outs preserves every entry in separate slots', async () => {
    mockKeychain.set(
      'relay.pending-sign-out',
      JSON.stringify([
        { origin: 'https://relay.test', token: 'old-1' },
        { origin: 'https://relay.test', token: 'old-2' },
      ]),
    );
    let sessionMod!: typeof import('./session');
    jest.isolateModules(() => {
      sessionMod = jest.requireActual<typeof import('./session')>('./session');
    });

    const pending = await sessionMod.pendingSignOuts('https://relay.test');
    expect(pending.map((item) => item.token).sort()).toEqual(['old-1', 'old-2']);
    expect(mockKeychain.has('relay.pending-sign-out')).toBe(false);
  });
});
