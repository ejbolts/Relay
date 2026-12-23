// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { forgetAnswers } from './confirmedAnswers';
import { reportServerReached } from './connectionStatus';
import { LAST_USER_KEY } from './deviceAccount';
import {
  clearOffline,
  readOffline,
  replaceOfflineBackend,
  type OfflineBackend,
} from './offlineStore';
import { DASHBOARD_CACHE_KEY, readDashboardCache } from './workoutCache';
import type { Exercise, PersonalRecord } from './types';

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

const EXERCISES = 'response:/api/exercises';
const RECORDS_PATH = '/api/personal-records?include_blocks=true&include_fresh_start=true';
const bench = { id: 'bench', name: 'Bench press' } as Exercise;
const squat = { id: 'squat', name: 'Back squat' } as Exercise;
const record = { id: 'record-1', exercise_id: 'bench' } as PersonalRecord;
const fetchMock = vi.fn<typeof fetch>();
let backend: MemoryBackend;

function json(body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

const notModified = () => new Response(null, { status: 304, headers: { ETag: 'W/"v1"' } });

function signIn(id = 'sample-account') {
  localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id, display_name: 'Sample Lifter' }));
}

/** The If-None-Match header and cache mode of each request sent so far. */
function sent() {
  return fetchMock.mock.calls.map(([input, init]) => ({
    url: String(input),
    ifNoneMatch: new Headers(init?.headers).get('If-None-Match'),
    cache: init?.cache,
  }));
}

/** Waits until the device copy of `key` carries `etag` (the copy is saved after the answer). */
async function savedWith(key: string, etag: string | undefined) {
  await vi.waitFor(async () =>
    expect((await readOffline(key, 'sample-account'))?.tag?.etag).toBe(etag),
  );
}

