import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

// Nothing changes under somebody's finger. While a field has focus or a button is pressed, a newer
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
 * Freeze the line and rows together while editing a field or activating a button.
 * Capture on the card so that icons and buttons that stop propagation work too.
 */
export function useHeldWhileTyping<T>(latest: T, onHold: (held: boolean) => void) {
  const [held, setHeld] = useState<{ value: T; card: HTMLElement } | null>(null);
  const pressed = useRef<boolean | HTMLButtonElement>(false);
  const release = useRef<number | undefined>(undefined);
  const latestOnHold = useRef(onHold);
  useEffect(() => {
    latestOnHold.current = onHold;
  }, [onHold]);

  function hold(card: HTMLElement) {
    if (held) return;
    setHeld({ value: latest, card });
    onHold(true);
  }

  function fieldInUse() {
    const active = document.activeElement;
    return held?.card.contains(active) && active?.matches('input, select, textarea');
  }

  function pressButton(event: PointerEvent<HTMLElement> | KeyboardEvent<HTMLElement>) {
    const button = (event.target as Element).closest('button');
    if (!button || !event.currentTarget.contains(button)) return;
    pressed.current = button;
    hold(event.currentTarget);
  }

  // A tap takes the focus from the field before it clicks. Letting go waits until the tap is over,
  // or it would land on numbers that changed under it.
  function letGoAfterTap() {
    window.clearTimeout(release.current);
    release.current = window.setTimeout(() => {
      if (pressed.current || fieldInUse()) return;
      setHeld(null);
      latestOnHold.current(false);
    });
  }

  function lift() {
    pressed.current = false;
    letGoAfterTap();
  }

  const holding = held !== null;
  useEffect(() => {
    if (!holding) return;
    const press = () => {
      pressed.current = true;
    };
    const leave = (event: Event) => {
      if (pressed.current === event.target) lift();
    };
    const scroll = () => {
      if (pressed.current instanceof HTMLButtonElement) lift();
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', lift, true);
    window.addEventListener('pointercancel', lift, true);
    window.addEventListener('pointerleave', leave, true);
    window.addEventListener('scroll', scroll, true);
    return () => {
      pressed.current = false;
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', lift, true);
      window.removeEventListener('pointercancel', lift, true);
      window.removeEventListener('pointerleave', leave, true);
      window.removeEventListener('scroll', scroll, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding]);
  useEffect(() => {
    // A field that is taken off the page, such as in a row that folds, does not say it lost focus.
    if (pressed.current instanceof HTMLButtonElement && !pressed.current.isConnected) lift();
    if (held && !pressed.current && !fieldInUse()) letGoAfterTap();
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
      onPointerDownCapture: (event: PointerEvent<HTMLElement>) => {
        if (event.isPrimary !== false) pressButton(event);
      },
      onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === ' ' || event.key === 'Enter') pressButton(event);
      },
      onKeyUpCapture: (event: KeyboardEvent<HTMLElement>) => {
        if (pressed.current && (event.key === ' ' || event.key === 'Enter')) lift();
      },
      onClickCapture: () => {
        if (pressed.current) lift();
      },
      onFocus: (event: FocusEvent<HTMLElement>) => {
        // Dialogs of the exercise pass their events on too, though they are not in its card.
        const field = event.target.matches('input, select, textarea');
        if (field && event.currentTarget.contains(event.target)) hold(event.currentTarget);
      },
      onBlur: (event: FocusEvent<HTMLElement>) => {
        if (event.target === pressed.current) lift();
        else if (held) letGoAfterTap();
      },
    },
  };
}
