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
import { DASHBOARD_CACHE_KEY, readDashboardCache, readWorkoutCache } from './workoutCache';
import type { Exercise, PersonalRecord, TrackedWorkout } from './types';

class MemoryBackend implements OfflineBackend {
  values = new Map<string, unknown>();
  async update(key: string, change: (record: unknown) => unknown) {
    const next = change(this.values.get(key));
    if (next) await this.put(key, next);
  }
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

function json(body: unknown, headers: Record<string, string> = {}, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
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

describe('workouts read again', () => {
  const session = (id: string, workout_date: string) => ({ id, workout_date }) as TrackedWorkout;
  const recent = session('recent', '2026-09-20');
  const older = session('older', '2026-05-02');
  const oldest = session('oldest', '2025-12-30');
  /** What the server holds, by the window's first day. */
  let windows: Record<string, TrackedWorkout[]>;

  beforeEach(() => {
    windows = { '2026-09-01': [recent], '2026-03-01': [older], '2025-09-01': [oldest] };
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input), 'http://localhost');
      const workouts = windows[url.searchParams.get('start')!];
      if (url.pathname === '/api/calendar') return json([]);
      if (url.pathname !== '/api/workouts/snapshot' || !workouts)
        throw new TypeError(`Unexpected request: ${url}`);
      return json({ revision: null, workouts });
    });
  });

  it('asks for the pieces that were loaded, at the addresses they were loaded from', async () => {
    await api.listWorkouts('2026-09-01', 'one');
    await api.listOlderHistory('2026-03-01', '2026-08-31');
    await api.listOlderHistory('2025-09-01', '2026-02-28');
    const loaded = sent().filter(({ url }) => url.includes('/snapshot'));
    expect(loaded.every(({ url }) => url.includes('include_revision=false'))).toBe(true);
    fetchMock.mockClear();

    const all = await api.listWorkouts('2025-09-01', 'two', '2026-09-01');
    expect(all).toEqual([recent, older, oldest]);
    // The same addresses, so the browser can ask with the labels of the copies it holds.
    expect(sent()).toEqual(loaded);
  });

  it('shows a session another device moved between the pieces once', async () => {
    windows['2026-03-01'] = [session('recent', '2026-08-31'), older];
    const all = await api.listWorkouts('2026-03-01', 'two', '2026-09-01');
    expect(all.map(({ id }) => id)).toEqual(['recent', 'older']);
  });

  it('keeps one whole copy on this device under the revision asked for before', async () => {
    await api.listWorkouts('2025-09-01', 'two', '2026-09-01');
    fetchMock.mockClear();
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    // Current at that revision, although the answers name none, and offline whatever it is.
    const kept = [recent, older, oldest];
    expect(await api.listWorkouts('2025-09-01', 'two', '2026-09-01')).toEqual(kept);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await api.listWorkouts('2025-09-01', 'three', '2026-09-01')).toEqual(kept);
  });

  it('keeps no part of a history of which one piece failed', async () => {
    await api.listWorkouts('2025-09-01', 'one', '2026-09-01');
    const answer = fetchMock.getMockImplementation()!;
    windows['2026-09-01'] = [session('newer', '2026-09-21'), recent];
    fetchMock.mockClear();
    fetchMock.mockImplementation(async (input, init) =>
      String(input).includes('start=2026-03-01') ? json({}, {}, 500) : answer(input, init),
    );
    await expect(api.listWorkouts('2025-09-01', 'two', '2026-09-01')).rejects.toThrow();
    expect((await readWorkoutCache())?.workouts).toEqual([recent, older, oldest]);
    // The browser has the answers of the others, so the next try only has to confirm them.
    expect(asked()).toEqual(['2026-09-01', '2026-03-01', '2025-09-01']);
  });

  /** The first day of each piece asked for so far. */
  const asked = () =>
    sent().map(({ url }) => new URL(url, 'http://localhost').searchParams.get('start'));

  /** Five years more, and answers that wait until `answerOne` lets the longest waiting one go. */
  function longHistory() {
    const waiting: (() => void)[] = [];
    let most = 0;
    fetchMock.mockImplementation(async () => {
      await new Promise<void>((resolve) => {
        waiting.push(resolve);
        most = Math.max(most, waiting.length);
      });
      return json({ revision: null, workouts: [] });
    });
    return {
      answerOne: async () => {
        await vi.waitFor(() => expect(waiting).not.toHaveLength(0));
        waiting.shift()!();
      },
      mostAtOnce: () => most,
    };
  }

  it('asks for two pieces at a time, the newest first', async () => {
    const server = longHistory();
    const read = api.listWorkouts('2021-03-01', 'two', '2026-09-01');
    for (let piece = 0; piece < 12; piece++) await server.answerOne();
    await read;
    expect(server.mostAtOnce()).toBe(2);
    expect(asked()).toHaveLength(12);
    expect(asked()).toEqual(asked().sort().reverse());
  });

  it('stops asking for older months once a newer read has begun', async () => {
    await api.listWorkouts('2025-09-01', 'one', '2026-09-01');
    fetchMock.mockClear();
    const server = longHistory();
    let wanted = true;
    const read = api.listWorkouts('2021-03-01', 'two', '2026-09-01', () => wanted);
    await server.answerOne();
    wanted = false;
    const ended = expect(read).rejects.toThrow('newer read');
    await server.answerOne();
    await ended;
    expect(asked()).toEqual(['2026-09-01', '2026-03-01']);
    expect((await readWorkoutCache())?.revision).toBe('one');
  });

  it('stops asking when the connection is lost', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.listWorkouts('2021-03-01', 'two', '2026-09-01')).rejects.toThrow();
    expect(asked()).toHaveLength(2);
  });
});

