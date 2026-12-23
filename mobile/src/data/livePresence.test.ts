import { onlineManager } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';
import {
  connectLivePresence,
  isPresenceSocketOpen,
  onAdminActivity,
  onSocketResume,
  onTrainTogether,
  PRESENCE_LINGER_MS,
  PRESENCE_RESUME_PROBE_MS,
  presenceEngineRunning,
  socketKeptOpen,
  unlessSocketKept,
} from './livePresence';
import { sessionToken } from './session';

jest.mock('./api', () => ({
  apiOrigin: 'https://relay.test',
  serverOrigin: () => 'https://relay.test',
  clientVersionHeaders: () => ({ 'X-Relay-Version': '1.3.2' }),
}));
jest.mock('./deviceStorage', () => ({
  newId: () => 'phone-id',
  readJson: () => null,
  writeJson: () => true,
}));
jest.mock('./session', () => ({ sessionToken: jest.fn(async () => 'phone-token') }));

class Socket {
  static readonly OPEN = 1;
  static instances: Socket[] = [];
  readyState = 0;
  onopen?: () => void;
  onclose?: (event: { code: number }) => void;
  onmessage?: (event: { data: string }) => void;
  send = jest.fn();
  close = jest.fn();

  constructor(
    readonly url: string,
    readonly protocols: string[],
    readonly options: { headers: Record<string, string> },
  ) {
    Socket.instances.push(this);
  }

  open() {
    this.readyState = Socket.OPEN;
    this.onopen?.();
  }
}

const originalSocket = globalThis.WebSocket;
const originalAppState = AppState.currentState;
const listeners = () => ({
  readWorkout: () => null,
  onOpen: jest.fn(),
  onActiveWorkout: jest.fn(),
  onFriendPresence: jest.fn(),
  onNotifications: jest.fn(),
  onTrainingRevision: jest.fn(),
  onFriendActivity: jest.fn(),
  onSignedOut: jest.fn(),
});
let changeAppState: (state: AppStateStatus) => void;
let live: ReturnType<typeof connectLivePresence> | undefined;

beforeEach(() => {
  jest.useFakeTimers();
  Socket.instances = [];
  globalThis.WebSocket = Socket as unknown as typeof WebSocket;
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    changeAppState = listener;
    return { remove: jest.fn() };
  });
  onlineManager.setOnline(true);
});

afterEach(() => {
  live?.stop();
  jest.useRealTimers();
  jest.restoreAllMocks();
  AppState.currentState = originalAppState;
  globalThis.WebSocket = originalSocket;
});

test('uses bearer auth, sends foreground state and relays server updates', async () => {
  const callbacks = listeners();
  live = connectLivePresence(callbacks);
  await Promise.resolve();
  const [socket] = Socket.instances;
  expect(socket.url).toBe('wss://relay.test/api/presence/ws');
  expect(socket.options.headers).toMatchObject({
    Authorization: 'Bearer phone-token',
    'X-Relay-Version': '1.3.2',
  });
  socket.open();
  expect(callbacks.onOpen).toHaveBeenCalledTimes(1);
  expect(JSON.parse(socket.send.mock.calls[0][0])).toEqual({
    type: 'state',
    device: 'phone-id',
    visible: true,
    workout: null,
  });
  live.report();
  expect(socket.send).toHaveBeenCalledTimes(1);

  socket.onmessage?.({ data: '{"type":"active_workout"}' });
  const presence = { type: 'presence', user_id: 'friend-id', presence: { online: true } };
  socket.onmessage?.({ data: JSON.stringify(presence) });
  socket.onmessage?.({ data: 'invalid JSON' });
  expect(callbacks.onActiveWorkout).toHaveBeenCalledTimes(1);
  expect(callbacks.onFriendPresence).toHaveBeenCalledWith(presence);
  socket.onmessage?.({ data: '{"type":"notifications"}' });
  expect(callbacks.onNotifications).toHaveBeenCalledTimes(1);
  socket.onmessage?.({ data: '{"type":"training_revision","revision":"rev-9"}' });
  expect(callbacks.onTrainingRevision).toHaveBeenCalledWith('rev-9');
  socket.onmessage?.({ data: '{"type":"friend_activity","user_id":"friend-id"}' });
  expect(callbacks.onFriendActivity).toHaveBeenCalledWith('friend-id');
  expect(callbacks.onFriendPresence).toHaveBeenCalledTimes(1);
  expect(isPresenceSocketOpen()).toBe(true);

  // A minute after leaving the app the socket closes, and coming back opens a new one.
  changeAppState('background');
  await jest.advanceTimersByTimeAsync(PRESENCE_LINGER_MS);
  expect(isPresenceSocketOpen()).toBe(false);
  expect(socket.close).toHaveBeenCalledWith(1000);
  socket.onmessage?.({ data: '{"type":"active_workout"}' });
  expect(callbacks.onActiveWorkout).toHaveBeenCalledTimes(1);

  changeAppState('active');
  await Promise.resolve();
  expect(Socket.instances).toHaveLength(2);
});

