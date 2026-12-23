// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { useActiveWorkoutSync } from './activeWorkoutSync';
import { POLL_INTERVALS_MS } from './pollCadence';

const socket = vi.hoisted(() => ({ open: false, listeners: new Set<() => void>() }));
vi.mock('./presence', () => ({
  isPresenceConnected: () => socket.open,
  onPresenceConnectionChange: (listener: () => void) => {
    socket.listeners.add(listener);
    return () => socket.listeners.delete(listener);
  },
}));

function Sync() {
  useActiveWorkoutSync('me');
  return null;
}

let root: Root;
let host: HTMLDivElement;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  socket.open = false;
  socket.listeners.clear();
  vi.spyOn(api, 'activeWorkout').mockResolvedValue({ revision: 0, draft: null });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<Sync />));
  await act(async () => vi.advanceTimersByTimeAsync(0));
  vi.mocked(api.activeWorkout).mockClear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function readsDuring(ms: number) {
  vi.mocked(api.activeWorkout).mockClear();
  await act(async () => vi.advanceTimersByTimeAsync(ms));
  return vi.mocked(api.activeWorkout).mock.calls.length;
}

it('reads the shared workout on the quick fallback while the presence socket is closed', async () => {
  const { disconnected } = POLL_INTERVALS_MS.active_workout_idle;
  expect(await readsDuring(disconnected * 4)).toBe(4);
});

it('only reads on the slow safety cadence while the socket pushes changes', async () => {
  socket.open = true;
  await act(async () => socket.listeners.forEach((listener) => listener()));
  const { connected } = POLL_INTERVALS_MS.active_workout_idle;
  expect(await readsDuring(connected - 1_000)).toBe(0);
  expect(await readsDuring(1_000)).toBe(1);
  // The socket closing brings the quick fallback back at once.
  socket.open = false;
  await act(async () => socket.listeners.forEach((listener) => listener()));
  expect(await readsDuring(POLL_INTERVALS_MS.active_workout_idle.disconnected)).toBe(1);
});
