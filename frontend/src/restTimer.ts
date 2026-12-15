import { useEffect, useReducer, useRef, useState } from 'react';

export async function cancelRestTimerPushSchedule(
  cancel: () => Promise<void>,
  pendingSchedules: Iterable<Promise<void>>,
): Promise<void> {
  const firstCancellation = cancel().catch(() => undefined);
  await Promise.allSettled([firstCancellation, ...pendingSchedules]);
  await cancel().catch(() => undefined);
}

/** Whole seconds until `endsAt`, never below zero. */
export function restSecondsLeft(endsAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** The rest left before `endsAt`, ticking down to zero; zero without a timer. */
export function useRestCountdown(endsAt: number | null): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= endsAt) window.clearInterval(timer);
    };
    const timer = window.setInterval(tick, 500);
    tick();
    return () => window.clearInterval(timer);
  }, [endsAt]);
  return endsAt === null ? 0 : restSecondsLeft(endsAt, now);
}

/**
 * Whole seconds left of a running rest, for the countdown on screen; null without one. Only the
 * component that shows it re-renders, once a second, and the value is worked out as it renders,
 * so it never shows a second that has already passed.
 */
export function useRestSecondsShown(endsAt: number | null): number | null {
  const [, showNextSecond] = useReducer((count: number) => count + 1, 0);
  const shown = endsAt === null ? null : restSecondsLeft(endsAt);
  const shownRef = useRef(shown);
  useEffect(() => {
    shownRef.current = shown;
  });
  useEffect(() => {
    if (endsAt === null) return;
    const timer = window.setInterval(() => {
      const left = restSecondsLeft(endsAt);
      if (left !== shownRef.current) showNextSecond();
      if (left <= 0) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [endsAt]);
  return shown;
}