test('keeps the socket, hidden, after leaving the app; a quick return it answers misses nothing', async () => {
  const heard = jest.fn();
  const stopHearing = onSocketResume(heard);
  const callbacks = { ...listeners(), userId: 'me', onResume: jest.fn() };
  live = connectLivePresence(callbacks);
  expect(presenceEngineRunning()).toBe(true);
  await Promise.resolve();
  const [socket] = Socket.instances;
  socket.open();
  const sent = () => socket.send.mock.calls.map(([data]) => JSON.parse(data));
  expect(socketKeptOpen()).toBe(false);

  changeAppState('background');
  expect(socket.close).not.toHaveBeenCalled();
  expect(isPresenceSocketOpen()).toBe(true);
  // Data the socket pushes needn't be read on the return, whichever hears it first.
  expect(socketKeptOpen()).toBe(true);
  expect(unlessSocketKept()).toBe(false);
  expect(sent().at(-1)).toMatchObject({ type: 'state', visible: false });
  // Pushes still arrive while the app is away.
  socket.onmessage?.({ data: '{"type":"active_workout"}' });
  expect(callbacks.onActiveWorkout).toHaveBeenCalledTimes(1);

  changeAppState('active');
  expect(sent().at(-2)).toMatchObject({ type: 'state', visible: true });
  expect(sent().at(-1)).toEqual({ type: 'session' });
  expect(callbacks.onResume).not.toHaveBeenCalled();
  expect(socketKeptOpen()).toBe(true);
  socket.onmessage?.({ data: '{"type":"session","user_id":"me"}' });
  expect(callbacks.onResume).toHaveBeenCalledWith('kept');
  expect(socketKeptOpen()).toBe(false);
  expect(heard).toHaveBeenCalledWith('kept');
  await jest.advanceTimersByTimeAsync(PRESENCE_RESUME_PROBE_MS);
  expect(socket.close).not.toHaveBeenCalled();
  expect(Socket.instances).toHaveLength(1);
  expect(callbacks.onOpen).toHaveBeenCalledTimes(1);

  // An answer for another account is no confirmation.
  changeAppState('background');
  changeAppState('active');
  socket.onmessage?.({ data: '{"type":"session","user_id":"someone-else"}' });
  expect(callbacks.onResume).toHaveBeenLastCalledWith('lost');
  stopHearing();
  changeAppState('background');
  live.stop();
  expect(presenceEngineRunning()).toBe(false);
  expect(socketKeptOpen()).toBe(false);
});

