import { onlineManager } from '@tanstack/react-query';
import { AppState } from 'react-native';
import {
  decodePresenceEvent,
  PRESENCE_HEARTBEAT_MS,
  PRESENCE_SESSION_REQUEST,
  PRESENCE_SIGNED_OUT,
  PRESENCE_SOCKET_PATH,
  presenceRetryDelay,
  workoutPresence,
  type FriendPresenceEvent,
} from '../../../frontend/src/presenceProtocol';
import type { FriendPresence } from '../../../frontend/src/types';
import type { ActiveWorkoutDraft } from '../../../frontend/src/workoutDraft';
import { publishAdminRequestsChanged } from './adminRequestsSignal';
import { apiOrigin, clientVersionHeaders, serverOrigin } from './api';
import { newId, readJson, writeJson } from './deviceStorage';
import {
  isPresenceSocketOpen,
  onPresenceSocketState,
  reportPresenceSocketOpen,
  usePresenceSocketOpen,
} from './presenceSocketState';
import { sessionToken } from './session';

export { isPresenceSocketOpen, onPresenceSocketState, usePresenceSocketOpen };

const DEVICE_KEY = 'relay.presence-device';
let device: string | undefined;

function deviceId() {
  if (device) return device;
  device = readJson<string>(DEVICE_KEY) || newId();
  writeJson(DEVICE_KEY, device);
  return device;
}

interface Listeners {
  /** The signed-in account, which the socket's answer on returning to the app must match. */
  userId?: string;
  readWorkout: () => ActiveWorkoutDraft | null;
  onOpen: () => void;
  onActiveWorkout: () => void;
  onFriendPresence: (event: FriendPresenceEvent) => void;
  /** The inbox changed (a request, reaction or comment), as the web's bell hears it. */
  onNotifications?: () => void;
  /** The account's training data revision moved (saved workout, block, preferences, etc.). */
  onTrainingRevision?: (revision: string) => void;
  /** What this account can see of a member changed (see `frontend/src/friendActivity.ts`). */
  onFriendActivity?: (memberId: string) => void;
  onSignedOut: () => void;
  /** The app came back to the foreground: whether the socket stayed connected meanwhile. */
  onResume?: (resume: SocketResume) => void;
}

/**
 * How long the socket stays open after the app leaves the foreground, reporting it hidden as the
 * web does for a hidden tab. Every push still reaches it, so a quick return needs no catch-up.
 */
export const PRESENCE_LINGER_MS = 60_000;
/** How long a returning app waits for the kept socket to answer before treating it as lost. */
export const PRESENCE_RESUME_PROBE_MS = 1_500;

/**
 * Coming back to the app: `kept` when the socket stayed connected and has just confirmed the
 * account, so no push was missed and the session is still signed in; `lost` when it closed or
 * did not answer, so what it pushes is read again.
 */
export type SocketResume = 'kept' | 'lost';
const resumeListeners = new Set<(resume: SocketResume) => void>();
let engines = 0;

/** Hears each return to the foreground while a signed-in engine runs. Returns the unsubscribe. */
export function onSocketResume(listener: (resume: SocketResume) => void): () => void {
  resumeListeners.add(listener);
  return () => void resumeListeners.delete(listener);
}

/** True while a signed-in engine runs, so each return to the app gets a resume verdict. */
export function presenceEngineRunning() {
  return engines > 0;
}

const keptChecks = new Set<() => boolean>();

/**
 * True while the app returns on a socket kept open through its time away, until it answers:
 * every push reached it meanwhile. A kept socket that then fails to answer is reported `lost`.
 */
export function socketKeptOpen() {
  for (const kept of keptChecks) if (kept()) return true;
  return false;
}

/**
 * `refetchOnWindowFocus` for data the socket pushes changes to: read again on a return to the
 * app unless the socket stayed open meanwhile. A `lost` verdict must then read it again.
 */
export const unlessSocketKept = () => !socketKeptOpen();

// Admin live activity (mobile batch 4, B6). The admin console listens while it is open; the
// socket asks the server for every account's activity only while someone is listening, as the
// web does. Null asks the console to reload its list after the socket subscribes again.
export interface AdminActivity {
  userId: string;
  presence: FriendPresence;
}
type AdminActivityListener = (activity: AdminActivity | null) => void;
const adminListeners = new Set<AdminActivityListener>();
const adminSubscriptionWatchers = new Set<() => void>();

