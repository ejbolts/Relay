import { useSyncExternalStore } from 'react';

// Whether the live presence WebSocket is currently open, so polling hooks can relax their cadence
// while push events are flowing and speed back up if the socket drops. Separate from livePresence
// (like requestOutcome.ts) so screens and queries never pull in the WebSocket connector or break
// partial livePresence mocks in tests.

let openSocketCount = 0;
const listeners = new Set<() => void>();

export function isPresenceSocketOpen(): boolean {
  return openSocketCount > 0;
}

export function onPresenceSocketState(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function usePresenceSocketOpen(): boolean {
  return useSyncExternalStore(onPresenceSocketState, isPresenceSocketOpen, () => false);
}

/** Called by livePresence when a socket opens or closes. */
export function reportPresenceSocketOpen(wasOpen: boolean, nextOpen: boolean): boolean {
  if (wasOpen === nextOpen) return nextOpen;
  openSocketCount = Math.max(0, openSocketCount + (nextOpen ? 1 : -1));
  listeners.forEach((listener) => listener());
  return nextOpen;
}
