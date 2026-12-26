import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { AppNoticesState } from './appNotices';
import {
  nextLaunchPrompt,
  promptStays,
  promptWaitMs,
  type LaunchPrompt,
  type PromptMoment,
} from './launchPrompts';
import { topOverlay } from './overlayBack';
import { controlUsed, ignoreAimedTaps, screenStillMs, startVisit } from './screenUse';
import { useAppInUse } from './useAppInUse';
import { localDate } from './utils';

interface Visit {
  userId: string | null;
  day: string;
  /** The first prompt that opened by itself in this visit. */
  opened: LaunchPrompt | null;
  /** The one that is open now. */
  open: LaunchPrompt | null;
}

const newVisit = (userId: string | null): Visit => ({
  userId,
  day: localDate(),
  opened: null,
  open: null,
});

/**
 * Gives each prompt that opens by itself its turn, by the rule in launchPrompts, and returns the
 * one that may be open. It keeps its turn until it is no longer `waiting`.
 */
export function useLaunchPrompt({
  userId,
  waiting,
  place,
  covered,
  workoutRunning,
  workoutStartedAt,
  notices,
}: {
  userId: string | null;
  /** What wants to open by itself, including the one that is open until it is closed. */
  waiting: Partial<Record<LaunchPrompt, boolean>>;
  /** When the workout was started that `rest-alerts` belongs to. */
  workoutStartedAt: number | null;
  notices: Pick<AppNoticesState, 'ready' | 'answered' | 'askAgain'>;
} & Pick<PromptMoment, 'place' | 'covered' | 'workoutRunning'>): LaunchPrompt | null {
  const [visit, setVisit] = useState(() => newVisit(userId));
  const [looks, lookAgain] = useReducer((count: number) => count + 1, 0);
  const inUse = useAppInUse(lookAgain);
  const current = visit.userId === userId ? visit : null;

  // An answer still missing once Home is ready stays late for this visit, even if it then comes.
  const accountLate = useRef(false);
  useEffect(() => {
    if (place === 'home' && notices.ready && !notices.answered) accountLate.current = true;
  }, [place, notices.ready, notices.answered]);

  const next = (used: boolean) =>
    !current || current.open
      ? null
      : nextLaunchPrompt(waiting, {
          place,
          covered,
          workoutRunning,
          account: !notices.ready
            ? 'asking'
            : notices.answered && !accountLate.current
              ? 'answered'
              : 'late',
          opened: current.opened,
          used,
        });
  const latest = useRef({ next, visit, workoutStartedAt, notices });
  latest.current = { next, visit, workoutStartedAt, notices };

  const begin = useCallback((user: string | null) => {
    startVisit();
    accountLate.current = false;
    setVisit((now) => (now.userId === user && now.day === localDate() ? now : newVisit(user)));
  }, []);
  useEffect(() => begin(userId), [begin, userId]);
  useEffect(() => {
    // An app left open is a new visit when it is come back to on another day.
    const returned = () => {
      const { visit: now, notices: account } = latest.current;
      if (document.visibilityState === 'hidden' || now.day === localDate()) return;
      if (now.open || topOverlay()) return;
      begin(now.userId);
      account.askAgain();
    };
    document.addEventListener('visibilitychange', returned);
    window.addEventListener('focus', returned);
    return () => {
      document.removeEventListener('visibilitychange', returned);
      window.removeEventListener('focus', returned);
    };
  }, [begin]);

  // Since when the screen underneath can be seen, so nothing opens the instant it appears.
  const freeSince = useRef(0);
  useEffect(() => {
    freeSince.current = Date.now();
  }, [place, covered]);

  // Whether a control was used is only known outside React, so it is asked for again below.
  const candidate = next(false);
  useEffect(() => {
    if (!candidate) return;
    let timer = 0;
    const look = () => {
      const started = candidate === 'rest-alerts' ? latest.current.workoutStartedAt : null;
      const prompt = latest.current.next(controlUsed(started ?? undefined));
      // Nobody in front of the app: it goes on when someone is.
      if (!prompt || !inUse()) return;
      if (topOverlay()) freeSince.current = Date.now();
      const alone = Math.min(screenStillMs(), Date.now() - freeSince.current);
      const wait = promptWaitMs(prompt, alone);
      if (wait > 0) {
        timer = window.setTimeout(look, wait);
        return;
      }
      ignoreAimedTaps();
      setVisit((now) => ({ ...now, opened: now.opened ?? prompt, open: prompt }));
    };
    look();
    return () => window.clearTimeout(timer);
  }, [candidate, looks, inUse]);

  const open = current?.open ?? null;
  const closed = open !== null && !waiting[open];
  useEffect(() => {
    if (closed) setVisit((now) => ({ ...now, open: null }));
  }, [closed]);
  return open && !closed && promptStays(open, place) ? open : null;
}
