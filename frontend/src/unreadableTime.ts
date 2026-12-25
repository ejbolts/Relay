import { useEffect, useRef } from 'react';
import { motionReduced } from './motion';

/** Beside a time field whose text can't be read. */
export const UNREADABLE_TIME = 'Enter a time such as 7.5, 7:30 or 1:05:00.';

/**
 * Runs what may move the page, such as a message that appears, once the press under way is over.
 * Otherwise the button being pressed can move away from under the pointer, and its click is lost.
 */
export function useAfterPress(): (run: () => void) => void {
  const pressed = useRef(false);
  const waiting = useRef<(() => void) | null>(null);
  useEffect(() => {
    let timer = 0;
    const press = () => {
      pressed.current = true;
    };
    const release = () => {
      pressed.current = false;
      const run = waiting.current;
      waiting.current = null;
      // The click comes right after the release.
      if (run) timer = window.setTimeout(run);
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
    };
  }, []);
  return (run) => {
    if (pressed.current) waiting.current = run;
    else run();
  };
}

/** Whether a time field in `scope` holds text that can't be read, and so isn't in the workout. */
export function hasUnreadableTime(scope: ParentNode | null | undefined): boolean {
  return Boolean(scope?.querySelector('input[data-unreadable]'));
}

/**
 * Goes to a time in `scope` that can't be read, so it says what is wrong. Whoever is about to save
 * or tick asks first: what the field still holds is not what stands in it. False when there is none.
 */
export function showUnreadableTime(scope: ParentNode | null | undefined): boolean {
  const input = scope?.querySelector<HTMLInputElement>('input[data-unreadable]');
  if (!input) return false;
  const show = () => {
    input.focus({ preventScroll: true });
    if (input.getAttribute('aria-invalid') !== 'true') {
      // Leaving the field is what brings its message up.
      input.blur();
      input.focus({ preventScroll: true });
    }
    input.scrollIntoView?.({ block: 'center', behavior: motionReduced() ? 'auto' : 'smooth' });
  };
  const unfold = input
    .closest('.movement-card.is-collapsed')
    ?.querySelector<HTMLElement>('header [aria-expanded="false"]');
  if (unfold) {
    unfold.click();
    window.requestAnimationFrame(show);
  } else show();
  return true;
}
