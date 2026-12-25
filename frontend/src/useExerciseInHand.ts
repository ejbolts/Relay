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
 * Runs `refill` when a newer history arrives, with the keys of the exercises to leave alone, and
 * again when one of those is let go. The answer tells it which exercises are in hand: there can be
 * two, when a press starts on one while a field of another has the focus.
 */
export function useStartRefill(
  workouts: unknown,
  baselines: unknown,
  refill: (inHand: ReadonlySet<string>) => void,
): (key: string, held: boolean) => void {
  const inHand = useRef<ReadonlySet<string>>(new Set());
  const waiting = useRef(new Set<string>());
  // Before the screen is painted, so the rows never lag behind the line above them.
  useLayoutEffect(() => {
    waiting.current = new Set(inHand.current);
    refill(inHand.current);
    // Only the history: a change of units or rest time leaves the rows of a started workout alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workouts, baselines]);

  return (key, held) => {
    // A new set each time: `refill` may still read the earlier one, when React runs its update.
    const keys = new Set(inHand.current);
    if (held) keys.add(key);
    else keys.delete(key);
    inHand.current = keys;
    if (!held && waiting.current.delete(key)) refill(keys);
  };
}

/** How long a press that was lifted waits for its click. */
const CLICK_WAIT_MS = 500;

/**
 * The value an exercise's card shows, and the handlers for the card that hold it: `latest`, except
 * while a field in it is in use or a button in it is pressed. A press that opens a question lasts
 * until that is answered (`asking`). The handlers catch every press on the way down, also one on an
 * icon or on a button that stops the event.
 */
export function useHeldWhileTyping<T>(latest: T, onHold: (held: boolean) => void, asking = false) {
  const [held, setHeld] = useState<{ value: T; card: HTMLElement } | null>(null);
  const pressed = useRef(false);
  const click = useRef<number | undefined>(undefined);
  const release = useRef<number | undefined>(undefined);
  const latestOnHold = useRef(onHold);
  const latestAsking = useRef(asking);
  useEffect(() => {
    latestOnHold.current = onHold;
    latestAsking.current = asking;
  }, [onHold, asking]);

  function hold(card: HTMLElement) {
    if (held) return;
    setHeld({ value: latest, card });
    onHold(true);
  }

  function fieldInUse() {
    const active = document.activeElement;
    return held?.card.contains(active) && active?.matches('input, select, textarea');
  }

  // Lets go once the events of this moment are over: a field loses the focus before the next one
  // or the button that was tapped has it, and a click still has to read the numbers on the screen.
  function letGo() {
    window.clearTimeout(release.current);
    release.current = window.setTimeout(() => {
      if (pressed.current || latestAsking.current || fieldInUse()) return;
      setHeld(null);
      latestOnHold.current(false);
    });
  }

  function press() {
    window.clearTimeout(click.current);
    pressed.current = true;
  }

  function endPress() {
    window.clearTimeout(click.current);
    pressed.current = false;
    letGo();
  }

  // A press ends with its click. On a touch screen that is an event of its own, which comes some
  // time after the finger is lifted. After sliding off the button there is none.
  function lift() {
    if (!pressed.current) return;
    window.clearTimeout(click.current);
    click.current = window.setTimeout(endPress, CLICK_WAIT_MS);
  }

  function pressButton(event: PointerEvent<HTMLElement> | KeyboardEvent<HTMLElement>) {
    // Dialogs of the exercise pass their events on too, though they are not in its card.
    const button = (event.target as Element).closest('button');
    if (!button || !event.currentTarget.contains(button)) return;
    press();
    hold(event.currentTarget);
  }

  const holding = held !== null;
  useEffect(() => {
    if (!holding) return;
    // A second finger neither starts nor ends a press.
    const first = (then: () => void) => (event: Event) => {
      if ((event as globalThis.PointerEvent).isPrimary !== false) then();
    };
    const ends = {
      pointerdown: first(press),
      pointerup: first(lift),
      // The finger scrolls, or the browser opens its menu.
      pointercancel: first(endPress),
      keyup: lift,
      click: endPress,
    };
    for (const [type, end] of Object.entries(ends)) window.addEventListener(type, end, true);
    return () => {
      window.clearTimeout(click.current);
      pressed.current = false;
      for (const [type, end] of Object.entries(ends)) window.removeEventListener(type, end, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding]);
  useEffect(() => {
    // A field that is taken off the page, such as in a row that folds, does not say it lost focus.
    if (held && !pressed.current && !asking && !fieldInUse()) letGo();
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
      onFocus: (event: FocusEvent<HTMLElement>) => {
        const field = event.target.matches('input, select, textarea');
        if (field && event.currentTarget.contains(event.target)) hold(event.currentTarget);
      },
      onBlur: () => {
        if (held) letGo();
      },
    },
  };
}
