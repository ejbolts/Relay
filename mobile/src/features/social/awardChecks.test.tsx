import { act, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { apiGet } from '../../data/api';
import { memoryKv } from '../../testing/memoryKvStore';
import { AwardCelebrations } from './AwardCelebrations';

jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../../testing/memoryKvStore'));
jest.mock('../../data/api', () => ({ apiGet: jest.fn(), apiSend: jest.fn() }));
jest.mock('../../session/SessionProvider', () => ({
  useOptionalSession: () => ({
    status: { kind: 'signed-in', user: { id: 'me', username: 'me', display_name: 'Preview' } },
  }),
}));

beforeEach(() => {
  jest.useFakeTimers();
  memoryKv.clear();
  jest.mocked(apiGet).mockReset();
  jest.mocked(apiGet).mockResolvedValue({ unlocks: [] });
});
afterEach(() => jest.useRealTimers());

async function open(revisionKey: string) {
  const view = await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <AwardCelebrations updatedAt={1} revisionKey={revisionKey} />
    </SafeAreaProvider>,
  );
  await act(async () => jest.advanceTimersByTimeAsync(1000));
  await view.unmount();
}

test('reopening the app at the same training revision does not ask for new awards again', async () => {
  await open('rev-1');
  expect(apiGet).toHaveBeenCalledTimes(1);
  expect(apiGet).toHaveBeenCalledWith('/api/profile/unlocks', expect.anything());

  await open('rev-1');
  expect(apiGet).toHaveBeenCalledTimes(1);

  // A new revision asks again, and so does the same one half an hour later.
  await open('rev-2');
  expect(apiGet).toHaveBeenCalledTimes(2);
  jest.setSystemTime(Date.now() + 31 * 60_000);
  await open('rev-2');
  expect(apiGet).toHaveBeenCalledTimes(3);
});
