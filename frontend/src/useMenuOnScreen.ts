import { useLayoutEffect, type RefObject } from 'react';

/** The room an open menu keeps to the edge of the screen, in px. */
const EDGE = 12;

/** Moves an open menu, which starts under its button, left as far as it must to stay on the screen. */
export function useMenuOnScreen(menu: RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const box = menu.current;
      if (!box) return;
      // Measured from the button: the menu itself may still report the place it is about to leave.
      const start = box.parentElement!.getBoundingClientRect().left;
      const past = start + box.offsetWidth - (document.documentElement.clientWidth - EDGE);
      box.style.left = past > 0 ? `${-past}px` : '';
    };
    // With reduced motion every style has a very short transition, so after a turn of the phone
    // the button reaches its own place two frames later.
    let frame = 0;
    const turned = () => {
      place();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(place);
      });
    };
    place();
    window.addEventListener('resize', turned);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', turned);
    };
  }, [menu, open]);
}
