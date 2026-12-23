import { onlineManager, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import type { User } from '../../../frontend/src/types';
import {
  ApiError,
  currentUser,
  retryPendingSignOut,
  signIn as requestSignIn,
  signOut as requestSignOut,
} from '../data/api';
import { clearAuthorisedImageCache } from '../data/authorisedImage';
import { beginOpening } from '../data/openingPhase';
import { forgetSessionToken } from '../data/session';
import { onSocketResume, presenceEngineRunning } from '../data/livePresence';
import { nextSessionEpoch, runBeforeSignOut } from './sessionEpoch';
import { forgetCachedUser, offlineUser, publicUser, rememberUser } from './cachedUser';

type Status =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  /** `offline`: opened from the account cached on this phone, not yet confirmed by the server. */
  | { kind: 'signed-in'; user: User; offline?: boolean }
  | { kind: 'error'; message: string };

interface Session {
  status: Status;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  accountDeleted: () => Promise<void>;
  retry: () => void;
  /** The server's newer copy of the signed-in account, such as after a profile edit. */
  updateUser: (user: User) => void;
}

const SessionContext = createContext<Session | null>(null);

/** The session, or null outside a SessionProvider (as in some screen tests). */
export function useOptionalSession() {
  return useContext(SessionContext);
}

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession needs a SessionProvider');
  return session;
}

/** The signed-in account. Only screens behind the sign-in gate may call it. */
export function useUser(): User {
  const { status } = useSession();
  if (status.kind !== 'signed-in') throw new Error('useUser needs a signed-in session');
  return status.user;
}

// A refusal of a session that has already ended here (an old account's late request) leaves the
// session signed in now alone.
const signedOutError = (error: unknown) =>
  error instanceof ApiError && error.status === 401 && !error.staleSession;
