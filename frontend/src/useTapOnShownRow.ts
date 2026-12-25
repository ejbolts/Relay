import { useLayoutEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

/** After this time the rows count as shown, whatever the clock of the touches says. */
const CHANGE_LASTS_MS = 2000;

/** The row a touch or click is on, by its `data-exercise-id`. */
const rowAt = (target: EventTarget) =>
  target instanceof Element
    ? target.closest<HTMLElement>('[data-exercise-id]')?.dataset.exerciseId
    : undefined;

/**
 * Ignores a tap on a list whose rows changed after the finger landed: the click would go to the row
 * now in that place, which nobody aimed for. A busy phone can hand over a touch after the change it
 * came before, so the time the finger landed is compared with the time the rows were shown.
 *
 * `order` names the rows in order. Clicks without a finger or mouse (keyboard, screen reader) pass.
 */
export function useTapOnShownRow(order: string) {
  const shownAtRef = useRef(Infinity);
  // The rows landed on and not clicked yet, and whether they were shown by then. A busy phone can
  // report the next finger before the click of the one before it.
  const landedRef = useRef(new Map<string | undefined, boolean>());

  useLayoutEffect(() => {
    shownAtRef.current = Infinity;
    // A message sent while the frame with these rows is prepared arrives right after it is drawn.
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      shownAtRef.current = performance.now();
    };
    const frame = requestAnimationFrame(() => port2.postMessage(null));
    return () => {
      cancelAnimationFrame(frame);
      port1.close();
    };
  }, [order]);

  return {
    onPointerDownCapture: (event: PointerEvent) => {
      const shownAt = shownAtRef.current;
      landedRef.current.set(
        rowAt(event.target),
        event.timeStamp >= shownAt || performance.now() - shownAt > CHANGE_LASTS_MS,
      );
    },
    // The finger scrolled the list: no click follows.
    onPointerCancelCapture: (event: PointerEvent) => {
      landedRef.current.delete(rowAt(event.target));
    },
    onClickCapture: (event: MouseEvent) => {
      const landed = landedRef.current;
      if (event.detail === 0 || landed.size === 0) return;
      const row = rowAt(event.target);
      const shown = landed.get(row);
      // Without a finger on this row, the click belongs to the one that landed first.
      landed.delete(landed.has(row) ? row : [...landed.keys()][0]);
      if (shown) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
