import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { initialHistoryStart } from '../../../frontend/src/historyWindow';
import { apiGet, apiGetConditional } from './api';
import { etagOf, trackEtags } from './conditionalReads';
import { heardEtag } from './etagCapture';
import { queryKeys, useWorkoutHistory } from './queries';

jest.mock('./api', () => ({ apiGet: jest.fn(), apiGetConditional: jest.fn() }));
jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../testing/memoryKvStore'));

const mockGet = apiGet as jest.MockedFunction<typeof apiGet>;
const mockConditional = apiGetConditional as jest.MockedFunction<typeof apiGetConditional>;

const bench = { id: 'bench', name: 'Bench press' };
const movement = {
  id: 'm1',
  order_index: 0,
  notes: null,
  sets: [],
  machine_photos: [],
  superset_group_id: null,
  superset_name: null,
};
const workout = { id: 'w1', name: 'Push', workout_date: '2026-12-01' };

function newClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: 0 } },
  });
  trackEtags(client);
  return client;
}

async function history(client: QueryClient) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const view = await renderHook(() => useWorkoutHistory(), { wrapper });
  await waitFor(() => expect(view.result.current.status).toBe('success'));
  return view;
}

beforeEach(() => {
  mockGet.mockReset();
  mockConditional.mockReset();
});

test('reads the compact history, rebuilds each movement, and keeps it while unchanged', async () => {
  const path = `/api/workouts/snapshot?start=${initialHistoryStart()}&compact=1`;
  mockGet.mockImplementationOnce(async (asked) => {
    heardEtag(asked, 'W/"compact"');
    return {
      revision: 'r1',
      workouts: [{ ...workout, movements: [{ ...movement, exercise_id: 'bench' }] }],
      exercises: { bench },
    } as never;
  });
  const client = newClient();
  const view = await history(client);
  expect(mockGet).toHaveBeenCalledWith(path, expect.anything());
  const rebuilt = [{ ...workout, movements: [{ ...movement, exercise: bench }] }];
  expect(view.result.current.data).toEqual(rebuilt);
  const kept = client.getQueryData(queryKeys.workouts(initialHistoryStart()));
  expect(kept).toEqual({ revision: 'r1', workouts: rebuilt });
  expect(etagOf(kept)).toBe('W/"compact"');

  // Unchanged: the rebuilt copy stays, with its ETag.
  mockConditional.mockResolvedValueOnce({ notModified: true });
  await client.refetchQueries({ queryKey: queryKeys.workouts(initialHistoryStart()) });
  expect(mockConditional.mock.calls[0].slice(0, 2)).toEqual([path, 'W/"compact"']);
  expect(client.getQueryData(queryKeys.workouts(initialHistoryStart()))).toBe(kept);
  await view.unmount();
});

test("takes an older server's full answer as it is", async () => {
  const full = {
    revision: 'r1',
    workouts: [{ ...workout, movements: [{ ...movement, exercise: bench }] }],
  };
  mockGet.mockResolvedValueOnce(full as never);
  const client = newClient();
  const view = await history(client);
  expect(view.result.current.data).toEqual(full.workouts);
  await view.unmount();
});