describe('member profiles', () => {
  const profile = (id: string) => `/api/sharing/profiles/${id}`;
  const page = '/workouts?offset=0&limit=10';
  const reads = (id: string) => [
    () => api.sharing.profile(id),
    () => api.sharing.workouts(id, 0, 10),
    () => api.sharing.workoutFilters(id),
  ];

  it('asks about the kept copy of your own instead of downloading it', async () => {
    fetchMock.mockImplementation(async (input) =>
      json({ url: String(input) }, { ETag: 'W/"mine"' }),
    );
    const first = await Promise.all(reads('sample-account').map((read) => read()));
    await savedWith(`response:${profile('sample-account')}${page}`, 'W/"mine"');
    // The next visit has the device copies only.
    forgetAnswers();
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => notModified());
    expect(await Promise.all(reads('sample-account').map((read) => read()))).toEqual(first);
    expect(sent().map(({ ifNoneMatch }) => ifNoneMatch)).toEqual(Array(3).fill('W/"mine"'));
  });

  it('never keeps a friend’s, nor your older or filtered sessions', async () => {
    fetchMock.mockImplementation(async () => json({}, { ETag: 'W/"theirs"' }));
    const others = [
      ...reads('sample-friend'),
      () => api.sharing.workouts('sample-account', 10, 10),
      () => api.sharing.workouts('sample-account', 0, 10, { category: 'push' }),
    ];
    for (const read of [...others, ...others]) await read();
    expect(sent().every(({ ifNoneMatch }) => ifNoneMatch === null)).toBe(true);
    expect([...backend.values.keys()].filter((key) => key.includes('profiles'))).toEqual([]);
  });

  it('says that your own could not be read, instead of showing an old one as new', async () => {
    fetchMock.mockImplementation(async () => json({}, { ETag: 'W/"mine"' }));
    await api.sharing.profile('sample-account');
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    // The network's own error, whatever its words.
    await expect(api.sharing.profile('sample-account')).rejects.toBeInstanceOf(TypeError);
  });
});

