import { useLayoutEffect, type RefObject } from 'react';

/** The room an open menu keeps to the edge of the screen, in px. */
const EDGE = 12;

/** Moves an open menu, which starts under its button, left as far as it must to stay on the screen. */
export function useMenuOnScreen(menu: RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    const box = menu.current;
    const wrap = box?.parentElement;
    if (!open || !box || !wrap) return;
    const place = () => {
      // Measured from the button: the menu itself may still report the place it is about to leave.
      const past =
        wrap.getBoundingClientRect().left +
        box.offsetWidth -
        (document.documentElement.clientWidth - EDGE);
      box.style.left = past > 0 ? `${-past}px` : '';
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    // After a turn of the phone the row around the button, and the menu's own greatest width, can
    // take a few frames to settle, as reduced motion gives every style a very short transition.
    // Each step resizes the menu or something around it.
    const sizes = new ResizeObserver(place);
    for (let at: HTMLElement | null = box; at; at = at.parentElement) sizes.observe(at);
    return () => sizes.disconnect();
  }, [menu, open]);
}
