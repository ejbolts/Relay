// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import {
  cachedCollection,
  prefetchCollection,
  refreshCollection,
  resetCollectionStore,
  savedCollection,
  subscribeCollection,
  updateCollection,
} from './collectionStore';
import { reportServerReached } from './connectionStatus';
import { LAST_USER_KEY } from './deviceAccount';
import { clearOffline, replaceOfflineBackend, type OfflineBackend } from './offlineStore';
import type { ProfileBadges, ProfileBorders, ProfileCollection } from './types';

class MemoryBackend implements OfflineBackend {
  values = new Map<string, unknown>();
  async get(key: string) {
    return this.values.get(key);
  }
  async put(key: string, value: unknown) {
    this.values.set(key, value);
  }
  async delete(keys: string[]) {
    for (const key of keys) this.values.delete(key);
  }
  async clear() {
    this.values.clear();
  }
}

const borders = (selected: string | null = null): ProfileBorders => ({
  selected,
  sex: null,
  borders: [
    {
      key: 'first-steps',
      name: 'First Steps',
      group: 'Consistency',
      rarity: 'common',
      requirement: 'Log 5 workouts',
      unlocked: true,
      progress: null,
      needs_sex: false,
    },
  ],
});
const badges: ProfileBadges = { pinned: [], badges: [] };
const collection = (selected: string | null = null): ProfileCollection => ({
  borders: borders(selected),
  badges,
});

const fetchMock = vi.fn<typeof fetch>();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function signIn(id = 'sample-account') {
  localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id, display_name: 'Sample Lifter' }));
}

let device: MemoryBackend;

/** Waits for the device copy a refresh saves without waiting on it, however long that takes. */
const settle = () =>
  vi.waitFor(() => expect(device.values.has('profile-collection-v1')).toBe(true), {
    timeout: 4_000,
    interval: 5,
  });

beforeEach(() => {
  device = new MemoryBackend();
  replaceOfflineBackend(device);
  localStorage.clear();
  signIn();
  reportServerReached();
  resetCollectionStore();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('api.profileCollection', () => {
  it('reads both lists in one request', async () => {
    fetchMock.mockResolvedValue(json(collection()));
    await expect(api.profileCollection()).resolves.toEqual(collection());
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual(['/api/profile/collection']);
  });

  it('asks an older server for each list when it has no collection read', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/profile/collection') return json({ detail: 'Not Found' }, 404);
      if (url === '/api/profile/borders') return json(borders('first-steps'));
      if (url === '/api/profile/badges') return json(badges);
      throw new TypeError(`Unexpected request: ${url}`);
    });
    await expect(api.profileCollection()).resolves.toEqual(collection('first-steps'));
  });

  it('reports any other failure', async () => {
    fetchMock.mockResolvedValue(json({ error: { message: 'Busy' } }, 500));
    await expect(api.profileCollection()).rejects.toThrow('Busy');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks for a week's collection progress", async () => {
    const progress = { start: '2026-12-07', end: '2026-12-13', earned: [], progressed: [] };
    fetchMock.mockResolvedValue(json(progress));
    await expect(api.collectionProgress('2026-12-07', '2026-12-13')).resolves.toEqual(progress);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      '/api/profile/collection/progress?start=2026-12-07&end=2026-12-13',
    );
  });
});

describe('the kept collection', () => {
  it('keeps the last read in memory and on the device for the next start', async () => {
    vi.spyOn(api, 'profileCollection').mockResolvedValue(collection('first-steps'));
    expect(cachedCollection()).toBeNull();
    await refreshCollection();
    expect(cachedCollection()).toEqual(collection('first-steps'));
    await settle();

    // A new page load starts with nothing in memory, then reads the device copy.
    resetCollectionStore();
    expect(cachedCollection()).toBeNull();
    await expect(savedCollection()).resolves.toEqual(collection('first-steps'));
    expect(cachedCollection()).toEqual(collection('first-steps'));
  });

  it("never shows one account's copy to another", async () => {
    vi.spyOn(api, 'profileCollection').mockResolvedValue(collection('first-steps'));
    await refreshCollection();
    await settle();
    signIn('another-account');
    expect(cachedCollection()).toBeNull();
    resetCollectionStore();
    await expect(savedCollection()).resolves.toBeNull();
  });

  it('forgets the copy when the device cache is cleared on sign-out', async () => {
    vi.spyOn(api, 'profileCollection').mockResolvedValue(collection());
    await refreshCollection();
    await settle();
    await clearOffline();
    expect(cachedCollection()).toBeNull();
    await expect(savedCollection()).resolves.toBeNull();
  });

  it('shares one read between callers and tells listeners about it', async () => {
    let answer: (value: ProfileCollection) => void = () => undefined;
    const read = vi
      .spyOn(api, 'profileCollection')
      .mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const heard = vi.fn();
    const stop = subscribeCollection(heard);
    const first = refreshCollection();
    const second = refreshCollection();
    expect(read).toHaveBeenCalledTimes(1);
    answer(collection());
    await expect(Promise.all([first, second])).resolves.toEqual([collection(), collection()]);
    expect(heard).toHaveBeenCalledWith(collection());
    stop();
  });

  it('keeps a change made while a read was under way', async () => {
    vi.spyOn(api, 'profileCollection').mockResolvedValueOnce(collection());
    await refreshCollection();
    let answer: (value: ProfileCollection) => void = () => undefined;
    vi.spyOn(api, 'profileCollection').mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    const reading = refreshCollection();
    updateCollection((current) => ({
      ...current,
      borders: { ...current.borders, selected: 'first-steps' },
    }));
    // The read began before the border was worn, so it can't take it off again.
    answer(collection());
    await expect(reading).resolves.toEqual(collection('first-steps'));
    expect(cachedCollection()?.borders.selected).toBe('first-steps');
  });

  it('starts a new read when one is asked for after a change', async () => {
    vi.spyOn(api, 'profileCollection').mockResolvedValueOnce(collection());
    await refreshCollection();
    const answers: ((value: ProfileCollection) => void)[] = [];
    const read = vi
      .spyOn(api, 'profileCollection')
      .mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    read.mockClear();
    const before = refreshCollection();
    updateCollection((current) => ({
      ...current,
      borders: { ...current.borders, selected: 'first-steps' },
    }));
    // The first read can't answer for after the change, so this one asks the server again.
    const after = refreshCollection();
    expect(read).toHaveBeenCalledTimes(2);
    const fresh = { ...collection('first-steps'), badges: { pinned: ['first-pr'], badges: [] } };
    answers[1](fresh);
    await expect(after).resolves.toEqual(fresh);
    answers[0](collection());
    await expect(before).resolves.toEqual(fresh);
    expect(cachedCollection()).toEqual(fresh);
  });

  it('prefetches without reporting a failure, keeping the copy', async () => {
    vi.spyOn(api, 'profileCollection').mockResolvedValueOnce(collection('first-steps'));
    await prefetchCollection();
    vi.spyOn(api, 'profileCollection').mockRejectedValue(new TypeError('offline'));
    await expect(prefetchCollection()).resolves.toBeUndefined();
    expect(cachedCollection()).toEqual(collection('first-steps'));
  });

  it('keeps nothing without a signed-in account', async () => {
    localStorage.clear();
    vi.spyOn(api, 'profileCollection').mockResolvedValue(collection());
    await expect(refreshCollection()).resolves.toEqual(collection());
    expect(cachedCollection()).toBeNull();
  });
});
