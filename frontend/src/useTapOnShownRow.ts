import { useLayoutEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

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
  const landedRef = useRef<{ row: string | undefined; shown: boolean } | null>(null);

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
      landedRef.current = {
        row: rowAt(event.target),
        shown: event.timeStamp >= shownAtRef.current,
      };
    },
    // The finger scrolled the list: no click follows.
    onPointerCancelCapture: () => {
      landedRef.current = null;
    },
    onClickCapture: (event: MouseEvent) => {
      const landed = landedRef.current;
      landedRef.current = null;
      if (!landed || event.detail === 0) return;
      if (landed.shown && landed.row === rowAt(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