beforeEach(() => {
  backend = new MemoryBackend();
  replaceOfflineBackend(backend);
  forgetAnswers();
  localStorage.clear();
  signIn();
  reportServerReached();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('reads against a server without ETags', () => {
  it('never asks "has it changed?" and saves each answer as before', async () => {
    fetchMock.mockImplementation(async () => json([bench]));

    expect(await api.listExercises()).toEqual([bench]);
    await vi.waitFor(async () =>
      expect(await readOffline(EXERCISES, 'sample-account')).toBeTruthy(),
    );
    expect(await api.listExercises()).toEqual([bench]);

    expect(sent()).toEqual([
      { url: '/api/exercises', ifNoneMatch: null, cache: undefined },
      { url: '/api/exercises', ifNoneMatch: null, cache: undefined },
    ]);
    expect((await readOffline(EXERCISES, 'sample-account'))?.tag).toBeUndefined();
  });
});

describe('reads against a server with ETags', () => {
  it('sends the label back and reuses the very same answer when nothing changed', async () => {
    fetchMock.mockResolvedValueOnce(json([bench], { ETag: 'W/"v1"' }));
    const first = await api.listExercises();
    await savedWith(EXERCISES, 'W/"v1"');

    fetchMock.mockResolvedValueOnce(notModified());
    const second = await api.listExercises();

    // The object on screen stays: nothing is parsed again and React keeps the screen as it is.
    expect(second).toBe(first);
    expect(sent()[1]).toEqual({ url: '/api/exercises', ifNoneMatch: 'W/"v1"', cache: 'no-store' });
  });

  it('answers a new visit from the device copy when the server says nothing changed', async () => {
    fetchMock.mockResolvedValueOnce(json([bench], { ETag: 'W/"v1"' }));
    await api.listExercises();
    await savedWith(EXERCISES, 'W/"v1"');
    // A new page: nothing is held in memory, only the device copy and its label.
    forgetAnswers();

    fetchMock.mockResolvedValueOnce(notModified());
    expect(await api.listExercises()).toEqual([bench]);
    expect(sent()[1].ifNoneMatch).toBe('W/"v1"');
  });

  it('replaces the copy and its label when the server has something new', async () => {
    fetchMock.mockResolvedValueOnce(json([bench], { ETag: 'W/"v1"' }));
    await api.listExercises();
    await savedWith(EXERCISES, 'W/"v1"');

    fetchMock.mockResolvedValueOnce(json([bench, squat], { ETag: 'W/"v2"' }));
    expect(await api.listExercises()).toEqual([bench, squat]);
    await savedWith(EXERCISES, 'W/"v2"');
    expect((await readOffline(EXERCISES, 'sample-account'))?.value).toEqual([bench, squat]);

    fetchMock.mockResolvedValueOnce(notModified());
    expect(await api.listExercises()).toEqual([bench, squat]);
    expect(sent()[2].ifNoneMatch).toBe('W/"v2"');
  });

  it('drops the label when the server stops sending one', async () => {
    fetchMock.mockResolvedValueOnce(json([bench], { ETag: 'W/"v1"' }));
    await api.listExercises();
    await savedWith(EXERCISES, 'W/"v1"');

    fetchMock.mockResolvedValueOnce(json([squat]));
    expect(await api.listExercises()).toEqual([squat]);
    await savedWith(EXERCISES, undefined);

    fetchMock.mockResolvedValueOnce(json([squat]));
    await api.listExercises();
    expect(sent()[2].ifNoneMatch).toBeNull();
  });

  it('keeps a label only for the URL it answered', async () => {
    // The saved dashboard is one copy whatever the day; yesterday's label is not sent for today.
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-15T09:00:00'));
      fetchMock.mockResolvedValueOnce(json({ heatmap: [] }, { ETag: 'W/"day-1"' }));
      await api.dashboard('2026-09-01');
      await savedWith(DASHBOARD_CACHE_KEY, 'W/"day-1"');

      vi.setSystemTime(new Date('2026-12-16T09:00:00'));
      fetchMock.mockResolvedValueOnce(json({ heatmap: [] }, { ETag: 'W/"day-2"' }));
      await api.dashboard('2026-09-01');
      fetchMock.mockResolvedValueOnce(notModified());
      await api.dashboard('2026-09-01');
    } finally {
      vi.useRealTimers();
    }

    expect(sent().map((request) => request.ifNoneMatch)).toEqual([null, null, 'W/"day-2"']);
  });

  it('never sends one account’s label for another, or reuses its copy', async () => {
    fetchMock.mockResolvedValueOnce(json([bench], { ETag: 'W/"v1"' }));
    await api.listExercises();
    await savedWith(EXERCISES, 'W/"v1"');

    signIn('other-account');
    fetchMock.mockResolvedValueOnce(json([squat], { ETag: 'W/"other"' }));
    expect(await api.listExercises()).toEqual([squat]);
    expect(sent()[1].ifNoneMatch).toBeNull();
  });

  it('forgets every label on sign-out', async () => {
    fetchMock.mockResolvedValueOnce(json([bench], { ETag: 'W/"v1"' }));
    await api.listExercises();
    await savedWith(EXERCISES, 'W/"v1"');

    await clearOffline();
    fetchMock.mockResolvedValueOnce(json([bench], { ETag: 'W/"v1"' }));
    await api.listExercises();
    expect(sent()[1].ifNoneMatch).toBeNull();
  });

  it('reads in full when the copy it asked about can no longer be read', async () => {
    fetchMock.mockResolvedValueOnce(json([bench], { ETag: 'W/"v1"' }));
    await api.listExercises();
    await savedWith(EXERCISES, 'W/"v1"');
    forgetAnswers();
    // The copy is damaged (its label no longer matches what was encrypted with it).
    const stored = backend.values.get(EXERCISES) as { tag: { etag: string; path: string } };
    backend.values.set(EXERCISES, { ...stored, tag: { ...stored.tag, etag: 'W/"v9"' } });

    fetchMock.mockResolvedValueOnce(notModified());
    fetchMock.mockResolvedValueOnce(json([squat], { ETag: 'W/"v2"' }));
    expect(await api.listExercises()).toEqual([squat]);
    expect(sent().map((request) => request.ifNoneMatch)).toEqual([null, 'W/"v9"', null]);
  });

  it('does not keep labels that cannot be sent back', async () => {
    fetchMock.mockResolvedValueOnce(json([bench], { ETag: 'not-quoted' }));
    await api.listExercises();
    await vi.waitFor(async () =>
      expect(await readOffline(EXERCISES, 'sample-account')).toBeTruthy(),
    );
    expect((await readOffline(EXERCISES, 'sample-account'))?.tag).toBeUndefined();
  });
});

describe('copies the app opens with', () => {
  it('stay the answer when the server confirms them', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/exercises') return json([bench], { ETag: 'W/"ex-1"' });
      if (url === RECORDS_PATH) return json([record], { ETag: 'W/"pr-1"' });
      if (url.startsWith('/api/workouts/snapshot'))
        return json({ revision: 'rev-1', workouts: [] });
      if (url === '/api/body-measurements') return json([]);
      if (url.startsWith('/api/dashboard')) return json({ heatmap: [] }, { ETag: 'W/"dash-1"' });
      throw new TypeError(`Unexpected request: ${url}`);
    });
    await Promise.all([
      api.listExercises(),
      api.listPersonalRecords(),
      api.listWorkouts('2026-09-01', 'rev-1'),
      api.listBodyMeasurements(),
      api.dashboard(),
    ]);
    await savedWith(`response:${RECORDS_PATH}`, 'W/"pr-1"');
    await savedWith(DASHBOARD_CACHE_KEY, 'W/"dash-1"');
    await api.rememberStartupData('rev-1', '2026-12-16');
    // The next visit opens with the device copies.
    forgetAnswers();
    const saved = await api.savedStartupData('2026-09-01');
    const dashboard = await readDashboardCache();
    expect(saved?.personalRecords).toEqual([record]);

    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => notModified());
    // The server's "not modified" hands back the objects already on screen.
    expect(await api.listPersonalRecords()).toBe(saved?.personalRecords);
    expect(await api.listExercises()).toBe(saved?.exercises);
    expect(await api.dashboard()).toBe(dashboard);
    expect(
      sent()
        .map((request) => request.ifNoneMatch)
        .sort(),
    ).toEqual(['W/"dash-1"', 'W/"ex-1"', 'W/"pr-1"']);
  });
});