describe('the saved workouts when an older read answers last', () => {
  const recent = { id: 'recent', workout_date: '2026-10-04' };
  const older = { id: 'older', workout_date: '2025-02-01' };
  /** The next read's answer, sent once `release` is called. */
  const heldAnswer = (revision: string, workouts: unknown[]) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    fetchMock.mockImplementationOnce(async () => {
      await held;
      return json({ revision, workouts });
    });
    return release;
  };
  const newerRead = async () => {
    fetchMock.mockResolvedValueOnce(json({ revision: 'two', workouts: [recent] }));
    await api.listWorkouts('2026-09-01', 'two');
  };
  const savedNow = async () => {
    const saved = await readWorkoutCache();
    return [saved?.revision, saved?.workouts];
  };

  it('keeps those of the newer read', async () => {
    const release = heldAnswer('one', []);
    let wanted = true;
    const first = api.listWorkouts('2026-09-01', 'one', '2026-09-01', () => wanted);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    wanted = false;
    await newerRead();
    expect(await savedNow()).toEqual(['two', [recent]]);
    release();
    await first.catch(() => undefined);
    expect(await savedNow()).toEqual(['two', [recent]]);
  });

  it('keeps them from the whole history too, which still reaches the screen that asked', async () => {
    const release = heldAnswer('one', [older]);
    const whole = api.listWorkouts('2025-01-01', 'one', '2025-01-01');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await newerRead();
    release();
    expect(await whole).toEqual([older]);
    expect(await savedNow()).toEqual(['two', [recent]]);
  });

  it('keeps them when the older ones are already on their way to the device', async () => {
    let writes = 0;
    let store!: () => void;
    const slowDisk = new Promise<void>((resolve) => {
      store = resolve;
    });
    const encrypt = crypto.subtle.encrypt.bind(crypto.subtle);
    const slowly = vi.spyOn(crypto.subtle, 'encrypt').mockImplementation(async (...args) => {
      if (++writes === 1) await slowDisk;
      return encrypt(...args);
    });
    try {
      fetchMock.mockResolvedValueOnce(json({ revision: 'one', workouts: [] }));
      const first = api.listWorkouts('2026-09-01', 'one');
      await vi.waitFor(() => expect(writes).toBe(1));
      await newerRead();
      store();
      await first;
      expect(await savedNow()).toEqual(['two', [recent]]);
    } finally {
      slowly.mockRestore();
    }
  });

  it('goes by when the workouts were asked for, not by who asked for the revision first', async () => {
    // All sessions ask for the revision themselves. Its answer is late, and a save came between.
    const newest = { id: 'newest', workout_date: '2026-10-05' };
    let answerRevision!: (revision: string) => void;
    const revision = new Promise<string>((resolve) => {
      answerRevision = resolve;
    });
    fetchMock.mockImplementationOnce(async () => json({ revision: await revision }));
    const whole = api.listWorkouts('2025-01-01');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const release = heldAnswer('two', [recent]);
    const refresh = api.listWorkouts('2026-09-01', 'two');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    fetchMock.mockResolvedValueOnce(json({ workouts: [newest, recent, older] }));
    answerRevision('three');
    await whole;
    release();
    await refresh;
    expect(await savedNow()).toEqual(['three', [newest, recent, older]]);
  });

  it('goes by the same moment for the time saved with the copy', async () => {
    // As above, with time passing: the copy says when its workouts were asked for, not its revision.
    let answerRevision!: (revision: string) => void;
    const revision = new Promise<string>((resolve) => {
      answerRevision = resolve;
    });
    fetchMock.mockImplementationOnce(async () => json({ revision: await revision }));
    const whole = api.listWorkouts('2025-01-01');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await newerRead();
    await new Promise((resolve) => setTimeout(resolve, 5));
    fetchMock.mockResolvedValueOnce(json({ workouts: [recent, older] }));
    answerRevision('three');
    await whole;
    expect(await savedNow()).toEqual(['three', [recent, older]]);
  });

  it('saves the whole history after a quicker, shorter read of the same revision', async () => {
    let answerRevision!: (revision: string) => void;
    const revision = new Promise<string>((resolve) => {
      answerRevision = resolve;
    });
    fetchMock.mockImplementationOnce(async () => json({ revision: await revision }));
    const whole = api.listWorkouts('2025-01-01');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await newerRead();
    fetchMock.mockResolvedValueOnce(json({ workouts: [recent, older] }));
    answerRevision('two');
    await whole;
    expect(await savedNow()).toEqual(['two', [recent, older]]);
  });

  it('still saves an older read that nothing newer has answered', async () => {
    fetchMock.mockResolvedValueOnce(json({ revision: 'one', workouts: [older] }));
    await api.listWorkouts('2025-01-01', 'one', '2025-01-01');
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await api.listWorkouts('2025-01-01', 'two', '2025-01-01');
    expect(await savedNow()).toEqual(['one', [older]]);
  });
});
