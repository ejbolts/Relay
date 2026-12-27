import { useLayoutEffect } from 'react';

let open = 0;

/**
 * Marks the page while the tour or the step after it is on screen, for `appGuide.css`. A class
 * instead of `body:has(.app-guide[open])`, which made the browser look at the whole page again
 * whenever anything on it changed.
 */
export function useAppGuideOpen() {
  useLayoutEffect(() => {
    open += 1;
    document.documentElement.classList.add('app-guide-open');
    return () => {
      open -= 1;
      if (!open) document.documentElement.classList.remove('app-guide-open');
    };
  }, []);
}
