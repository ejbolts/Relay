import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';
import { authErrorMessage } from './authForm';
import { isSavedCopy } from './connectionStatus';
import { pollIntervalMs, shouldRefreshOnActivate } from './pollCadence';
import {
  isPresenceConnected,
  onFriendActivity,
  onFriendPresence,
  onPresenceConnectionChange,
} from './presence';
import { readAhead, takeReadAhead } from './readAhead';
import type { FriendConnections, WorkoutReactions } from './types';

export type FriendConnectionsState = 'loading' | 'ready' | 'locked' | 'error';

const READ_AHEAD_KEY = 'friend-connections';

/** Starts the first read of the friends list before Social's file is in (`readAhead.ts`). */
export function readFriendConnectionsAhead(): void {
  readAhead(READ_AHEAD_KEY, () => api.sharing.friends());
}

/**
 * Friends, requests and blocks for Social, refreshed while `active`: on focus, when the app is
 * shown again or comes back online, when a friend's shared activity or a friendship changes, and
 * every few minutes in case a change was missed. Friends' live activity updates as soon as the
 * presence connection reports it. With `preload`, the list is read once in the background before
 * Social is first opened, so it opens without waiting. The list this device saved shows until the
 * first read answers, and stays when the server cannot be reached.
 */
export function useFriendConnections(active: boolean, preload = false) {
  const [connections, setConnections] = useState<FriendConnections | null>(null);
  const [state, setState] = useState<FriendConnectionsState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const settled = useRef(false);
  const lastLoadedAt = useRef(0);
  const lastVersion = useRef(0);
  // The shown list's read, so a pull to refresh can read it again and wait for the answer.
  const loader = useRef<(() => Promise<void>) | null>(null);
  const savedShown = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Something changed while this was not shown: the next showing reads again however recent the
  // last read is, since the hint does not come twice.
  useEffect(
    () =>
      onFriendActivity(() => {
        lastLoadedAt.current = 0;
      }),
    [],
  );

  useEffect(() => {
    // A background read happens once; refreshing waits until the screen is shown.
    if (!active && (!preload || settled.current)) return;
    let cancelled = false;
    let request = 0;
    let timer: number | undefined;
    if (!savedShown.current && !settled.current) {
      // This device's copy fills the list, in its final shape, until the server answers.
      savedShown.current = true;
      void api.saved
        ?.friends?.()
        .then((saved) => {
          if (!mounted.current || settled.current || !saved) return;
          setConnections((current) => current ?? saved);
          setState(saved.locked ? 'locked' : 'ready');
        })
        .catch(() => undefined);
    }
    function load(): Promise<void> {
      if (document.visibilityState === 'hidden') return Promise.resolve();
      const current = ++request;
      const ahead = settled.current ? undefined : takeReadAhead<FriendConnections>(READ_AHEAD_KEY);
      return (ahead ?? api.sharing.friends())
        .then((next) => {
          if (cancelled || current !== request) return;
          settled.current = true;
          // A saved copy (offline, or the server too slow) is not a fresh read.
          if (!isSavedCopy(next)) lastLoadedAt.current = Date.now();
          setConnections(next);
          setState(next.locked ? 'locked' : 'ready');
          setError(null);
        })
        .catch((reason: unknown) => {
          if (cancelled || current !== request) return;
          settled.current = true;
          if (reason instanceof ApiError && reason.code === 'sharing_required') {
            setConnections(null);
            setState('locked');
            return;
          }
          // Keep the last list on screen; a failed refresh only matters without one.
          setState('error');
          setError(authErrorMessage(reason));
        });
    }
    const manualRefresh = version !== lastVersion.current;
    lastVersion.current = version;
    if (
      manualRefresh ||
      !settled.current ||
      shouldRefreshOnActivate(lastLoadedAt.current, Date.now())
    ) {
      void load();
    }
    loader.current = load;
    if (!active) {
      return () => {
        cancelled = true;
        if (loader.current === load) loader.current = null;
      };
    }
    const schedule = () => {
      if (timer !== undefined) window.clearInterval(timer);
      if (cancelled) return;
      timer = window.setInterval(load, pollIntervalMs('friends', isPresenceConnected()));
    };
    schedule();
    const stopConnection = onPresenceConnectionChange(schedule);
    const stopActivity = onFriendActivity(() => void load());
    window.addEventListener('focus', load);
    window.addEventListener('online', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      cancelled = true;
      if (loader.current === load) loader.current = null;
      if (timer !== undefined) window.clearInterval(timer);
      stopConnection();
      stopActivity();
      window.removeEventListener('focus', load);
      window.removeEventListener('online', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [active, preload, version]);

  useEffect(
    () =>
      onFriendPresence((friendId, presence) =>
        setConnections(
          (current) =>
            current && {
              ...current,
              friends: current.friends.map((friend) =>
                friend.id === friendId ? { ...friend, presence } : friend,
              ),
            },
        ),
      ),
    [],
  );

  const refresh = useCallback(() => setVersion((current) => current + 1), []);
  /** Reads the list again now, settling once it is on screen or the read has failed. */
  const reload = useCallback(() => loader.current?.() ?? Promise.resolve(), []);

  /** Show a reaction straight away, then confirm it with a refresh. */
  const updateReactions = useCallback(
    (workoutId: string, reactions: WorkoutReactions) => {
      setConnections(
        (current) =>
          current && {
            ...current,
            friends: current.friends.map((friend) =>
              friend.latest?.workout.id === workoutId
                ? { ...friend, latest: { ...friend.latest, reactions } }
                : friend,
            ),
          },
      );
      refresh();
    },
    [refresh],
  );

  return { connections, state, error, refresh, reload, updateReactions };
}
