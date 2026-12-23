import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';
import { authErrorMessage } from './authForm';
import { isSavedCopy } from './connectionStatus';
import { pollIntervalMs, shouldRefreshOnActivate } from './pollCadence';
import { isPresenceConnected, onFriendActivity, onPresenceConnectionChange } from './presence';
import { readAhead, takeReadAhead } from './readAhead';
import type { Timeline, TimelineItem } from './types';

const PAGE_SIZE = 10;
/** The most workouts one request returns; a longer feed refreshes only its newest part. */
const MAX_PAGE_SIZE = 50;

export type TimelineState = 'loading' | 'ready' | 'locked' | 'error';

const READ_AHEAD_KEY = 'timeline';

/** Starts the feed's first read before Social's file is in; `useTimeline` takes it (`readAhead.ts`). */
export function readTimelineAhead(): void {
  readAhead(READ_AHEAD_KEY, () => api.sharing.timeline(0, PAGE_SIZE));
}

function withoutRepeats(items: TimelineItem[]): TimelineItem[] {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(item.workout.id) && seen.add(item.workout.id));
}

/**
 * Social's feed, a page at a time. While `active` it reloads on focus, when the app is shown
 * again or comes back online, when a friend's shared activity changes, and every few minutes in
 * case a change was missed. With `preload`, the first page is read once in the background before
 * the feed is first shown.
 * The newest page this device saved shows until the first read answers, and stays when the
 * server cannot be reached, instead of a skeleton or an error.
 */
export function useTimeline(active: boolean, preload = false) {
  const [items, setItems] = useState<TimelineItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [state, setState] = useState<TimelineState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [version, setVersion] = useState(0);
  const shown = useRef(0);
  shown.current = items?.length ?? 0;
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
    // A background read happens once; refreshing waits until the feed is shown.
    if (!active && (!preload || settled.current)) return;
    let cancelled = false;
    let request = 0;
    let timer: number | undefined;
    if (!savedShown.current && !settled.current) {
      // This device's copy fills the feed, in its final shape, until the server answers.
      savedShown.current = true;
      void api.saved
        ?.timeline?.()
        .then((saved) => {
          // Kept across a re-run (the feed opened while preloading), but never after the read.
          if (!mounted.current || settled.current || !saved) return;
          setItems((existing) => existing ?? withoutRepeats(saved.items));
          setHasMore(saved.has_more);
          setState('ready');
        })
        .catch(() => undefined);
    }
    function load(): Promise<void> {
      if (document.visibilityState === 'hidden') return Promise.resolve();
      const current = ++request;
      const size = Math.min(MAX_PAGE_SIZE, Math.max(PAGE_SIZE, shown.current));
      const ahead = settled.current ? undefined : takeReadAhead<Timeline>(READ_AHEAD_KEY);
      return (ahead ?? api.sharing.timeline(0, size))
        .then((page) => {
          if (cancelled || current !== request) return;
          settled.current = true;
          // A saved copy (offline, or the server too slow) is not a fresh read: the next visit
          // still asks the server.
          if (!isSavedCopy(page)) lastLoadedAt.current = Date.now();
          setItems((existing) => {
            // Workouts beyond the reloaded part stay as they were.
            const kept = existing && existing.length > size ? existing.slice(size) : [];
            if (!kept.length) setHasMore(page.has_more);
            return withoutRepeats([...page.items, ...kept]);
          });
          setState('ready');
          setError(null);
        })
        .catch((reason: unknown) => {
          if (cancelled || current !== request) return;
          settled.current = true;
          if (reason instanceof ApiError && reason.code === 'sharing_required') {
            setItems(null);
            setState('locked');
            return;
          }
          // Keep the last feed on screen; a failed refresh only matters without one.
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
      timer = window.setInterval(load, pollIntervalMs('timeline', isPresenceConnected()));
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

  const refresh = useCallback(() => setVersion((current) => current + 1), []);
  /** Reads the list again now, settling once it is on screen or the read has failed. */
  const reload = useCallback(() => loader.current?.() ?? Promise.resolve(), []);

  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    setError(null);
    try {
      const page = await api.sharing.timeline(shown.current, PAGE_SIZE);
      setItems((existing) => withoutRepeats([...(existing ?? []), ...page.items]));
      setHasMore(page.has_more);
    } catch (reason) {
      setError(authErrorMessage(reason));
    } finally {
      setLoadingMore(false);
    }
  }, []);

  const update = useCallback(
    (workoutId: string, change: (item: TimelineItem) => TimelineItem) =>
      setItems(
        (existing) =>
          existing && existing.map((item) => (item.workout.id === workoutId ? change(item) : item)),
      ),
    [],
  );

  return { items, hasMore, state, error, loadingMore, refresh, reload, loadMore, update };
}
