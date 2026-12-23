import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState, Pressable, Text, type AppStateStatus } from 'react-native';
import { ApiError, currentUser, retryPendingSignOut, signIn, signOut } from '../data/api';
import { readJson } from '../data/deviceStorage';
import { markHomeDrawn, openingSettled } from '../data/openingPhase';
import { sessionToken } from '../data/session';
import { memoryKv } from '../testing/memoryKvStore';
import { rememberUser } from './cachedUser';
import { registerBeforeSignOut } from './sessionEpoch';
import { SessionProvider, useSession } from './SessionProvider';

jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../testing/memoryKvStore'));
jest.mock('../data/session', () => ({ sessionToken: jest.fn() }));
// The signed-in engine's presence socket, which answers for the session as the app returns.
const mockSocket = { running: false, resume: new Set<(verdict: 'kept' | 'lost') => void>() };
jest.mock('../data/livePresence', () => ({
  presenceEngineRunning: () => mockSocket.running,
  onSocketResume: (listener: (verdict: 'kept' | 'lost') => void) => {
    mockSocket.resume.add(listener);
    return () => void mockSocket.resume.delete(listener);
  },
}));
jest.mock('../data/api', () => ({
  ...jest.requireActual<typeof import('../data/api')>('../data/api'),
  apiOrigin: 'https://relay.test',
  currentUser: jest.fn(),
  retryPendingSignOut: jest.fn(async () => undefined),
  signIn: jest.fn(),
  signOut: jest.fn(async () => undefined),
}));

const user = { id: 'u1', username: 'preview' } as Awaited<ReturnType<typeof currentUser>>;
const unreachable = () =>
  new Error('Could not reach Relay. Check your connection, then try again.');
const CACHE = 'relay.signed-in-user.v1';

function Probe() {
  const { status } = useSession();
  return (
    <Text>
      {status.kind === 'signed-in'
        ? `Signed in as ${status.user.username}${status.offline ? ' (offline)' : ''}`
        : status.kind}
    </Text>
  );
}

let client: QueryClient;
function open() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <Probe />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

async function reconnect() {
  await act(async () => {
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  memoryKv.clear();
  jest.mocked(sessionToken).mockResolvedValue('token');
});
afterEach(() => client.clear());

test('opens offline with the account last signed in on this phone, then confirms it', async () => {
  rememberUser(user);
  jest.mocked(currentUser).mockRejectedValueOnce(unreachable());
  await open();
  expect(await screen.findByText('Signed in as preview (offline)')).toBeVisible();

  jest.mocked(currentUser).mockResolvedValueOnce({ ...user, username: 'preview2' });
  await reconnect();
  expect(await screen.findByText('Signed in as preview2')).toBeVisible();
  expect(readJson<{ user: { username: string } }>(CACHE)?.user.username).toBe('preview2');
});

test('a session that ended while offline signs out once the server answers', async () => {
  rememberUser(user);
  jest.mocked(currentUser).mockRejectedValueOnce(unreachable());
  await open();
  await screen.findByText('Signed in as preview (offline)');

  // Still offline: nothing changes.
  jest.mocked(currentUser).mockRejectedValueOnce(unreachable());
  await reconnect();
  expect(screen.getByText('Signed in as preview (offline)')).toBeVisible();

  jest.mocked(currentUser).mockRejectedValueOnce(new ApiError(401, 'Sign in to continue.'));
  await reconnect();
  expect(await screen.findByText('signed-out')).toBeVisible();
  expect(readJson(CACHE)).toBeNull();
});

test('without a cached account or saved session, an offline launch shows the error', async () => {
  jest.mocked(currentUser).mockRejectedValue(unreachable());
  await open();
  expect(await screen.findByText('error')).toBeVisible();

  // A cached account whose session token is gone does not open either.
  client.clear();
  await screen.unmount();
  rememberUser(user);
  jest.mocked(sessionToken).mockResolvedValue(null);
  await open();
  expect(await screen.findByText('error')).toBeVisible();
});

test('a signed-out answer ends the session and forgets the cached account', async () => {
  rememberUser(user);
  jest.mocked(currentUser).mockRejectedValue(new ApiError(401, 'Sign in to continue.'));
  await open();
  expect(await screen.findByText('signed-out')).toBeVisible();
  expect(readJson(CACHE)).toBeNull();
});

test('signing in starts an opening: what waits for Home waits until it has drawn', async () => {
  jest.mocked(currentUser).mockRejectedValue(new ApiError(401, 'Sign in to continue.'));
  jest.mocked(signIn).mockResolvedValueOnce(user);
  function SignInControl() {
    const { signIn: doSignIn } = useSession();
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign in"
        onPress={() => void doSignIn('preview', 'password')}
      />
    );
  }
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <Probe />
        <SignInControl />
      </SessionProvider>
    </QueryClientProvider>,
  );
  expect(await screen.findByText('signed-out')).toBeVisible();
  expect(openingSettled()).toBe(true);

  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Signed in as preview')).toBeVisible();
  expect(openingSettled()).toBe(false);
  markHomeDrawn();
  await waitFor(() => expect(openingSettled()).toBe(true));
});