export function onAdminActivity(listener: AdminActivityListener): () => void {
  adminListeners.add(listener);
  adminSubscriptionWatchers.forEach((watcher) => watcher());
  return () => {
    adminListeners.delete(listener);
    adminSubscriptionWatchers.forEach((watcher) => watcher());
  };
}

function publishAdminActivity(activity: AdminActivity | null) {
  adminListeners.forEach((listener) => listener(activity));
}

// Train together: the socket says `train_together` when a session or a member's workout changes,
// and the session is read again. A reconnect is also a reason to read it again, since messages
// sent while the socket was down are lost, unless the session was read moments ago.
export type TrainTogetherReason = 'message' | 'reconnect';
const trainListeners = new Set<(reason: TrainTogetherReason) => void>();

/** Hears `train_together` messages and socket reconnects. Returns the unsubscribe. */
export function onTrainTogether(listener: (reason: TrainTogetherReason) => void): () => void {
  trainListeners.add(listener);
  return () => void trainListeners.delete(listener);
}

function publishTrainTogether(reason: TrainTogetherReason = 'message') {
  trainListeners.forEach((listener) => listener(reason));
}

/** One socket for the signed-in engine, while the app is visible and the network is available. */
export function connectLivePresence(listeners: Listeners) {
  let socket: WebSocket | null = null;
  let socketMarkedOpen = false;
  let generation = 0;
  let connecting = false;
  let stopped = false;
  let signedOut = false;
  let foreground = AppState.currentState == null || AppState.currentState === 'active';
  // Left the foreground less than PRESENCE_LINGER_MS ago with the socket kept open.
  let lingering = false;
  let lingerTimer: ReturnType<typeof setTimeout> | undefined;
  // The socket asked to confirm the account as the app returned, until it answers.
  let probing: WebSocket | null = null;
  let probeTimer: ReturnType<typeof setTimeout> | undefined;
  let lastSent = '';
  let attempts = 0;
  let adminSubscribed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  const eligible = () =>
    !stopped && !signedOut && (foreground || lingering) && onlineManager.isOnline();

  function resumed(resume: SocketResume) {
    if (stopped) return;
    listeners.onResume?.(resume);
    resumeListeners.forEach((listener) => listener(resume));
  }

  function endProbe(resume: SocketResume) {
    clearTimeout(probeTimer);
    probing = null;
    resumed(resume);
  }

  function report(force = false) {
    if (socket?.readyState !== WebSocket.OPEN) return;
    const state = JSON.stringify({
      type: 'state',
      device: deviceId(),
      visible: foreground,
      workout: workoutPresence(listeners.readWorkout(), Date.now()),
    });
    if (force || state !== lastSent) {
      socket.send(state);
      lastSent = state;
    }
  }

  function sendAdminSubscription() {
    const enabled = adminListeners.size > 0;
    if (socket?.readyState !== WebSocket.OPEN || enabled === adminSubscribed) return;
    socket.send(JSON.stringify({ type: 'admin_activity', enabled }));
    adminSubscribed = enabled;
  }

  function retry() {
    if (eligible()) retryTimer = setTimeout(() => void connect(), presenceRetryDelay(attempts++));
  }

  async function connect() {
    clearTimeout(retryTimer);
    if (!eligible() || socket || connecting) return;
    connecting = true;
    const attempt = generation;
    try {
      const origin = serverOrigin();
      const token = await sessionToken(origin);
      if (!eligible() || attempt !== generation || !token) return;
      const url = origin.replace(/^http/, 'ws') + PRESENCE_SOCKET_PATH;
      // Expo includes browser types, whose constructor omits React Native's header option.
      const NativeWebSocket = WebSocket as new (
        url: string,
        protocols: string[],
        options: { headers: Record<string, string> },
      ) => WebSocket;
      const current = new NativeWebSocket(url, [], {
        headers: {
          ...clientVersionHeaders(),
          Authorization: `Bearer ${token}`,
        },
      });
      socket = current;
      current.onopen = () => {
        if (socket !== current) return;
        attempts = 0;
        socketMarkedOpen = reportPresenceSocketOpen(socketMarkedOpen, true);
        report(true);
        adminSubscribed = false;
        sendAdminSubscription();
        listeners.onOpen();
        publishTrainTogether('reconnect');
        publishAdminRequestsChanged('reconnect');
      };
      current.onmessage = (event) => {
        if (socket !== current) return;
        const message = decodePresenceEvent(event.data);
        // Pushes sent while the app was away arrive before this answer, on the same socket.
        if (message?.type === 'session' && probing === current)
          endProbe(!listeners.userId || message.user_id === listeners.userId ? 'kept' : 'lost');
        if (message?.type === 'active_workout') listeners.onActiveWorkout();
        if (message?.type === 'presence') listeners.onFriendPresence(message);
        if (message?.type === 'notifications') listeners.onNotifications?.();
        if (message?.type === 'training_revision') listeners.onTrainingRevision?.(message.revision);
        if (message?.type === 'friend_activity') listeners.onFriendActivity?.(message.user_id);
        if (message?.type === 'train_together') publishTrainTogether();
        if (message?.type === 'admin_activity_sync') publishAdminActivity(null);
        if (message?.type === 'admin_activity')
          publishAdminActivity({ userId: message.user_id, presence: message.presence });
        if (message?.type === 'admin_requests') publishAdminRequestsChanged('message');
      };
      current.onclose = (event) => {
        if (socket !== current) return;
        socket = null;
        socketMarkedOpen = reportPresenceSocketOpen(socketMarkedOpen, false);
        if (probing === current) endProbe('lost');
        // Away from the app, a dropped socket waits for the return, which reads what it missed.
        if (!foreground) lingering = false;
        if (event.code === PRESENCE_SIGNED_OUT) {
          signedOut = true;
          listeners.onSignedOut();
          return;
        }
        retry();
      };
    } catch {
      if (attempt === generation) retry();
    } finally {
      if (attempt === generation) connecting = false;
    }
  }

  function disconnect() {
    generation++;
    connecting = false;
    clearTimeout(retryTimer);
    const current = socket;
    socket = null;
    socketMarkedOpen = reportPresenceSocketOpen(socketMarkedOpen, false);
    if (current && probing === current) endProbe('lost');
    current?.close(1000);
  }

  /** Asks the kept socket to confirm the account; no answer in time starts a new one. */
  function confirmKept(current: WebSocket) {
    probing = current;
    current.send(PRESENCE_SESSION_REQUEST);
    probeTimer = setTimeout(() => {
      if (probing !== current) return;
      // The connection died while the app was away, or the server predates the answer.
      disconnect();
      updateConnection();
    }, PRESENCE_RESUME_PROBE_MS);
  }

  function changeAppState(state: string) {
    const next = state === 'active';
    if (next === foreground) return;
    foreground = next;
    clearTimeout(lingerTimer);
    if (!foreground) {
      // Leaving again before the kept socket answered: the next return asks again.
      clearTimeout(probeTimer);
      probing = null;
      lingering = socket !== null;
      if (lingering)
        lingerTimer = setTimeout(() => {
          lingering = false;
          updateConnection();
        }, PRESENCE_LINGER_MS);
      report();
      updateConnection();
      return;
    }
    const kept = lingering && socket?.readyState === WebSocket.OPEN ? socket : null;
    lingering = false;
    report();
    if (kept) confirmKept(kept);
    else {
      resumed('lost');
      updateConnection();
    }
  }

  function updateConnection() {
    if (eligible()) void connect();
    else disconnect();
  }

  engines++;
  if (!apiOrigin) {
    // No socket to keep: every return to the app reads again.
    const app = AppState.addEventListener('change', (state) => {
      const next = state === 'active';
      if (next && !foreground) resumed('lost');
      foreground = next;
    });
    return {
      report,
      stop() {
        if (stopped) return;
        stopped = true;
        engines--;
        app?.remove();
      },
    };
  }
  // Before or after this engine hears the return (listener order), the socket is kept while it
  // lingers or while it is asked to confirm the account.
  const keptNow = () =>
    (lingering || probing !== null) && socket !== null && socket.readyState === WebSocket.OPEN;
  keptChecks.add(keptNow);
  const app = AppState.addEventListener('change', changeAppState);
  const net = onlineManager.subscribe(updateConnection);
  const heartbeat = setInterval(() => report(true), PRESENCE_HEARTBEAT_MS);
  adminSubscriptionWatchers.add(sendAdminSubscription);
  updateConnection();
  return {
    report,
    stop() {
      if (stopped) return;
      stopped = true;
      engines--;
      keptChecks.delete(keptNow);
      clearTimeout(lingerTimer);
      disconnect();
      app?.remove();
      net();
      clearInterval(heartbeat);
      adminSubscriptionWatchers.delete(sendAdminSubscription);
    },
  };
}
