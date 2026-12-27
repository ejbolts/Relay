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
 * The list's history entry carries its number, so only going back to that entry opens it again:
 * coming back to Sessions from the tab bar replaces the entry. Kept outside the screen, which is
 * made anew when an exercise opens, and only for the account that searched.
 */
let left: { search: number; view: SessionSearchView; scope: AccountCacheScope } | null = null;
let searches = 0;

/** The browser's current history entry: its place among the app's own, and a search's number. */
const historyEntry = () =>
  (window.history.state ?? {}) as { index?: unknown; sessionSearch?: unknown };
const numberEntry = (sessionSearch: number) =>
  window.history.replaceState({ ...historyEntry(), sessionSearch }, '');

/** Whether the session search is open over the list, and what it shows. `shown`: the list is. */
export function useSessionSearch(shown: boolean) {
  const [view, setView] = useState<SessionSearchView | null>(null);
  const latest = useRef<SessionSearchView | null>(null);
  /** The open search's number, and the place of the list's history entry. */
  const current = useRef<{ search: number; index: unknown }>({ search: 0, index: null });
  const change = useCallback((next: SessionSearchView | null) => {
    latest.current = next;
  }, []);
  const show = useCallback((next: SessionSearchView | null) => {
    latest.current = next;
    setView(next);
  }, []);

  useLayoutEffect(() => {
    if (!shown) return;
    const { index, sessionSearch } = historyEntry();
    if (left && sessionSearch === left.search) {
      if (left.scope.isCurrent()) {
        current.current = { search: left.search, index };
        show(left.view);
      }
      left = null;
    }
    return () => {
      if (!latest.current) return;
      const { search, index: listIndex } = current.current;
      left = { search, view: latest.current, scope: captureAccountCacheScope() };
      // Back within the search gave the list a new entry, still without the number. The app adds
      // the next screen's entry after this, but Forward has already gone to another one.
      if (historyEntry().index === listIndex) numberEntry(search);
      show(null);
    };
  }, [show, shown]);

  return {
    /** What to open the search with, or null while it is closed. */
    view: shown ? view : null,
    open: useCallback(() => {
      searches += 1;
      current.current = { search: searches, index: historyEntry().index };
      numberEntry(searches);
      show(NEW_SEARCH);
    }, [show]),
    close: useCallback(() => show(null), [show]),
    /** Called as the search changes, to have it when the screen is left. */
    onChange: change,
  };
}