test('a sign-out still waiting for the server is retried on reconnect while signed out', async () => {
  jest.mocked(currentUser).mockRejectedValue(new ApiError(401, 'Sign in to continue.'));
  jest.mocked(retryPendingSignOut).mockResolvedValue(undefined);
  await open();
  expect(await screen.findByText('signed-out')).toBeVisible();
  jest.mocked(retryPendingSignOut).mockClear();
  await reconnect();
  expect(retryPendingSignOut).toHaveBeenCalledTimes(1);
  expect(currentUser).toHaveBeenCalledTimes(1);
});

test('coming back to the app confirms the session, unless the kept socket already has', async () => {
  const appStates: ((state: AppStateStatus) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    appStates.push(listener);
    return { remove: jest.fn() };
  });
  const returnToApp = () => act(async () => appStates.forEach((listener) => listener('active')));
  const resume = (verdict: 'kept' | 'lost') =>
    act(async () => mockSocket.resume.forEach((listener) => listener(verdict)));
  jest.mocked(currentUser).mockResolvedValue(user);
  try {
    await open();
    await screen.findByText('Signed in as preview');
    expect(currentUser).toHaveBeenCalledTimes(1);

    // No socket running: the server is asked as before.
    await returnToApp();
    await waitFor(() => expect(currentUser).toHaveBeenCalledTimes(2));

    mockSocket.running = true;
    await returnToApp();
    await resume('kept');
    expect(currentUser).toHaveBeenCalledTimes(2);
    await resume('lost');
    await waitFor(() => expect(currentUser).toHaveBeenCalledTimes(3));
  } finally {
    mockSocket.running = false;
    jest.restoreAllMocks();
  }
});

test('signing in remembers the account for offline launches', async () => {
  jest.mocked(currentUser).mockResolvedValue(user);
  await open();
  await screen.findByText('Signed in as preview');
  await waitFor(() => expect(readJson(CACHE)).toEqual({ origin: 'https://relay.test', user }));
});

test('signOut runs registered beforeSignOut cleanups before revoking the token and ignores errors', async () => {
  const order: string[] = [];
  jest.mocked(currentUser).mockResolvedValue(user);
  jest.mocked(signOut).mockImplementation(async () => {
    order.push('revoke');
  });
  const unregisterOk = registerBeforeSignOut(async () => {
    order.push('cleanup');
  });
  const unregisterFail = registerBeforeSignOut(async () => {
    throw new Error('cleanup failed');
  });
  function SignOutButton() {
    const { signOut: doSignOut } = useSession();
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        onPress={() => void doSignOut()}
      />
    );
  }
  try {
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    await render(
      <QueryClientProvider client={client}>
        <SessionProvider>
          <Probe />
          <SignOutButton />
        </SessionProvider>
      </QueryClientProvider>,
    );
    await screen.findByText('Signed in as preview');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('signed-out')).toBeVisible();
    expect(order).toEqual(['cleanup', 'revoke']);
  } finally {
    unregisterOk();
    unregisterFail();
  }
});

test('a hanging beforeSignOut handler still lets signOut proceed after about 2 s', async () => {
  jest.useFakeTimers();
  jest.mocked(currentUser).mockResolvedValue(user);
  const unregisterHang = registerBeforeSignOut(() => new Promise(() => undefined));
  function SignOutButton() {
    const { signOut: doSignOut } = useSession();
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        onPress={() => void doSignOut()}
      />
    );
  }
  try {
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const view = await render(
      <QueryClientProvider client={client}>
        <SessionProvider>
          <Probe />
          <SignOutButton />
        </SessionProvider>
      </QueryClientProvider>,
    );
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(screen.getByText('Signed in as preview')).toBeVisible();

    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    await act(async () => jest.advanceTimersByTimeAsync(1900));
    expect(signOut).not.toHaveBeenCalled();

    await act(async () => jest.advanceTimersByTimeAsync(200));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen.getByText('signed-out')).toBeVisible();
    await view.unmount();
  } finally {
    unregisterHang();
    jest.useRealTimers();
  }
});

test("a late refusal of an old session's request leaves the session signed in now alone", async () => {
  jest.mocked(currentUser).mockResolvedValue(user);
  await open();
  await screen.findByText('Signed in as preview');

  const refused = (stale: boolean) => () =>
    Promise.reject(new ApiError(401, 'Sign in to continue.', undefined, stale));
  await act(async () => {
    await client.fetchQuery({ queryKey: ['old-request'], queryFn: refused(true) }).catch(() => {});
  });
  expect(screen.getByText('Signed in as preview')).toBeVisible();

  // A refusal of the session saved now still signs out.
  await act(async () => {
    await client.fetchQuery({ queryKey: ['request'], queryFn: refused(false) }).catch(() => {});
  });
  expect(await screen.findByText('signed-out')).toBeVisible();
});

