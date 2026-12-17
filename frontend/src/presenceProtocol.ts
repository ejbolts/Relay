import { inactiveWorkoutFinishAt } from './activeWorkoutTimeout';
import type { FriendPresence, LiveWorkout } from './types';
import { workoutNameForCategory } from './workoutCategory';
import type { ActiveWorkoutDraft } from './workoutDraft';
import { clockOffsetMsAt, draftPause } from './workoutPause';

export const PRESENCE_SOCKET_PATH = '/api/presence/ws';
export const PRESENCE_HEARTBEAT_MS = 25_000;
export const PRESENCE_SIGNED_OUT = 4401;
const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
// Rounding expiry keeps routine set logging from resending otherwise unchanged state.
const EXPIRY_STEP_MS = 5 * 60_000;

/**
 * How long to wait before reconnecting. A server restart drops every socket at once, so each
 * client waits a random half to all of the step, spreading the reconnects and their catch-up
 * reads instead of sending them together.
 */
export function presenceRetryDelay(attempt: number, random = Math.random) {
  const step = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
  return Math.round(step * (0.5 + Math.min(Math.max(random(), 0), 1) / 2));
}

export function workoutPresence(draft: ActiveWorkoutDraft | null, now: number) {
  if (!draft) return null;
  const finishAt =
    draft.inactiveFinishAt ??
    inactiveWorkoutFinishAt(draft.startedAt, draft.lastActiveAt ?? draft.updatedAt);
  if (finishAt <= now) return null;
  return {
    name: draft.name.trim() || workoutNameForCategory(draft.category),
    kind: draft.category === 'cardio' ? 'cardio' : 'strength',
    started_at: new Date(draft.startedAt + clockOffsetMsAt(draftPause(draft), now)).toISOString(),
    expires_at: new Date(Math.ceil(finishAt / EXPIRY_STEP_MS) * EXPIRY_STEP_MS).toISOString(),
  } satisfies LiveWorkout & { expires_at: string };
}

export type FriendPresenceEvent = {
  type: 'presence';
  user_id: string;
  presence: FriendPresence | null;
};

export type TrainingRevisionEvent = {
  type: 'training_revision';
  revision: string;
};

/** What this account can see of a member changed; see `friendActivity.ts`. */
export type FriendActivityEvent = {
  type: 'friend_activity';
  user_id: string;
};

type PresenceEvent =
  | FriendPresenceEvent
  | TrainingRevisionEvent
  | FriendActivityEvent
  | { type: 'active_workout' | 'notifications' | 'admin_activity_sync' | 'train_together' }
  | { type: 'admin_activity'; user_id: string; presence: FriendPresence }
  // An administrator's password reset or username request lists changed: read them again.
  | { type: 'admin_requests' };

/** The server's answer to `{"type": "session"}`: the account this socket is signed in as. */
export type PresenceSessionEvent = { type: 'session'; user_id: string };

/** Asks the server which account the socket belongs to; servers without the answer ignore it. */
export const PRESENCE_SESSION_REQUEST = JSON.stringify({ type: 'session' });

export function decodePresenceEvent(data: unknown): PresenceEvent | PresenceSessionEvent | null {
  if (typeof data !== 'string') return null;
  try {
    const message: unknown = JSON.parse(data);
    if (!message || typeof message !== 'object' || !('type' in message)) return null;
    const { type } = message;
    if (type === 'session')
      return 'user_id' in message && typeof message.user_id === 'string' && message.user_id
        ? { type, user_id: message.user_id }
        : null;
    if (
      type === 'active_workout' ||
      type === 'notifications' ||
      type === 'admin_activity_sync' ||
      type === 'admin_requests' ||
      type === 'train_together'
    )
      return { type };
    if (
      type === 'training_revision' &&
      'revision' in message &&
      typeof message.revision === 'string' &&
      message.revision.length > 0
    )
      return { type, revision: message.revision };
    if (!('user_id' in message) || typeof message.user_id !== 'string') return null;
    if (type === 'friend_activity') return { type, user_id: message.user_id };
    if (!('presence' in message)) return null;
    const { user_id, presence } = message;
    if (presence && typeof presence === 'object') {
      if (type === 'admin_activity' || type === 'presence')
        return { type, user_id, presence: presence as FriendPresence };
    }
    return type === 'presence' && presence === null ? { type, user_id, presence } : null;
  } catch {
    return null;
  }
}