describe('Home’s reads at an opening', () => {
  const WINDOW = '2026-09-01';

  /** Reads Home's data once, saving each copy (with the server's labels, if it sends any). */
  async function openOnce(labels: boolean) {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const tag = (etag: string): Record<string, string> => (labels ? { ETag: etag } : {});
      if (url === '/api/exercises') return json([bench], tag('W/"ex-1"'));
      if (url === RECORDS_PATH) return json([record], tag('W/"pr-1"'));
      if (url.startsWith('/api/dashboard')) return json({ heatmap: [] }, tag('W/"dash-1"'));
      throw new TypeError(`Unexpected request: ${url}`);
    });
    await Promise.all([api.listExercises(), api.listPersonalRecords(), api.dashboard(WINDOW)]);
    await savedWith(`response:${RECORDS_PATH}`, labels ? 'W/"pr-1"' : undefined);
    await savedWith(DASHBOARD_CACHE_KEY, labels ? 'W/"dash-1"' : undefined);
    await savedWith(EXERCISES, labels ? 'W/"ex-1"' : undefined);
    await api.rememberStartupData('rev-1', '2026-12-16');
    // The next visit: nothing held in memory, and the server not yet asked anything.
    forgetAnswers();
    fetchMock.mockReset();
  }

  it('wait for the revision when this device has no labelled copies (a server without ETags)', async () => {
    await openOnce(false);
    const early = api.startOpeningReads(WINDOW);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetchMock).not.toHaveBeenCalled();

    const load = vi.fn(async () => [record]);
    expect(await early.take('records', 'rev-1', WINDOW, load)).toEqual([record]);
    expect(load).toHaveBeenCalledOnce();
  });

  it('start at once and stand for the revision when it has not moved', async () => {
    await openOnce(true);
    fetchMock.mockImplementation(async () => notModified());
    const early = api.startOpeningReads(WINDOW);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));

    const load = vi.fn(async () => [] as PersonalRecord[]);
    expect(await early.take('records', 'rev-1', WINDOW, load)).toEqual([record]);
    expect(await early.take('exercises', 'rev-1', WINDOW, vi.fn())).toEqual([bench]);
    expect(load).not.toHaveBeenCalled();
    expect(
      sent()
        .map((request) => request.ifNoneMatch)
        .sort(),
    ).toEqual(['W/"dash-1"', 'W/"ex-1"', 'W/"pr-1"']);
  });

  it('are read again once the revision is known when it moved meanwhile', async () => {
    await openOnce(true);
    fetchMock.mockImplementation(async () => notModified());
    const early = api.startOpeningReads(WINDOW);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));

    // A change landed: an early read may have run just before it.
    const load = vi.fn(() => api.listPersonalRecords());
    expect(await early.take('records', 'rev-2', WINDOW, load)).toEqual([record]);
    expect(load).toHaveBeenCalledOnce();
    // The second read asks with the label the first one confirmed: a short answer.
    expect(sent()[3]).toMatchObject({ url: RECORDS_PATH, ifNoneMatch: 'W/"pr-1"' });
  });

  it('stand as they are when no revision is known (offline or using saved data)', async () => {
    await openOnce(true);
    fetchMock.mockImplementation(async () => notModified());
    const early = api.startOpeningReads(WINDOW);
    const load = vi.fn();
    expect(await early.take('records', null, WINDOW, load)).toEqual([record]);
    expect(load).not.toHaveBeenCalled();
  });

  it('are not used for another window', async () => {
    await openOnce(true);
    fetchMock.mockImplementation(async () => notModified());
    const early = api.startOpeningReads(WINDOW);
    const load = vi.fn(async () => [] as PersonalRecord[]);
    expect(await early.take('records', 'rev-1', '2026-06-01', load)).toEqual([]);
    expect(load).toHaveBeenCalledOnce();
  });
});
