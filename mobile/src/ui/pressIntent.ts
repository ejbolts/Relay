import { useEffect, useRef } from 'react';

/**
 * How long a press must be held before what it opens starts loading. A press that a scroll takes
 * over ends sooner, so dragging a list past a row reads nothing.
 */
export const INTENT_HOLD_MS = 60;

/**
 * Press handlers that run `warm` once a press has been held for `INTENT_HOLD_MS`. Call `warm`
 * from the press itself too: a quick tap lifts before the hold ends.
 */
export function usePressIntent(warm: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(warm);
  useEffect(() => {
    latest.current = warm;
  }, [warm]);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const cancel = () => {
    if (timer.current === null) return;
    clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onPressIn: () => {
      cancel();
      timer.current = setTimeout(() => {
        timer.current = null;
        latest.current();
      }, INTENT_HOLD_MS);
    },
    onPressOut: cancel,
  };
}
