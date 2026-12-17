import { QueryClient } from '@tanstack/react-query';
import { memoryKv } from '../../testing/memoryKvStore';
import { forgetOfflineQueries, saveOfflineQueries, seedOfflineQueries } from './offlineQueries';

jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../../testing/memoryKvStore'));

const clients: QueryClient[] = [];
function newClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  clients.push(client);
  return client;
}

beforeEach(() => memoryKv.clear());
afterEach(() => clients.splice(0).forEach((client) => client.clear()));

async function load(client: QueryClient, queryKey: unknown[], data: unknown) {
  await client.fetchQuery({ queryKey, queryFn: async () => data });
}

test('kept queries come back for the same account after the app closes, marked stale', async () => {
  const first = newClient();
  const stop = saveOfflineQueries(first, 'u1');
  await load(first, ['exercises'], [{ id: 'bench' }]);
  await load(first, ['training-preferences'], { preferred_weight_unit: 'lb' });
  await load(first, ['personal-records'], [{ id: 'pr1' }]);
  await load(first, ['body', 'goals'], [{ id: 'g1', target_weight_kg: 75 }]);
  await load(first, ['body', 'measurements'], [{ id: 'm1', weight_kg: 80 }]);
  await load(first, ['workouts', 'training-blocks'], { blocks: [] });
  await load(first, ['workouts', 'cardio'], { sessions: [] });
  await load(first, ['workouts', 'progress', 'library', 'all'], [{ exercise_id: 'bench' }]);
  await load(first, ['settings', 'workout-auto-save'], { workout_auto_save_minutes: 90 });
  await load(first, ['social', 'profile', 'alex'], { id: 'alex' });
  stop();

  const next = newClient();
  seedOfflineQueries(next, 'u1');
  expect(next.getQueryData(['exercises'])).toEqual([{ id: 'bench' }]);
  expect(next.getQueryData(['training-preferences'])).toEqual({ preferred_weight_unit: 'lb' });
  expect(next.getQueryData(['personal-records'])).toEqual([{ id: 'pr1' }]);
  expect(next.getQueryData(['body', 'goals'])).toEqual([{ id: 'g1', target_weight_kg: 75 }]);
  // Body measurements have their own queue-aware local store (bodyCheckInQueue) and are not
  // duplicated in offlineQueries so stale copies cannot mask queued check-ins.
  expect(next.getQueryData(['body', 'measurements'])).toBeUndefined();
  expect(next.getQueryData(['workouts', 'training-blocks'])).toEqual({ blocks: [] });
  expect(next.getQueryData(['workouts', 'cardio'])).toEqual({ sessions: [] });
  expect(next.getQueryData(['workouts', 'progress', 'library', 'all'])).toEqual([
    { exercise_id: 'bench' },
  ]);
  expect(next.getQueryData(['settings', 'workout-auto-save'])).toEqual({
    workout_auto_save_minutes: 90,
  });
  expect(next.getQueryData(['social', 'profile', 'alex'])).toBeUndefined();
  expect(next.getQueryState(['exercises'])?.dataUpdatedAt).toBe(0);
});

test('Social keeps the friends list and the newest feed page, without live status', async () => {
  const page = (id: string, hasMore: boolean) => ({
    items: [{ workout: { id } }],
    has_more: hasMore,
  });
  const live = { online: true, last_active_at: '2026-12-16T07:00:00Z', workout: { name: 'Push' } };
  const client = newClient();
  const stop = saveOfflineQueries(client, 'u1');
  await load(client, ['social', 'timeline'], {
    pages: [page('newest', true), page('older', false)],
    pageParams: [0, 10],
  });
  await load(client, ['social', 'friends'], {
    friends: [{ id: 'alex', presence: live }, { id: 'sam' }],
    incoming: [],
  });
  await load(client, ['social', 'feed', 3], { items: [] });
  stop();
  // The query that was shown keeps its pages and live status; only the copy is trimmed.
  expect(client.getQueryData<{ pages: unknown[] }>(['social', 'timeline'])?.pages).toHaveLength(2);

  const next = newClient();
  seedOfflineQueries(next, 'u1');
  expect(next.getQueryData(['social', 'timeline'])).toEqual({
    pages: [page('newest', true)],
    pageParams: [0],
  });
  expect(next.getQueryData(['social', 'friends'])).toEqual({
    friends: [
      {
        id: 'alex',
        presence: { online: null, last_active_at: '2026-12-16T07:00:00Z', workout: null },
      },
      { id: 'sam' },
    ],
    incoming: [],
  });
  expect(next.getQueryData(['social', 'feed', 3])).toBeUndefined();
  // The copy is never newer than the feed it was read from.
  expect(next.getQueryState(['social', 'timeline'])?.dataUpdatedAt).toBeLessThanOrEqual(
    client.getQueryState(['social', 'timeline'])!.dataUpdatedAt,
  );
});

test('the bell keeps its notifications, so its count shows at once and offline', async () => {
  const inbox = {
    requests: [],
    accepted: [],
    reactions: [{ id: 'alex', workout_id: 'w1', reaction: 'love', read: false }],
  };
  const client = newClient();
  const stop = saveOfflineQueries(client, 'u1');
  await load(client, ['social', 'notifications'], inbox);
  stop();

  const next = newClient();
  seedOfflineQueries(next, 'u1');
  expect(next.getQueryData(['social', 'notifications'])).toEqual(inbox);
  const other = newClient();
  seedOfflineQueries(other, 'u2');
  expect(other.getQueryData(['social', 'notifications'])).toBeUndefined();
});

