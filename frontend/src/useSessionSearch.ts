import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { captureAccountCacheScope, type AccountCacheScope } from './accountCacheScope';
import type { SessionSearchAnswer, SessionSearchResult } from './workoutSearch';

/** One search: what was typed, and the page of its results. */
export interface SessionSearchRequest {
  query: string;
  page: number;
}

/** What came of a search. Without an answer it failed, or could not reach the server. */
export interface SessionSearchOutcome {
  asked: SessionSearchRequest;
  answer?: SessionSearchAnswer;
  offline?: boolean;
  error?: string;
}

/** What the search shows. */
export interface SessionSearchView {
  query: string;
  outcome: SessionSearchOutcome | null;
  /** The result that is open. */
  found: SessionSearchResult | null;
  /** How far down the results were when it was opened. */
  scroll: number;
}

const NEW_SEARCH: SessionSearchView = { query: '', outcome: null, found: null, scroll: 0 };

/**
 * The search that was open when a result led to another screen, such as its editor or an exercise.
 * The browser's history entry carries its number, so only Back to that entry opens it again:
 * coming back to Sessions from the tab bar replaces the entry. Kept outside the screen, which is
 * made anew when an exercise opens, and only for the account that searched.
 */
let left: { entry: number; view: SessionSearchView; scope: AccountCacheScope } | null = null;
let entries = 0;

/** Whether the session search is open over the list, and what it shows. `shown`: the list is. */
export function useSessionSearch(shown: boolean) {
  const [view, setView] = useState<SessionSearchView | null>(null);
  const latest = useRef<SessionSearchView | null>(null);
  const change = useCallback((next: SessionSearchView | null) => {
    latest.current = next;
  }, []);
  const show = useCallback((next: SessionSearchView | null) => {
    latest.current = next;
    setView(next);
  }, []);

  useLayoutEffect(() => {
    if (!shown) return;
    const entry = (window.history.state as { sessionSearch?: unknown } | null)?.sessionSearch;
    if (left && entry === left.entry) {
      if (left.scope.isCurrent()) show(left.view);
      left = null;
    }
    // Runs before the app adds the next screen's entry, so this one is still the list's.
    return () => {
      if (!latest.current) return;
      entries += 1;
      left = { entry: entries, view: latest.current, scope: captureAccountCacheScope() };
      window.history.replaceState({ ...window.history.state, sessionSearch: entries }, '');
      show(null);
    };
  }, [show, shown]);

  return {
    /** What to open the search with, or null while it is closed. */
    view: shown ? view : null,
    open: useCallback(() => show(NEW_SEARCH), [show]),
    close: useCallback(() => show(null), [show]),
    /** Called as the search changes, to have it when the screen is left. */
    onChange: change,
  };
}
