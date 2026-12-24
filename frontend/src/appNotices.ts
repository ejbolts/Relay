import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';
import {
  APP_NOTICES_WAIT_MS,
  newerAppNotices,
  withAppNotices,
  type AppNotices,
} from './appNoticeRules';

export { APP_NOTICES_WAIT_MS, releaseAtLeast, type AppNotices } from './appNoticeRules';

export interface AppNoticesState {
  /** True once the account has answered, the request has failed, or the wait has run out. */
  ready: boolean;
  /** True only once the account itself has answered, so what its other devices showed is known. */
  answered: boolean;
  notices: AppNotices | null;
  /** Records a notice as seen for the whole account. Failing quietly leaves this device's memory. */
  record: (change: Partial<AppNotices>) => void;
  /** Asks the account again, for a visit that begins without opening the app. */
  askAgain: () => void;
}

const NO_NOTICES: AppNoticesState = {
  ready: true,
  answered: true,
  notices: null,
  record: () => undefined,
  askAgain: () => undefined,
};

export const AppNoticesContext = createContext<AppNoticesState>(NO_NOTICES);
export const useAppNoticesContext = () => useContext(AppNoticesContext);

/**
 * Loads what the account has already seen, so a second device does not repeat What's new or the
 * weekly review. Offline, or if the server is slow, the app carries on with what this device knows.
 */
export function useAppNotices(userId: string | null): AppNoticesState {
  const [state, setState] = useState<{
    userId: string | null;
    ready: boolean;
    answered: boolean;
    notices: AppNotices | null;
  }>({ userId, ready: userId === null, answered: userId === null, notices: null });
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    if (userId === null) {
      setState({ userId, ready: true, answered: true, notices: null });
      return;
    }
    let stopped = false;
    const known = (previous: { userId: string | null; notices: AppNotices | null }) =>
      previous.userId === userId ? previous.notices : null;
    setState((previous) => ({
      userId,
      ready: false,
      answered: false,
      notices: known(previous),
    }));
    const goOn = () => {
      if (!stopped) setState((previous) => ({ ...previous, ready: true }));
    };
    const timer = window.setTimeout(goOn, APP_NOTICES_WAIT_MS);
    void api
      .getAppNotices()
      .then((notices) => {
        if (stopped) return;
        // However late, and from a copy too, it still tells the bell what has been seen. What was
        // recorded here while it was on its way stays recorded.
        setState((previous) => ({
          userId,
          ready: true,
          // This device's saved copy stands in for a slow or missing answer; it is not the answer.
          answered: !notices.saved,
          notices: newerAppNotices(known(previous), notices),
        }));
      }, goOn)
      .finally(() => window.clearTimeout(timer));
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [userId, asked]);

  const record = useCallback(
    (change: Partial<AppNotices>) => {
      if (userId === null) return;
      setState((previous) =>
        previous.userId === userId
          ? {
              ...previous,
              notices: withAppNotices(previous.notices, change),
            }
          : previous,
      );
      void api.saveAppNotices(change).catch(() => undefined);
    },
    [userId],
  );
  const askAgain = useCallback(() => setAsked((times) => times + 1), []);

  const matches = state.userId === userId;
  return {
    ready: matches ? state.ready : userId === null,
    answered: matches ? state.answered : userId === null,
    notices: matches ? state.notices : null,
    record,
    askAgain,
  };
}