// A request that never reached Relay (no connection, timeout, or a 502/503/504 from a proxy
// while Relay restarts) keeps the cached account reachable instead of locking out a workout.
const unreachable = (error: unknown) =>
  !(error instanceof ApiError) || [502, 503, 504].includes(error.status);

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const signedIn = useRef(false);
  const generation = useRef(0);
  const startupController = useRef<AbortController | null>(null);
  useEffect(() => {
    signedIn.current = status.kind === 'signed-in';
  }, [status]);

  const endSession = useCallback(() => {
    generation.current += 1;
    startupController.current?.abort();
    startupController.current = null;
    nextSessionEpoch();
    clearAuthorisedImageCache();
    signedIn.current = false;
    forgetCachedUser();
    setStatus({ kind: 'signed-out' });
    client.clear();
  }, [client]);

  useEffect(() => {
    const controller = new AbortController();
    startupController.current = controller;
    const startedGen = generation.current;
    let settled = false;
    let openedOffline: string | null = null;
    const isStale = () => controller.signal.aborted || generation.current !== startedGen;
    // The account last signed in on this phone (its session still saved) opens at once, and the
    // server confirms it behind it: a refusal still ends the session, and should the saved
    // session turn out to be another account's, that account starts afresh.
    void (async () => {
      const user = await offlineUser();
      if (isStale() || settled || !user) return;
      openedOffline = user.id;
      setStatus({ kind: 'signed-in', user, offline: true });
    })();
    currentUser(controller.signal).then(
      (user) => {
        settled = true;
        if (isStale()) return;
        rememberUser(user);
        if (openedOffline !== null && openedOffline !== user.id) {
          generation.current += 1;
          nextSessionEpoch();
          clearAuthorisedImageCache();
          client.clear();
          setStatus({ kind: 'signed-in', user });
          return;
        }
        setStatus((current) => {
          if (current.kind !== 'signed-in') return { kind: 'signed-in', user };
          const same = JSON.stringify(current.user) === JSON.stringify(user);
          if (same && !current.offline) return current;
          // The same account confirmed: its object stays, so screens keyed on it don't redraw.
          return { kind: 'signed-in', user: same ? current.user : user };
        });
      },
      async (error) => {
        settled = true;
        if (isStale()) return;
        if (signedOutError(error)) {
          if (openedOffline) endSession();
          else {
            forgetCachedUser();
            setStatus({ kind: 'signed-out' });
          }
          return;
        }
        // Once the app is already open offline, never replace a live session with an error screen
        // on a transient startup failure; foreground/online recheck will confirm the session.
        if (openedOffline) return;
        // Offline or proxy restart with this phone's last account and its session still saved:
        // open signed in, so a workout in progress stays reachable. The server confirms it once
        // reachable.
        if (unreachable(error)) {
          const user = await offlineUser();
          if (isStale()) return;
          if (user) {
            setStatus({ kind: 'signed-in', user, offline: true });
            return;
          }
        }
        setStatus({
          kind: 'error',
          message: error instanceof Error ? error.message : '',
        });
      },
    );
    return () => {
      controller.abort();
      if (startupController.current === controller) startupController.current = null;
    };
  }, [attempt, client, endSession]);

  // Confirm the session with the server when the connection returns and when the app comes
  // back to the foreground. Screens stay as they are unless the session has ended.
  const checking = useRef(false);
  const recheck = useCallback(async () => {
    if (!signedIn.current || checking.current) return;
    checking.current = true;
    const startedIn = generation.current;
    try {
      const user = await currentUser(new AbortController().signal);
      if (generation.current !== startedIn) return;
      rememberUser(user);
      setStatus((current) =>
        current.kind === 'signed-in' &&
        !current.offline &&
        JSON.stringify(current.user) === JSON.stringify(user)
          ? current
          : { kind: 'signed-in', user },
      );
    } catch (error) {
      if (signedOutError(error) && generation.current === startedIn && signedIn.current)
        endSession();
    } finally {
      checking.current = false;
    }
  }, [endSession]);

  useEffect(() => {
    // The app feeds onlineManager from NetInfo (src/data/queryClient.ts).
    // Sign-outs the server hasn't confirmed are retried even while signed out, so an earlier
    // account's alerts stop reaching this phone without waiting for the next launch.
    const net = onlineManager.subscribe((online) => {
      if (!online) return;
      void retryPendingSignOut();
      void recheck();
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void retryPendingSignOut();
      // While signed in, the presence socket answers for the session as the app returns.
      if (!presenceEngineRunning()) void recheck();
    });
    // A socket that stayed connected has just confirmed this account (the server checks the
    // session before answering), so only a lost one needs the session confirmed again.
    const resume = onSocketResume((verdict) => {
      if (verdict === 'lost') void recheck();
    });
    return () => {
      net();
      app?.remove();
      resume();
    };
  }, [recheck]);

  // A session that ends elsewhere (signed out on the web, password changed) shows up as a 401 on
  // any request: return to the sign-in form and drop the account's cached data.
  useEffect(
    () =>
      client.getQueryCache().subscribe((event) => {
        const error = event.query.state.error;
        if (signedIn.current && signedOutError(error)) endSession();
      }),
    [client, endSession],
  );

  const signIn = useCallback(
    async (username: string, password: string) => {
      const user = publicUser(await requestSignIn(username, password));
      generation.current += 1;
      startupController.current?.abort();
      startupController.current = null;
      nextSessionEpoch();
      clearAuthorisedImageCache();
      client.clear();
      rememberUser(user);
      // A first open after signing in: Home's reads go first, as on an app launch.
      beginOpening({ signIn: true });
      setStatus({ kind: 'signed-in', user });
    },
    [client],
  );
  const signOut = useCallback(async () => {
    await runBeforeSignOut();
    await requestSignOut();
    endSession();
  }, [endSession]);
  const accountDeleted = useCallback(async () => {
    endSession();
    await forgetSessionToken().catch(() => undefined);
  }, [endSession]);
  const retry = useCallback(() => {
    setStatus({ kind: 'loading' });
    setAttempt((value) => value + 1);
  }, []);
  const updateUser = useCallback((user: User) => {
    if (!signedIn.current) return;
    rememberUser(user);
    setStatus({ kind: 'signed-in', user });
  }, []);

  const value = useMemo(
    () => ({ status, signIn, signOut, retry, updateUser, accountDeleted }),
    [status, signIn, signOut, retry, updateUser, accountDeleted],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
