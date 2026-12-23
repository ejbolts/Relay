/**
 * Shared polling and tab-reactivation cadences for web and mobile.
 *
 * Pure module (zero packages, zero browser/native APIs) so both clients conserve server, battery
 * and radio resources with the exact same rules:
 * - While the live presence WebSocket is connected and delivering push events (`active_workout`,
 *   `notifications`, `presence`, `training_revision`, `friend_activity`), periodic HTTP polling
 *   acts as a relaxed safety net.
 * - When the socket is disconnected, polling falls back to responsive intervals.
 * - Switching tabs back to a screen that loaded moments ago skips an immediate redundant refetch.
 */

export type PollKind =
  | 'training_revision'
  | 'training_revision_mobile'
  | 'active_workout_idle'
  | 'active_workout_live'
  | 'notifications'
  | 'admin_requests'
  | 'friends'
  | 'friend_feed'
  | 'timeline';

export const POLL_INTERVALS_MS: Readonly<
  Record<PollKind, Readonly<{ disconnected: number; connected: number }>>
> = {
  // Web training revision fallback: legacy 5 s when the socket is down. The socket pushes
  // `training_revision` after every change, and a reopened socket catches up at once, so while
  // connected this is a ten-minute safety net.
  training_revision: { disconnected: 5_000, connected: 600_000 },
  // Mobile cellular-friendly revision fallback: 20 s when the socket is down; 10 min connected.
  training_revision_mobile: { disconnected: 20_000, connected: 600_000 },
  // Active workout sync: WS pushes `active_workout` immediately on changes, so idle (no workout
  // on this device) a connected client only checks every ten minutes.
  active_workout_idle: { disconnected: 15_000, connected: 600_000 },
  active_workout_live: { disconnected: 15_000, connected: 60_000 },
  // Administrators' password reset and username requests: servers that send `admin_requests`
  // when either list changes need only a check for requests expiring; older ones are caught up
  // within ten minutes, or at once when the app comes back to the foreground. Idle with the
  // socket open, a client then sends under one request a minute (see pollCadence.test.ts).
  admin_requests: { disconnected: 60_000, connected: 600_000 },
  // Inbox notifications: WS pushes `notifications` immediately on changes.
  notifications: { disconnected: 30_000, connected: 600_000 },
  // Friends / feed / timeline: the socket pushes live workouts (`presence`) and a hint whenever a
  // friend's shared activity changes (`friend_activity`), so the connected read is only a safety
  // net for a missed message.
  friends: { disconnected: 30_000, connected: 300_000 },
  friend_feed: { disconnected: 30_000, connected: 300_000 },
  timeline: { disconnected: 60_000, connected: 300_000 },
};

/** Returns the polling interval in ms for `kind` given whether the presence socket is connected. */
export function pollIntervalMs(kind: PollKind, socketConnected: boolean): number {
  const cadence = POLL_INTERVALS_MS[kind];
  return socketConnected ? cadence.connected : cadence.disconnected;
}

/** Minimum age before switching back to an already-loaded tab triggers a fresh server read. */
export const TAB_ACTIVATE_FRESH_MS = 15_000;

/** True when a tab becoming active should immediately re-read from the server. */
export function shouldRefreshOnActivate(
  lastFetchedAt: number,
  now: number,
  freshMs = TAB_ACTIVATE_FRESH_MS,
): boolean {
  if (lastFetchedAt <= 0) return true;
  return now - lastFetchedAt >= freshMs;
}

/** Coalescing window for bursty foreground/focus/visibility/online resume events. */
export const RESUME_COALESCE_MS = 2_000;

/** True when a resume check should run rather than being coalesced into one just completed. */
export function shouldRunResumedCheck(
  lastCheckedAt: number,
  now: number,
  coalesceMs = RESUME_COALESCE_MS,
): boolean {
  if (lastCheckedAt <= 0) return true;
  return now - lastCheckedAt >= coalesceMs;
}
