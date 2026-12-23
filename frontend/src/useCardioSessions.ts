import { useEffect, useState } from 'react';
import { api } from './api';
import { peekRevisionCached, readRevisionCached } from './revisionReadCache';
import type { CardioOverview, CardioSession } from './types';
import { localDate } from './utils';

/**
 * The account's cardio sessions, for cardio rows in the exercise library. They are read through
 * the cache the cardio views use, so the library, Sessions' week strip and a machine's page share
 * one request per training revision. Null until loaded; a failed read keeps the last sessions.
 */
export function useCardioSessions(dataRevision: string | null): CardioSession[] | null {
  const key = `cardio-overview:${localDate()}`;
  const [overview, setOverview] = useState<CardioOverview | null>(
    () => peekRevisionCached<CardioOverview>(key, dataRevision) ?? null,
  );
  useEffect(() => {
    let cancelled = false;
    let answered = false;
    if (peekRevisionCached<CardioOverview>(key, dataRevision) === undefined) {
      void api.saved
        ?.cardioOverview?.()
        .then((saved) => {
          if (!cancelled && !answered && saved) setOverview((current) => current ?? saved);
        })
        .catch(() => undefined);
    }
    readRevisionCached(key, dataRevision, () => api.cardioOverview())
      .then((next) => {
        answered = true;
        if (!cancelled) setOverview(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [key, dataRevision]);
  return overview?.sessions ?? null;
}
