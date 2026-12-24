import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent } from 'react';

// Nothing changes under somebody's finger. While a field of an exercise has the focus, a newer
// history waits for that exercise: for its rows (`useStartRefill`, in the workout) and for the
// line above them (`useHeldWhileTyping`, in its card). Both follow together once it is let go.

/**
 * Runs `refill` when a newer history arrives, with the key of the exercise to leave alone, and
 * again when that exercise is let go. The answer tells it which exercise is in hand.
 */
export function useStartRefill(
  workouts: unknown,
  baselines: unknown,
  refill: (inHand: string | null) => void,
): (key: string, held: boolean) => void {
  const inHand = useRef<string | null>(null);
  const waiting = useRef<string | null>(null);
  // Before the screen is painted, so the rows never lag behind the line above them.
  useLayoutEffect(() => {
    waiting.current = inHand.current;
    refill(inHand.current);
    // Only the history: a change of units or rest time leaves the rows of a started workout alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workouts, baselines]);

  return (key, held) => {
    if (held) {
      inHand.current = key;
      return;
    }
    if (inHand.current === key) inHand.current = null;
    if (waiting.current !== key) return;
    waiting.current = null;
    refill(inHand.current);
  };
}

/**
 * `latest`, or what it was when a field in the card took the focus, until the focus leaves the
 * card. `onHold` hears of both. The card's element gets the `focus` handlers.
 */
export function useHeldWhileTyping<T>(latest: T, onHold: (held: boolean) => void) {
  const [held, setHeld] = useState<{ value: T; card: HTMLElement } | null>(null);
  const pressed = useRef(false);
  const release = useRef<number | undefined>(undefined);
  const latestOnHold = useRef(onHold);
  useEffect(() => {
    latestOnHold.current = onHold;
  }, [onHold]);

  // A tap takes the focus from the field before it clicks. Letting go waits until the tap is over,
  // or it would land on numbers that changed under it.
  function letGoAfterTap() {
    window.clearTimeout(release.current);
    release.current = window.setTimeout(() => {
      if (pressed.current || held?.card.contains(document.activeElement)) return;
      setHeld(null);
      latestOnHold.current(false);
    });
  }

  const holding = held !== null;
  useEffect(() => {
    if (!holding) return;
    const press = () => {
      pressed.current = true;
    };
    const lift = () => {
      pressed.current = false;
      letGoAfterTap();
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', lift, true);
    window.addEventListener('pointercancel', lift, true);
    return () => {
      pressed.current = false;
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', lift, true);
      window.removeEventListener('pointercancel', lift, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding]);
  useEffect(() => {
    // A field that is taken off the page, such as in a row that folds, does not say it lost focus.
    if (held && !held.card.contains(document.activeElement)) letGoAfterTap();
  });
  useEffect(
    () => () => {
      window.clearTimeout(release.current);
      latestOnHold.current(false);
    },
    [],
  );

  return {
    value: held ? held.value : latest,
    focus: {
      onFocus: (event: FocusEvent<HTMLElement>) => {
        // Dialogs of the exercise pass their events on too, though they are not in its card.
        const field = event.target.matches('input, select, textarea');
        if (held || !field || !event.currentTarget.contains(event.target)) return;
        setHeld({ value: latest, card: event.currentTarget });
        onHold(true);
      },
      onBlur: (event: FocusEvent<HTMLElement>) => {
        if (held && !held.card.contains(event.relatedTarget)) letGoAfterTap();
      },
    },
  };
}
