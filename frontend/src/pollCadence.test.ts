import { describe, expect, it } from 'vitest';
import {
  POLL_INTERVALS_MS,
  RESUME_COALESCE_MS,
  TAB_ACTIVATE_FRESH_MS,
  pollIntervalMs,
  shouldRefreshOnActivate,
  shouldRunResumedCheck,
} from './pollCadence';

describe('pollCadence', () => {
  it('relaxes polling cadence when the presence socket is connected and falls back when down', () => {
    expect(pollIntervalMs('training_revision', false)).toBe(5_000);
    expect(pollIntervalMs('training_revision', true)).toBe(600_000);
    expect(pollIntervalMs('training_revision_mobile', false)).toBe(20_000);
    expect(pollIntervalMs('training_revision_mobile', true)).toBe(600_000);
    expect(pollIntervalMs('active_workout_idle', false)).toBe(15_000);
    expect(pollIntervalMs('active_workout_idle', true)).toBe(600_000);
    expect(pollIntervalMs('active_workout_live', true)).toBe(60_000);
    expect(pollIntervalMs('notifications', false)).toBe(30_000);
    expect(pollIntervalMs('notifications', true)).toBe(600_000);
    expect(pollIntervalMs('admin_requests', false)).toBe(60_000);
    expect(pollIntervalMs('admin_requests', true)).toBe(600_000);
    expect(pollIntervalMs('friends', true)).toBe(300_000);
    expect(pollIntervalMs('friend_feed', true)).toBe(300_000);
    expect(pollIntervalMs('timeline', true)).toBe(300_000);
    for (const cadence of Object.values(POLL_INTERVALS_MS)) {
      expect(cadence.connected).toBeGreaterThan(cadence.disconnected);
    }
  });

  it('keeps a client idle with the socket open under one request a minute', () => {
    // What an idle administrator's open app polls while connected: its workout, the bell, both
    // request lists and the training revision. Home's friends card adds 0.2 a minute once
    // friends' new workouts are pushed too (its five-minute connected cadence).
    const idle = (['active_workout_idle', 'notifications', 'training_revision'] as const).reduce(
      (perMinute, kind) => perMinute + 60_000 / pollIntervalMs(kind, true),
      (2 * 60_000) / pollIntervalMs('admin_requests', true),
    );
    expect(idle).toBeLessThanOrEqual(0.5);
  });

  it('skips immediate tab-activation refresh while data is still fresh', () => {
    expect(shouldRefreshOnActivate(0, 1_000)).toBe(true);
    expect(shouldRefreshOnActivate(10_000, 10_000 + TAB_ACTIVATE_FRESH_MS - 1)).toBe(false);
    expect(shouldRefreshOnActivate(10_000, 10_000 + TAB_ACTIVATE_FRESH_MS)).toBe(true);
  });

  it('coalesces simultaneous focus/visibility/online resume events', () => {
    expect(shouldRunResumedCheck(0, 500)).toBe(true);
    expect(shouldRunResumedCheck(5_000, 5_000 + RESUME_COALESCE_MS - 1)).toBe(false);
    expect(shouldRunResumedCheck(5_000, 5_000 + RESUME_COALESCE_MS)).toBe(true);
  });
});
