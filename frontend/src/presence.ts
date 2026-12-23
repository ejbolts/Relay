import { useEffect, useState } from 'react';
import { SHARED_WORKOUT_CHANGED } from './activeWorkoutEvents';
import { TRAIN_TOGETHER_CHANGED } from './trainTogetherInvite';
import {
  ADMIN_ACTIVITY_SUBSCRIPTION_EVENT,
  hasAdminActivitySubscribers,
  publishAdminActivity,
} from './adminActivity';
import { createFriendActivityBatch } from './friendActivity';
import { notifyNotificationsChanged } from './notificationEvents';
import {
  decodePresenceEvent,
  PRESENCE_HEARTBEAT_MS,
  PRESENCE_SESSION_REQUEST,
  PRESENCE_SIGNED_OUT,
  PRESENCE_SOCKET_PATH,
  presenceRetryDelay,
  workoutPresence,
} from './presenceProtocol';
import { shouldCatchUpOnOpen } from './socketCatchUp';
import type { FriendPresence } from './types';
import {
  ACTIVE_WORKOUT_CHANGE_EVENT,
  ACTIVE_WORKOUT_DRAFT_KEY,
  readActiveWorkoutDraft,
} from './workoutDraft';

export {
  activeAgo,
  byLiveActivity,
  presenceStatus,
  presenceText,
  workoutElapsed,
  type PresenceStatus,
} from './presenceStatus';

const DEVICE_KEY = 'relay.presence-device';

type PresenceListener = (friendId: string, presence: FriendPresence | null) => void;
const listeners = new Set<PresenceListener>();
type RevisionListener = (revision: string) => void;
const revisionListeners = new Set<RevisionListener>();
type FriendActivityListener = (memberIds: ReadonlySet<string>) => void;
const friendActivityListeners = new Set<FriendActivityListener>();
let openConnections = 0;
const connectionListeners = new Set<() => void>();

