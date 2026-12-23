// The presence socket's `admin_requests` hint: an administrator's password reset or username
// request lists changed, or the socket reconnected and may have missed that. Separate from
// livePresence (like presenceSocketState.ts) so the bell never pulls in the WebSocket connector.

export type AdminRequestsReason = 'message' | 'reconnect';

const listeners = new Set<(reason: AdminRequestsReason) => void>();

export function onAdminRequestsChanged(listener: (reason: AdminRequestsReason) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Called by livePresence on an `admin_requests` message and when a socket opens. */
export function publishAdminRequestsChanged(reason: AdminRequestsReason): void {
  listeners.forEach((listener) => listener(reason));
}
