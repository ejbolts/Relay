import { describe, expect, it } from 'vitest';
import { decodePresenceEvent, presenceRetryDelay } from './presenceProtocol';

describe('session answer', () => {
  it('reads the account the socket belongs to and rejects an answer without one', () => {
    expect(decodePresenceEvent('{"type":"session","user_id":"me"}')).toEqual({
      type: 'session',
      user_id: 'me',
    });
    expect(decodePresenceEvent('{"type":"session"}')).toBeNull();
    expect(decodePresenceEvent('{"type":"session","user_id":""}')).toBeNull();
    expect(decodePresenceEvent('{"type":"session","user_id":7}')).toBeNull();
  });
});

describe('presenceRetryDelay', () => {
  it('waits a random half to all of each step, never longer', () => {
    expect([0, 1, 2, 3, 4, 9].map((attempt) => presenceRetryDelay(attempt, () => 0))).toEqual([
      500, 1_000, 2_500, 5_000, 15_000, 15_000,
    ]);
    expect([0, 4].map((attempt) => presenceRetryDelay(attempt, () => 0.999_999))).toEqual([
      1_000, 30_000,
    ]);
    for (let index = 0; index < 50; index++) {
      const delay = presenceRetryDelay(0);
      expect(delay).toBeGreaterThanOrEqual(500);
      expect(delay).toBeLessThanOrEqual(1_000);
    }
  });
});

describe('decodePresenceEvent', () => {
  it('reads the invalidation messages, including train together', () => {
    for (const type of ['active_workout', 'notifications', 'admin_activity_sync', 'train_together'])
      expect(decodePresenceEvent(JSON.stringify({ type }))).toEqual({ type });
  });

  it("reads a friend's activity hint, which names only the member", () => {
    expect(
      decodePresenceEvent(JSON.stringify({ type: 'friend_activity', user_id: 'friend-1' })),
    ).toEqual({ type: 'friend_activity', user_id: 'friend-1' });
    expect(decodePresenceEvent('{"type":"friend_activity"}')).toBeNull();
    expect(decodePresenceEvent('{"type":"friend_activity","user_id":7}')).toBeNull();
  });

  it('ignores types it does not know, so newer servers cannot break older apps', () => {
    expect(decodePresenceEvent('{"type":"something_new"}')).toBeNull();
    expect(decodePresenceEvent('not json')).toBeNull();
    expect(decodePresenceEvent(42)).toBeNull();
  });

  it('reads that an administrator’s request lists changed', () => {
    expect(decodePresenceEvent('{"type":"admin_requests"}')).toEqual({ type: 'admin_requests' });
  });
});
