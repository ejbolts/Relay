// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { AUTH_EXPIRED_EVENT } from './authEvents';
import { usePresenceConnection } from './presence';
import { PRESENCE_SESSION_WAIT_MS, useSessionConnection } from './useSessionConnection';

class Socket {
  static readonly OPEN = 1;
  static instances: Socket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  close = vi.fn();
  constructor(public url: string) {
    Socket.instances.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  open() {
    this.readyState = Socket.OPEN;
    this.onopen?.();
  }
  answer(message: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  end(code: number) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

const sessionSockets = () => Socket.instances.filter((item) => item.url.endsWith('/api/auth/ws'));
const presenceSockets = () =>
  Socket.instances.filter((item) => item.url.endsWith('/api/presence/ws'));

let root: Root;
let container: HTMLDivElement;
let expired = vi.fn<() => void>();
let visible = 'visible';

function Harness({ userId = 'user-1' }: { userId?: string | null }) {
  useSessionConnection(userId);
  return null;
}

/** Signed in as the app is: the presence socket open beside the session check. */
function SignedInWindow({ userId = 'user-1' }: { userId?: string }) {
  usePresenceConnection(userId);
  useSessionConnection(userId);
  return null;
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('WebSocket', Socket);
  Socket.instances = [];
  visible = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
    () => visible as DocumentVisibilityState,
  );
  vi.spyOn(api.auth, 'me').mockResolvedValue({ id: 'user-1' } as Awaited<
    ReturnType<typeof api.auth.me>
  >);
  expired = vi.fn<() => void>();
  window.addEventListener(AUTH_EXPIRED_EVENT, expired);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<Harness />));
  // Without a presence socket to confirm the account, the session opens its own.
  await vi.advanceTimersByTimeAsync(PRESENCE_SESSION_WAIT_MS);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.removeEventListener(AUTH_EXPIRED_EVENT, expired);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('live session connection', () => {
  it('uses the same-origin cookie-authenticated socket and signs out on revocation without retries', async () => {
    const socket = Socket.instances[0];
    expect(socket.url).toBe(`ws://${window.location.host}/api/auth/ws`);
    socket.end(4401);
    expect(expired).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(Socket.instances).toHaveLength(1);
    expect(api.auth.me).not.toHaveBeenCalled();
  });

  it('retries ordinary disconnects without signing out', async () => {
    Socket.instances[0].end(1006);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(Socket.instances).toHaveLength(2);
    expect(expired).not.toHaveBeenCalled();
  });

  it.each(['visibilitychange', 'online', 'pageshow'])(
    'checks a resumed app on %s',
    async (event) => {
      vi.mocked(api.auth.me).mockRejectedValue(new ApiError('Sign in', 'not_authenticated', 401));
      const target = event === 'visibilitychange' ? document : window;
      // pageshow checks a page restored from the back/forward cache.
      target.dispatchEvent(Object.assign(new Event(event), { persisted: event === 'pageshow' }));
      await act(async () => undefined);
      expect(api.auth.me).toHaveBeenCalledOnce();
      expect(expired).toHaveBeenCalledOnce();
    },
  );

  it('does not check again on the pageshow of a page just loaded', async () => {
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
    await act(async () => undefined);
    expect(api.auth.me).not.toHaveBeenCalled();
  });

  it.each([new TypeError('offline'), new ApiError('Server unavailable', 'http_error', 503)])(
    'preserves the session on a connection/server failure: %s',
    async (error) => {
      vi.mocked(api.auth.me).mockRejectedValue(error);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(expired).not.toHaveBeenCalled();
    },
  );

  it('falls back to HTTP when WebSocket is unavailable', async () => {
    await act(async () => root.render(<Harness userId={null} />));
    vi.stubGlobal('WebSocket', undefined);
    await act(async () => root.render(<Harness />));
    vi.mocked(api.auth.me).mockRejectedValue(new ApiError('Sign in', 'not_authenticated', 401));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(expired).toHaveBeenCalledOnce();
  });

  it('does not poll hidden windows but verifies them on return', async () => {
    visible = 'hidden';
    await vi.advanceTimersByTimeAsync(60_000);
    expect(api.auth.me).not.toHaveBeenCalled();
    visible = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => undefined);
    expect(api.auth.me).toHaveBeenCalledOnce();
  });

  it('rejects a different account on reconnect and ignores stale socket callbacks', async () => {
    const old = Socket.instances[0];
    old.end(1006);
    await vi.advanceTimersByTimeAsync(1_000);
    old.end(4401);
    expect(expired).not.toHaveBeenCalled();
    Socket.instances[1].onmessage?.({
      data: JSON.stringify({ type: 'session', user_id: 'other' }),
    });
    expect(expired).toHaveBeenCalledOnce();
  });

  it('detects an account switched in another tab through the resume check', async () => {
    vi.mocked(api.auth.me).mockResolvedValue({ id: 'other' } as Awaited<
      ReturnType<typeof api.auth.me>
    >);
    window.dispatchEvent(new Event('online'));
    await act(async () => undefined);
    expect(expired).toHaveBeenCalledOnce();
  });

  it('ignores in-flight checks and closes the connection after unmount', async () => {
    let reject: (error: Error) => void = () => undefined;
    vi.mocked(api.auth.me).mockReturnValue(
      new Promise((_, fail) => {
        reject = fail;
      }),
    );
    window.dispatchEvent(new Event('online'));
    await act(async () => root.render(<Harness userId={null} />));
    reject(new ApiError('Sign in', 'not_authenticated', 401));
    await act(async () => undefined);
    expect(expired).not.toHaveBeenCalled();
    expect(Socket.instances[0].close).toHaveBeenCalledOnce();
  });
});

