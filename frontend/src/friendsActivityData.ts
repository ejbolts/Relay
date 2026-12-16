import { useEffect, useState } from 'react';
import { api } from './api';
import { useOpeningSettled } from './openingSettled';
import { pendingFriendRequests } from './profileButton';

/**
 * A count from the server, refreshed whenever `active` turns on or the app regains focus.
 * `load` must keep the same identity between renders, such as a module-level function.
 */
export function useRefreshedCount(
  load: () => Promise<number>,
  active: boolean,
  enabled: boolean,
): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!active || !enabled) return;
    let cancelled = false;
    function refresh() {
      if (document.visibilityState === 'hidden') return;
      void load()
        .then((next) => {
          if (!cancelled) setCount(next);
        })
        .catch(() => undefined);
    }
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load, active, enabled]);
  return enabled ? count : 0;
}

const loadFriendRequestCount = () => api.sharing.choices().then(pendingFriendRequests);

/** Friend requests waiting for an answer, refreshed whenever `active` turns on. */
export function useFriendRequestCount(active: boolean, enabled: boolean): number {
  return useRefreshedCount(loadFriendRequestCount, active, enabled);
}

const loadOpenFeedbackCount = () => api.admin.feedbackSummary().then((summary) => summary.open);

/**
 * App feedback an administrator has not resolved yet, refreshed whenever `active` turns on. Home
 * doesn't need it to open, so it is first read once the opening reads have settled.
 */
export function useOpenFeedbackCount(active: boolean, isAdmin: boolean): number {
  const openingSettled = useOpeningSettled();
  return useRefreshedCount(loadOpenFeedbackCount, active && openingSettled, isAdmin);
}