test('one copy per query: a new day replaces yesterday', async () => {
  const client = newClient();
  const stop = saveOfflineQueries(client, 'u1');
  await load(client, ['dashboard', '2026-11-21'], { day: 21 });
  await load(client, ['dashboard', '2026-11-22'], { day: 22 });
  await load(client, ['workout-types'], ['types']);
  stop();
  const next = newClient();
  seedOfflineQueries(next, 'u1');
  expect(next.getQueryData(['dashboard', '2026-11-21'])).toBeUndefined();
  expect(next.getQueryData(['dashboard', '2026-11-22'])).toEqual({ day: 22 });
  expect(next.getQueryData(['workout-types'])).toEqual(['types']);
});

test('a saved workout or older page never replaces the history window', async () => {
  const client = newClient();
  const stop = saveOfflineQueries(client, 'u1');
  await load(client, ['workouts', '2026-09-01'], ['window']);
  await load(client, ['workouts', 'detail', 'w1'], { id: 'w1' });
  await load(client, ['workouts', 'baselines', '2026-09-01'], ['older']);
  await load(client, ['workouts', '2026-10-01'], ['next window']);
  stop();
  const next = newClient();
  seedOfflineQueries(next, 'u1');
  expect(next.getQueryData(['workouts', '2026-09-01'])).toBeUndefined();
  expect(next.getQueryData(['workouts', '2026-10-01'])).toEqual(['next window']);
  expect(next.getQueryData(['workouts', 'detail', 'w1'])).toBeUndefined();
  expect(next.getQueryData(['workouts', 'baselines', '2026-09-01'])).toEqual(['older']);
});

test('another account never sees the copies, and signing out removes them', async () => {
  const client = newClient();
  const stop = saveOfflineQueries(client, 'u1');
  await load(client, ['exercises'], [{ id: 'bench' }]);
  stop();
  const other = newClient();
  seedOfflineQueries(other, 'u2');
  expect(other.getQueryData(['exercises'])).toBeUndefined();
  expect(memoryKv.size).toBe(0);

  const again = newClient();
  const stopAgain = saveOfflineQueries(again, 'u1');
  await load(again, ['exercises'], [{ id: 'bench' }]);
  stopAgain();
  forgetOfflineQueries();
  expect(memoryKv.size).toBe(0);
});

test('skips redundant SQLite writes when refetch returns unchanged data and survives forgetOfflineQueries', async () => {
  const Storage = jest.requireActual<typeof import('../../testing/memoryKvStore')>(
    '../../testing/memoryKvStore',
  ).default;
  const setSpy = jest.spyOn(Storage, 'setItemSync');
  try {
    const client = newClient();
    const stop = saveOfflineQueries(client, 'u1');
    await load(client, ['exercises'], [{ id: 'bench' }]);
    const writesAfterFirst = setSpy.mock.calls.length;
    expect(writesAfterFirst).toBe(2); // entry + index

    // Refetch returning structurally equal data preserves reference -> zero SQLite writes.
    await client.fetchQuery({
      queryKey: ['exercises'],
      queryFn: async () => [{ id: 'bench' }],
    });
    expect(setSpy.mock.calls.length).toBe(writesAfterFirst);

    // Refetch with changed data writes entry only (index already contains key).
    await client.fetchQuery({
      queryKey: ['exercises'],
      queryFn: async () => [{ id: 'bench' }, { id: 'squat' }],
    });
    expect(setSpy.mock.calls.length).toBe(writesAfterFirst + 1);

    // Signing out clears storage; a later save re-builds the index instead of reviving deleted keys.
    forgetOfflineQueries();
    expect(memoryKv.size).toBe(0);
    await client.fetchQuery({
      queryKey: ['workout-types'],
      queryFn: async () => [{ id: 'push' }],
    });
    stop();

    const next = newClient();
    seedOfflineQueries(next, 'u1');
    expect(next.getQueryData(['exercises'])).toBeUndefined();
    expect(next.getQueryData(['workout-types'])).toEqual([{ id: 'push' }]);
  } finally {
    setSpy.mockRestore();
  }
});

test('rewrites a replaced family member when selected again and rolls back on index write failure', async () => {
  const Storage = jest.requireActual<typeof import('../../testing/memoryKvStore')>(
    '../../testing/memoryKvStore',
  ).default;
  const allRows = [{ exercise_id: 'bench' }];
  const blockRows = [{ exercise_id: 'squat' }];

  const client = newClient();
  const stop = saveOfflineQueries(client, 'u1');
  await load(client, ['workouts', 'progress', 'library', 'all'], allRows);
  await load(client, ['workouts', 'progress', 'library', 'block-1'], blockRows);
  // Loading `all` again with the same object reference must replace `block-1` in storage.
  await client.fetchQuery({
    queryKey: ['workouts', 'progress', 'library', 'all'],
    queryFn: async () => allRows,
  });
  stop();

  const restored = newClient();
  seedOfflineQueries(restored, 'u1');
  expect(restored.getQueryData(['workouts', 'progress', 'library', 'all'])).toEqual(allRows);
  expect(restored.getQueryData(['workouts', 'progress', 'library', 'block-1'])).toBeUndefined();

  // If writing the index fails, the newly written entry is removed instead of being orphaned.
  forgetOfflineQueries();
  const realSet = Storage.setItemSync.bind(Storage);
  const setSpy = jest
    .spyOn(Storage, 'setItemSync')
    .mockImplementation((key: string, value: string) => {
      if (key === 'relay.mobile.query-cache.v1') throw new Error('disk full');
      realSet(key, value);
    });
  try {
    const failing = newClient();
    const stopFailing = saveOfflineQueries(failing, 'u1');
    await load(failing, ['exercises'], [{ id: 'deadlift' }]);
    stopFailing();
    expect(memoryKv.size).toBe(0);
  } finally {
    setSpy.mockRestore();
  }
});
