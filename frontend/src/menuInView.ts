import { motionReduced } from './motion';

/**
 * Scrolls just as far as it takes to show all of a menu that opened near the foot of the screen,
 * where the tab bar or the rest timer would cover its last items.
 */
export function showWholeMenu(menu: Element | null | undefined) {
  menu?.scrollIntoView?.({ block: 'nearest', behavior: motionReduced() ? 'auto' : 'smooth' });
}
