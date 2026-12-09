import { onlineManager } from '@tanstack/react-query';
import { memoryKv } from '../../testing/memoryKvStore';
import { pendingReaction, queueReaction, syncPendingReactions } from './pendingReactions';
import { socialApi } from './socialApi';

jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../../testing/memoryKvStore'));
jest.mock('./socialApi', () => ({
  connectionFailed: () => false,
  socialApi: { react: jest.fn(), removeReaction: jest.fn() },
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  memoryKv.clear();
  onlineManager.setOnline(false);
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  onlineManager.setOnline(true);
});

test('a reaction left unsent is kept while another account uses the phone, and sends as its own', async () => {
  jest.mocked(socialApi.react).mockResolvedValue({ counts: {}, mine: 'fire' } as never);
  queueReaction('u1', 'w1', 'fire');

  // Another account reacts on the same phone: it never sees, replaces or sends the first one's.
  queueReaction('u2', 'w2', 'strong');
  expect(pendingReaction('w1')).toBeUndefined();
  expect(pendingReaction('w2')).toBe('strong');

  // The first account is back.
  queueReaction('u1', 'w3', 'clap');
  expect(pendingReaction('w1')).toBe('fire');
  expect(pendingReaction('w2')).toBeUndefined();
  onlineManager.setOnline(true);
  await syncPendingReactions();
  expect(jest.mocked(socialApi.react).mock.calls).toEqual([
    ['w1', 'fire'],
    ['w3', 'clap'],
  ]);

  // And the second account's is still waiting for it.
  queueReaction('u2', 'w4', 'fire');
  expect(pendingReaction('w2')).toBe('strong');
});
