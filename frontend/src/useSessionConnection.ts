import { useEffect } from 'react';
import { api, ApiError } from './api';
import { emitAuthExpired } from './authEvents';
import { watchPresenceSession } from './presence';

const CHECK_MS = 30_000;
const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
/**
 * How long to wait for the presence socket to confirm this account before opening the session's
 * own socket: at start, and after the presence socket closes (it usually reconnects within a
 * second).
 */
export const PRESENCE_SESSION_WAIT_MS = 5_000;

/**
 * Session security is always enabled, independently of social sharing preferences.
 *
 * Every signed-in window keeps a presence socket open. It says which account it is signed in as,
 * and the server closes it as soon as the session ends. While it has confirmed this account, the
 * session needs neither a socket of its own nor a timed check. Without that confirmation (the
 * presence socket is closed, or the server does not answer), it keeps `/api/auth/ws` open and
 * checks every 30 s. Showing the window again, or coming back online, always checks over HTTP,
 * which also covers a socket that still looks open after the device slept.
 */
export function useSessionConnection(userId: string | null): void {
  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let socket: WebSocket | null = null;
    let retry: number | undefined;
    let fallback: number | undefined;
    let attempts = 0;
    let checking = false;
    // True while the open presence socket has confirmed this account.
    let covered = false;

    function expired() {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(retry);
      window.clearTimeout(fallback);
      socket?.close();
      emitAuthExpired();
    }

    async function check() {
      if (stopped || checking || document.visibilityState === 'hidden') return;
      checking = true;
      try {
        const user = await api.auth.me();
        if (user.id !== userId) expired();
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 401) expired();
        // Offline and server failures must not discard an unfinished workout.
      } finally {
        checking = false;
      }
    }

    function connect() {
      window.clearTimeout(retry);
      if (stopped || covered || socket || typeof WebSocket === 'undefined') return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const current = new WebSocket(`${protocol}//${window.location.host}/api/auth/ws`);
      socket = current;
      current.onopen = () => {
        if (!stopped && socket === current) attempts = 0;
      };
      current.onmessage = (event: MessageEvent) => {
        if (stopped || socket !== current) return;
        try {
          const message = JSON.parse(String(event.data)) as { type?: string; user_id?: string };
          if (message?.type === 'session' && message.user_id !== userId) expired();
        } catch {
          // Ignore unknown/malformed messages.
        }
      };
      current.onclose = (event: CloseEvent) => {
        if (stopped || socket !== current) return;
        socket = null;
        if (event.code === 4401) {
          expired();
          return;
        }
        if (covered || document.visibilityState === 'hidden') return;
        const delay = RETRY_MS[Math.min(attempts++, RETRY_MS.length - 1)];
        retry = window.setTimeout(connect, delay);
      };
    }

    /** Opens the session's own socket unless the presence socket confirms the account first. */
    function waitForPresence() {
      window.clearTimeout(fallback);
      if (stopped || covered || socket) return;
      fallback = window.setTimeout(() => {
        if (document.visibilityState !== 'hidden') connect();
      }, PRESENCE_SESSION_WAIT_MS);
    }

    const stopWatching = watchPresenceSession((state) => {
      if (stopped) return;
      if (state.status === 'signed_out') {
        expired();
      } else if (state.status === 'confirmed') {
        if (state.userId !== userId) {
          expired();
          return;
        }
        covered = true;
        window.clearTimeout(fallback);
        window.clearTimeout(retry);
        const own = socket;
        socket = null;
        own?.close();
      } else {
        covered = false;
        waitForPresence();
      }
    });

    function resume() {
      if (document.visibilityState === 'hidden') return;
      void check();
      waitForPresence();
    }

    // A page restored from the back/forward cache has slept; a page just loaded has already
    // asked the server (AuthGate), so its first pageshow needs no second check.
    function restored(event: PageTransitionEvent) {
      if (event.persisted) resume();
    }

    waitForPresence();
    // HTTP also covers blocked sockets while the presence socket has not confirmed the account.
    const interval = window.setInterval(() => {
      if (!covered) void check();
    }, CHECK_MS);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    window.addEventListener('pageshow', restored);
    return () => {
      stopped = true;
      stopWatching();
      window.clearTimeout(retry);
      window.clearTimeout(fallback);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
      window.removeEventListener('pageshow', restored);
      socket?.close();
    };
  }, [userId]);
}
