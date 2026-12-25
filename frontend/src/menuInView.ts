import { motionReduced } from './motion';
import { isSecondHalf, SECOND_TAP_MS, type Tap } from './setTickGuard';

/** How long a second tap where a menu's button was is still meant for the button. */
export const BUTTON_TAP_MS = 1000;

let lastTap: Tap | null = null;
/** The menu that opened last, the tap that opened it, and how long a second tap can follow. */
let opened: { menu: Element; tap: Tap | null; within: number } | null = null;

/**
 * A menu that opened low slides up under the finger, so the second half of a double tap on its
 * button would press an item, often the last one: Remove. Keys and screen readers send a click
 * without a tap count, and are never held back.
 */
function holdSecondTap(event: MouseEvent) {
  if (event.detail === 0) return;
  const tap = { at: event.timeStamp, x: event.clientX, y: event.clientY };
  if (
    opened &&
    event.target instanceof Node &&
    opened.menu.contains(event.target) &&
    isSecondHalf(opened.tap, tap, opened.within)
  ) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  lastTap = tap;
}
if (typeof document !== 'undefined') document.addEventListener('click', holdSecondTap, true);

/**
 * Scrolls just as far as it takes to show all of a menu that opened near the foot of the screen,
 * where the tab bar or the rest timer would cover its last items.
 */
export function showWholeMenu(menu: Element | null | undefined) {
  if (!menu) return;
  // On a busy phone the menu can come late, and the second tap after it.
  const late = lastTap ? performance.now() - lastTap.at + SECOND_TAP_MS : 0;
  opened = { menu, tap: lastTap, within: Math.max(BUTTON_TAP_MS, late) };
  menu.scrollIntoView?.({ block: 'nearest', behavior: motionReduced() ? 'auto' : 'smooth' });
}