test('a return the kept socket does not answer, or one after the minute, reads again on a new socket', async () => {
  const callbacks = { ...listeners(), onResume: jest.fn() };
  live = connectLivePresence(callbacks);
  await Promise.resolve();
  const [first] = Socket.instances;
  first.open();
  changeAppState('background');
  changeAppState('active');
  expect(socketKeptOpen()).toBe(true);
  await jest.advanceTimersByTimeAsync(PRESENCE_RESUME_PROBE_MS);
  expect(callbacks.onResume).toHaveBeenLastCalledWith('lost');
  expect(socketKeptOpen()).toBe(false);
  expect(first.close).toHaveBeenCalledWith(1000);
  expect(Socket.instances).toHaveLength(2);

  const second = Socket.instances[1];
  second.open();
  changeAppState('background');
  await jest.advanceTimersByTimeAsync(PRESENCE_LINGER_MS);
  expect(second.close).toHaveBeenCalledWith(1000);
  expect(socketKeptOpen()).toBe(false);
  changeAppState('active');
  expect(unlessSocketKept()).toBe(true);
  expect(callbacks.onResume).toHaveBeenCalledTimes(2);
  expect(callbacks.onResume).toHaveBeenLastCalledWith('lost');
  await Promise.resolve();
  expect(Socket.instances).toHaveLength(3);
});

test('retries a dropped socket and stops on session revocation', async () => {
  const callbacks = listeners();
  live = connectLivePresence(callbacks);
  await Promise.resolve();
  Socket.instances[0].onclose?.({ code: 1006 });
  await jest.advanceTimersByTimeAsync(1_000);
  const [, retry] = Socket.instances;
  expect(retry).toBeDefined();
  retry.onclose?.({ code: 4401 });
  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
  await jest.advanceTimersByTimeAsync(30_000);
  expect(callbacks.onSignedOut).toHaveBeenCalledTimes(1);
  expect(Socket.instances).toHaveLength(2);
});

test('does not open a late socket after losing the network while reading the token', async () => {
  let resolveToken!: (token: string) => void;
  jest
    .mocked(sessionToken)
    .mockImplementationOnce(() => new Promise((resolve) => (resolveToken = resolve)));
  live = connectLivePresence(listeners());
  onlineManager.setOnline(false);
  resolveToken('started-online');
  await Promise.resolve();
  expect(Socket.instances).toHaveLength(0);

  onlineManager.setOnline(true);
  await Promise.resolve();
  expect(Socket.instances).toHaveLength(1);
});

// Mobile batch 4, B6: the admin console's live activity.
test('subscribes to admin activity only while the console listens, and relays it', async () => {
  live = connectLivePresence(listeners());
  await Promise.resolve();
  const [socket] = Socket.instances;
  socket.open();
  const sent = () => socket.send.mock.calls.map(([data]) => JSON.parse(data));
  expect(sent().some((message) => message.type === 'admin_activity')).toBe(false);

  const heard = jest.fn();
  const stop = onAdminActivity(heard);
  expect(sent().at(-1)).toEqual({ type: 'admin_activity', enabled: true });
  const presence = { online: true, last_active_at: '2026-01-01T00:00:00Z', workout: null };
  socket.onmessage?.({ data: JSON.stringify({ type: 'admin_activity', user_id: 'u1', presence }) });
  socket.onmessage?.({ data: '{"type":"admin_activity_sync"}' });
  expect(heard.mock.calls).toEqual([[{ userId: 'u1', presence }], [null]]);

  stop();
  expect(sent().at(-1)).toEqual({ type: 'admin_activity', enabled: false });
});

test('tells train-together listeners about its message and every reconnect, until they leave', async () => {
  const heard = jest.fn();
  const stopListening = onTrainTogether(heard);
  live = connectLivePresence(listeners());
  await Promise.resolve();
  const [socket] = Socket.instances;
  socket.open();
  // Opening the socket is a reason to read the session again: messages sent while down are lost.
  expect(heard).toHaveBeenCalledTimes(1);
  expect(heard).toHaveBeenLastCalledWith('reconnect');
  socket.onmessage?.({ data: '{"type":"train_together"}' });
  expect(heard).toHaveBeenCalledTimes(2);
  expect(heard).toHaveBeenLastCalledWith('message');
  socket.onmessage?.({ data: '{"type":"active_workout"}' });
  expect(heard).toHaveBeenCalledTimes(2);
  stopListening();
  socket.onmessage?.({ data: '{"type":"train_together"}' });
  expect(heard).toHaveBeenCalledTimes(2);
});
