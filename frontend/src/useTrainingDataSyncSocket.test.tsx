// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POLL_INTERVALS_MS } from './pollCadence';
import { useTrainingDataSync } from './useTrainingDataSync';

const socket = vi.hoisted(() => ({ open: false, listeners: new Set<() => void>() }));
vi.mock('./presence', () => ({
  isPresenceConnected: () => socket.open,
  onPresenceConnectionChange: (listener: () => void) => {
    socket.listeners.add(listener);
    return () => socket.listeners.delete(listener);
  },
}));

function Harness({ check }: { check: (resumed: boolean) => Promise<void> }) {
  useTrainingDataSync(check, true);
  return null;
}

async function setSocket(open: boolean) {
  socket.open = open;
  await act(async () => socket.listeners.forEach((listener) => listener()));
}

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  socket.open = false;
  socket.listeners.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('checks once when the socket opens again, not as the app opens, then only as a safety net', async () => {
  const check = vi.fn().mockResolvedValue(undefined);
  await act(async () => root.render(<Harness check={check} />));
  await act(async () => vi.advanceTimersByTime(300));
  await setSocket(true);
  expect(check).not.toHaveBeenCalled();

  await act(async () =>
    vi.advanceTimersByTime(POLL_INTERVALS_MS.training_revision.connected - 1_000),
  );
  expect(check).not.toHaveBeenCalled();

  // A dropped socket polls quickly while down, so one that opens just after a check needs none.
  await setSocket(false);
  await act(async () => vi.advanceTimersByTime(POLL_INTERVALS_MS.training_revision.disconnected));
  expect(check).toHaveBeenCalledTimes(1);
  await setSocket(true);
  expect(check).toHaveBeenCalledTimes(1);

  // When the checks failed while it was down (the server restarting), it checks at once.
  await setSocket(false);
  check.mockRejectedValue(new Error('offline'));
  await act(async () =>
    vi.advanceTimersByTime(4 * POLL_INTERVALS_MS.training_revision.disconnected),
  );
  check.mockClear();
  check.mockResolvedValue(undefined);
  await setSocket(true);
  expect(check).toHaveBeenCalledExactlyOnceWith(true);
});