describe('session over the presence socket', () => {
  async function signIn(userId?: string) {
    await act(async () => root.render(<Harness userId={null} />));
    Socket.instances = [];
    await act(async () => root.render(<SignedInWindow userId={userId} />));
    const [presence] = presenceSockets();
    await act(async () => presence.open());
    return presence;
  }

  it('needs no socket or timed check of its own once presence confirms the account', async () => {
    const presence = await signIn();
    expect(presence.sent).toContain(JSON.stringify({ type: 'session' }));
    await act(async () => presence.answer({ type: 'session', user_id: 'user-1' }));
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sessionSockets()).toHaveLength(0);
    expect(api.auth.me).not.toHaveBeenCalled();
    // Showing the window again still checks over HTTP, in case the socket died while asleep.
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => undefined);
    expect(api.auth.me).toHaveBeenCalledOnce();
  });

  it('falls back to its own socket and timed checks while presence is unconfirmed', async () => {
    const presence = await signIn();
    // A server that does not answer: the session opens its own socket after the wait.
    await vi.advanceTimersByTimeAsync(PRESENCE_SESSION_WAIT_MS);
    const [own] = sessionSockets();
    expect(own).toBeDefined();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(api.auth.me).toHaveBeenCalledOnce();

    // A later answer closes it again.
    await act(async () => presence.answer({ type: 'session', user_id: 'user-1' }));
    expect(own.close).toHaveBeenCalledOnce();
    own.end(1000);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sessionSockets()).toHaveLength(1);
    expect(api.auth.me).toHaveBeenCalledOnce();

    // When the presence socket drops and does not confirm again, the own socket returns.
    await act(async () => presence.end(1006));
    await vi.advanceTimersByTimeAsync(PRESENCE_SESSION_WAIT_MS);
    expect(presenceSockets()).toHaveLength(2);
    expect(sessionSockets()).toHaveLength(2);
    expect(expired).not.toHaveBeenCalled();
  });

  it('signs out when the server closes the presence socket for the session', async () => {
    const presence = await signIn();
    await act(async () => presence.answer({ type: 'session', user_id: 'user-1' }));
    await act(async () => presence.end(4401));
    expect(expired).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sessionSockets()).toHaveLength(0);
  });

  it('signs out when the presence socket belongs to another account', async () => {
    const presence = await signIn();
    await act(async () => presence.answer({ type: 'session', user_id: 'other' }));
    expect(expired).toHaveBeenCalledOnce();
  });
});
