import { useEffect, type RefObject } from 'react';
import { showWholeMenu } from './menuInView';
import { addBackLayer } from './overlayBack';

/**
 * Whether a document pointerdown/focusin should close a popup menu rendered inside `root`.
 * Safari does not focus a tapped button; it moves focus to the nearest focusable ancestor,
 * such as a sheet with tabIndex=-1. That focus change is not leaving the menu, and closing
 * there would unmount the item before its click arrives.
 */
export function leavesMenu(root: Node | null, event: Event) {
  const target = event.target;
  if (!root || !(target instanceof Node) || root.contains(target)) return false;
  return event.type !== 'focusin' || !target.contains(root);
}

/**
 * Closes a menu that is an uncontrolled `<details>` on Back, Escape, a tap outside or focus moving
 * away, without a render of the card around it.
 */
export function useDetailsMenu(root: RefObject<HTMLDetailsElement | null>) {
  useEffect(() => {
    const details = root.current;
    if (!details) return;
    let ignore: (() => void) | null = null;
    const close = () => {
      details.open = false;
      ignore?.();
      ignore = null;
    };
    const outside = (event: Event) => {
      if (leavesMenu(details, event)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      close();
      details.querySelector('summary')?.focus();
    };
    const toggled = () => {
      if (!details.open) return close();
      if (ignore) return;
      showWholeMenu(details.querySelector('.app-menu'));
      const removeLayer = addBackLayer({ close, place: root });
      document.addEventListener('pointerdown', outside);
      document.addEventListener('focusin', outside);
      document.addEventListener('keydown', escape);
      ignore = () => {
        removeLayer();
        document.removeEventListener('pointerdown', outside);
        document.removeEventListener('focusin', outside);
        document.removeEventListener('keydown', escape);
      };
    };
    details.addEventListener('toggle', toggled);
    return () => {
      details.removeEventListener('toggle', toggled);
      ignore?.();
    };
  }, [root]);
}
