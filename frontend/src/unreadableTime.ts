import { motionReduced } from './motion';

/** Beside a time field whose text can't be read. */
export const UNREADABLE_TIME = 'Enter a time such as 7.5, 7:30 or 1:05:00.';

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