test("a session change while the offline account is checked at launch doesn't leave it loading", async () => {
  rememberUser(user);
  jest.mocked(currentUser).mockRejectedValue(unreachable());
  jest.mocked(sessionToken).mockRejectedValue(new Error('Your account changed'));
  await open();
  expect(await screen.findByText('error')).toBeVisible();
});

test('proxy 502/503/504 responses open the cached account offline instead of locking it out', async () => {
  rememberUser(user);
  jest.mocked(currentUser).mockRejectedValueOnce(new ApiError(503, 'Service unavailable'));
  await open();
  expect(await screen.findByText('Signed in as preview (offline)')).toBeVisible();
});

test('opens the cached account at once while the server confirms it, and still signs out on a late 401', async () => {
  jest.useFakeTimers();
  try {
    rememberUser(user);
    let rejectMe!: (reason: unknown) => void;
    jest
      .mocked(currentUser)
      .mockImplementationOnce(() => new Promise((_resolve, reject) => (rejectMe = reject)));
    await open();
    expect(await screen.findByText('Signed in as preview (offline)')).toBeVisible();

    await act(async () => rejectMe(new ApiError(401, 'Sign in to continue.')));
    expect(screen.getByText('signed-out')).toBeVisible();
    expect(readJson(CACHE)).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test('when the saved session turns out to be another account, it starts afresh', async () => {
  rememberUser(user);
  const other = { id: 'u2', username: 'other' } as Awaited<ReturnType<typeof currentUser>>;
  let answer!: (value: typeof other) => void;
  jest
    .mocked(currentUser)
    .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  await open();
  expect(await screen.findByText('Signed in as preview (offline)')).toBeVisible();
  client.setQueryData(['exercises'], ['preview’s']);

  await act(async () => answer(other));
  expect(screen.getByText('Signed in as other')).toBeVisible();
  expect(client.getQueryData(['exercises'])).toBeUndefined();
  expect(readJson<{ user: { id: string } }>(CACHE)?.user.id).toBe('u2');
});

test('a delayed startup response cannot restore the previous account after sign-out and switch', async () => {
  jest.useFakeTimers();
  const userB = { id: 'u2', username: 'other' } as Awaited<ReturnType<typeof currentUser>>;
  try {
    rememberUser(user);
    let resolveStartup!: (value: typeof user) => void;
    jest
      .mocked(currentUser)
      .mockImplementationOnce(() => new Promise((resolve) => (resolveStartup = resolve)));
    jest.mocked(signIn).mockResolvedValueOnce(userB);
    function SwitchControls() {
      const { signOut: doSignOut, signIn: doSignIn } = useSession();
      return (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            onPress={() => void doSignOut()}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign in B"
            onPress={() => void doSignIn('other', 'password')}
          />
        </>
      );
    }
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const view = await render(
      <QueryClientProvider client={client}>
        <SessionProvider>
          <Probe />
          <SwitchControls />
        </SessionProvider>
      </QueryClientProvider>,
    );
    await act(async () => jest.advanceTimersByTimeAsync(400));
    expect(screen.getByText('Signed in as preview (offline)')).toBeVisible();

    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(screen.getByText('signed-out')).toBeVisible();

    await fireEvent.press(screen.getByRole('button', { name: 'Sign in B' }));
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(screen.getByText('Signed in as other')).toBeVisible();

    // Account A's delayed startup response resolves now -> must be ignored.
    await act(async () => resolveStartup(user));
    expect(screen.getByText('Signed in as other')).toBeVisible();
    expect(readJson<{ user: { id: string } }>(CACHE)?.user.id).toBe('u2');
    await view.unmount();
  } finally {
    jest.useRealTimers();
  }
});

test('a non-401 server error arriving after slow-start offline open keeps the session open offline', async () => {
  jest.useFakeTimers();
  try {
    rememberUser(user);
    let rejectMe!: (reason: unknown) => void;
    jest
      .mocked(currentUser)
      .mockImplementationOnce(() => new Promise((_resolve, reject) => (rejectMe = reject)));
    const view = await open();
    await act(async () => jest.advanceTimersByTimeAsync(400));
    expect(screen.getByText('Signed in as preview (offline)')).toBeVisible();

    await act(async () => rejectMe(new ApiError(500, 'Internal error')));
    expect(screen.getByText('Signed in as preview (offline)')).toBeVisible();
    await view.unmount();
  } finally {
    jest.useRealTimers();
  }
});
