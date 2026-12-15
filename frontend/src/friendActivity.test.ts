import { describe, expect, it, vi } from 'vitest';
import {
  createFriendActivityBatch,
  friendActivityDelay,
  FRIEND_ACTIVITY_JITTER_MS,
  FRIEND_ACTIVITY_MIN_DELAY_MS,
} from './friendActivity';

const timers = {
  set: (run: () => void, delayMs: number) => setTimeout(run, delayMs),
  clear: (handle: ReturnType<typeof setTimeout>) => clearTimeout(handle),
};

describe('friend activity hints', () => {
  it('waits a short, spread-out moment, well inside the 3 s freshness target', () => {
    expect(friendActivityDelay(0)).toBe(FRIEND_ACTIVITY_MIN_DELAY_MS);
    expect(friendActivityDelay(0.999999)).toBe(
      FRIEND_ACTIVITY_MIN_DELAY_MS + FRIEND_ACTIVITY_JITTER_MS,
    );
    expect(friendActivityDelay(-1)).toBe(FRIEND_ACTIVITY_MIN_DELAY_MS);
    expect(FRIEND_ACTIVITY_MIN_DELAY_MS + FRIEND_ACTIVITY_JITTER_MS).toBeLessThanOrEqual(1_500);
  });

  it('gathers hints that arrive together into one read', () => {
    vi.useFakeTimers();
    const deliver = vi.fn();
    const batch = createFriendActivityBatch(deliver, timers, () => 0.5);
    batch.add('alex');
    batch.add('lena');
    batch.add('alex');
    vi.advanceTimersByTime(friendActivityDelay(0.5) - 1);
    expect(deliver).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(deliver).toHaveBeenCalledTimes(1);
    expect([...deliver.mock.calls[0][0]].sort()).toEqual(['alex', 'lena']);

    // A later hint starts a new batch.
    batch.add('jordan');
    vi.advanceTimersByTime(friendActivityDelay(0.5));
    expect(deliver).toHaveBeenCalledTimes(2);
    expect([...deliver.mock.calls[1][0]]).toEqual(['jordan']);
    vi.useRealTimers();
  });

  it('drops a waiting batch when stopped', () => {
    vi.useFakeTimers();
    const deliver = vi.fn();
    const batch = createFriendActivityBatch(deliver, timers, () => 0);
    batch.add('alex');
    batch.stop();
    vi.advanceTimersByTime(10_000);
    expect(deliver).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