/** Live presence changes for friends, pushed while the presence connection is open. */
export function onFriendPresence(listener: PresenceListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishFriendPresence(friendId: string, presence: FriendPresence | null): void {
  for (const listener of listeners) listener(friendId, presence);
}

/** Training cache revision updates pushed over the presence socket when data changes. */
export function onTrainingRevision(listener: RevisionListener): () => void {
  revisionListeners.add(listener);
  return () => {
    revisionListeners.delete(listener);
  };
}

export function publishTrainingRevision(revision: string): void {
  for (const listener of revisionListeners) listener(revision);
}

/**
 * What this account can see of these members changed (their workouts, photos, reactions,
 * comments, profile or sharing). Hints are gathered briefly first; see `friendActivity.ts`.
 */
export function onFriendActivity(listener: FriendActivityListener): () => void {
  friendActivityListeners.add(listener);
  return () => {
    friendActivityListeners.delete(listener);
  };
}

export function publishFriendActivity(memberIds: ReadonlySet<string>): void {
  for (const listener of friendActivityListeners) listener(memberIds);
}

/** True while a live presence WebSocket is open, so polling loops can relax their cadence. */
export function isPresenceConnected(): boolean {
  return openConnections > 0;
}

export function onPresenceConnectionChange(listener: () => void): () => void {
  connectionListeners.add(listener);
  return () => {
    connectionListeners.delete(listener);
  };
}

const adminRequestListeners = new Set<() => void>();

/**
 * An administrator's password reset or username request lists changed (`admin_requests`), or the
 * socket reconnected and may have missed that.
 */
export function onAdminRequestsChanged(listener: () => void): () => void {
  adminRequestListeners.add(listener);
  return () => {
    adminRequestListeners.delete(listener);
  };
}

export function publishAdminRequestsChanged(): void {
  for (const listener of adminRequestListeners) listener();
}

function updatePresenceConnected(wasOpen: boolean, nextOpen: boolean): boolean {
  if (wasOpen === nextOpen) return nextOpen;
  openConnections = Math.max(0, openConnections + (nextOpen ? 1 : -1));
  for (const listener of connectionListeners) listener();
  return nextOpen;
}

/** What the presence socket says about this window's sign-in (see `watchPresenceSession`). */
export type PresenceSessionState =
  { status: 'confirmed'; userId: string } | { status: 'signed_out' } | { status: 'lost' };
type PresenceSessionListener = (state: PresenceSessionState) => void;
const sessionListeners = new Set<PresenceSessionListener>();
let askPresenceSession: (() => void) | null = null;

/**
 * Hears which account the open presence socket is signed in as, and when that socket closes,
 * so the session check can ride on it instead of keeping a socket of its own. The socket asks
 * the server once per connection while anyone listens. Servers that do not answer leave the
 * session unconfirmed, and the listener keeps its own check.
 */
export function watchPresenceSession(listener: PresenceSessionListener): () => void {
  sessionListeners.add(listener);
  askPresenceSession?.();
  return () => {
    sessionListeners.delete(listener);
  };
}

function publishPresenceSession(state: PresenceSessionState) {
  for (const listener of sessionListeners) listener(state);
}

let fallbackDevice: string | null = null;

/** A stable id for this browser, so another device cannot end the workout logged here. */
function deviceId(): string {
  try {
    const stored = window.localStorage.getItem(DEVICE_KEY);
    if (stored) return stored;
    const created = crypto.randomUUID();
    window.localStorage.setItem(DEVICE_KEY, created);
    return created;
  } catch {
    fallbackDevice ??= `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return fallbackDevice;
  }
}

/** This device's workout in progress, as reported to friends, or null when there is none. */
export function liveWorkoutReport(now = Date.now()) {
  return workoutPresence(readActiveWorkoutDraft(), now);
}

/**
 * Keep a presence WebSocket open while signed in. It tells the server when this window is
 * visible and which workout this device is doing, and passes friends' changes to
 * `onFriendPresence` listeners. A dropped connection retries with backoff; a hidden window
 * reconnects when it is shown again.
 */
export function usePresenceConnection(userId: string | null): void {
  useEffect(() => {
    if (!userId || typeof WebSocket === 'undefined') return;
    const device = deviceId();
    let sessionAsked = false;
    // When the screens last read everything themselves: at start, on return and back online.
    let freshAt = Date.now();
    let socket: WebSocket | null = null;
    let socketMarkedOpen = false;
    let lastSent = '';
    let attempts = 0;
    let retryTimer: number | undefined;
    let stopped = false;
    let adminSubscribed = false;
    const friendActivity = createFriendActivityBatch(publishFriendActivity, {
      set: (run, delayMs) => window.setTimeout(run, delayMs),
      clear: (handle) => window.clearTimeout(handle),
    });

    function send(force = false) {
      if (socket?.readyState !== WebSocket.OPEN) return;
      const state = JSON.stringify({
        type: 'state',
        device,
        visible: document.visibilityState === 'visible',
        workout: liveWorkoutReport(),
      });
      if (!force && state === lastSent) return;
      socket.send(state);
      lastSent = state;
    }

    function sendAdminSubscription() {
      const enabled = hasAdminActivitySubscribers();
      if (socket?.readyState !== WebSocket.OPEN || enabled === adminSubscribed) return;
      socket.send(JSON.stringify({ type: 'admin_activity', enabled }));
      adminSubscribed = enabled;
    }

    function askSession() {
      if (sessionAsked || !sessionListeners.size || socket?.readyState !== WebSocket.OPEN) return;
      socket.send(PRESENCE_SESSION_REQUEST);
      sessionAsked = true;
    }
    askPresenceSession = askSession;

    function connect() {
      window.clearTimeout(retryTimer);
      if (stopped || socket) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const current = new WebSocket(`${protocol}//${window.location.host}${PRESENCE_SOCKET_PATH}`);
      socket = current;
      current.onopen = () => {
        if (stopped || socket !== current) return;
        attempts = 0;
        socketMarkedOpen = updatePresenceConnected(socketMarkedOpen, true);
        send(true);
        adminSubscribed = false;
        sendAdminSubscription();
        sessionAsked = false;
        askSession();
        // Pushes sent while the socket was closed are lost, so read again, unless the screens
        // are reading the same data already (just started, shown again or back online).
        if (!shouldCatchUpOnOpen(freshAt, Date.now())) return;
        notifyNotificationsChanged();
        publishAdminRequestsChanged();
        window.dispatchEvent(new Event(SHARED_WORKOUT_CHANGED));
        window.dispatchEvent(new Event(TRAIN_TOGETHER_CHANGED));
      };
      current.onmessage = (event: MessageEvent) => {
        if (stopped || socket !== current) return;
        const message = decodePresenceEvent(event.data);
        switch (message?.type) {
          case 'session':
            publishPresenceSession({ status: 'confirmed', userId: message.user_id });
            break;
          case 'active_workout':
            window.dispatchEvent(new Event(SHARED_WORKOUT_CHANGED));
            break;
          case 'train_together':
            window.dispatchEvent(new Event(TRAIN_TOGETHER_CHANGED));
            break;
          case 'training_revision':
            publishTrainingRevision(message.revision);
            break;
          case 'admin_activity_sync':
            publishAdminActivity(null);
            break;
          case 'admin_activity':
            publishAdminActivity({ userId: message.user_id, presence: message.presence });
            break;
          case 'notifications':
            notifyNotificationsChanged();
            break;
          case 'admin_requests':
            publishAdminRequestsChanged();
            break;
          case 'presence':
            publishFriendPresence(message.user_id, message.presence);
            break;
          case 'friend_activity':
            friendActivity.add(message.user_id);
            break;
        }
      };
      current.onclose = (event: CloseEvent) => {
        if (socket === current) {
          socket = null;
          socketMarkedOpen = updatePresenceConnected(socketMarkedOpen, false);
          if (!stopped)
            publishPresenceSession({
              status: event.code === PRESENCE_SIGNED_OUT ? 'signed_out' : 'lost',
            });
        }
        if (stopped || event.code === PRESENCE_SIGNED_OUT || document.visibilityState === 'hidden')
          return;
        retryTimer = window.setTimeout(connect, presenceRetryDelay(attempts++));
      };
    }

    function onVisibility() {
      if (document.visibilityState === 'visible') {
        freshAt = Date.now();
        connect();
      }
      send();
    }
    function onOnline() {
      freshAt = Date.now();
      connect();
    }
    const onWorkoutChange = () => send();
    function onStorage(event: StorageEvent) {
      if (event.key === ACTIVE_WORKOUT_DRAFT_KEY) send();
    }
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') send(true);
    }, PRESENCE_HEARTBEAT_MS);

    connect();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener(ACTIVE_WORKOUT_CHANGE_EVENT, onWorkoutChange);
    window.addEventListener('storage', onStorage);
    window.addEventListener(ADMIN_ACTIVITY_SUBSCRIPTION_EVENT, sendAdminSubscription);
    return () => {
      stopped = true;
      friendActivity.stop();
      window.clearTimeout(retryTimer);
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener(ACTIVE_WORKOUT_CHANGE_EVENT, onWorkoutChange);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(ADMIN_ACTIVITY_SUBSCRIPTION_EVENT, sendAdminSubscription);
      socketMarkedOpen = updatePresenceConnected(socketMarkedOpen, false);
      if (askPresenceSession === askSession) askPresenceSession = null;
      if (socket) publishPresenceSession({ status: 'lost' });
      socket?.close(1000);
      socket = null;
    };
  }, [userId]);
}

/** The current time, refreshed every `intervalMs` while `enabled`, for elapsed labels. */
export function useNow(enabled: boolean, intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [enabled, intervalMs]);
  return now;
}
