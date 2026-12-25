import { QUIET_FOCUS_ATTRIBUTE } from './dialogFocus';
import './skipLink.css';

/** Leaves out hidden parts, empty slots and lines that are only there for a screen reader. */
const shown = (element: Element) => element.getBoundingClientRect().height > 1;

/** Where the screen on show starts: after its header's buttons, or at its top without any. */
function contentStart(): HTMLElement | null {
  const main = document.querySelector<HTMLElement>('main');
  // Behind the live workout the screen it was opened from still shows, but takes no focus.
  const screen = main?.querySelector(':scope > .cached-tab-panel:not([hidden], [inert])');
  const header = [
    ...(screen?.querySelectorAll('header.page-header, .live-workout-header') ?? []),
  ].find(shown);
  let next = header ? header.nextElementSibling : screen?.firstElementChild;
  while (next && !shown(next)) next = next.nextElementSibling;
  return next instanceof HTMLElement ? next : main;
}

/**
 * The signed-in app's first Tab stop, seen only while the keyboard is on it: past the buttons at
 * the top of every screen. A button that moves focus, not a link to a #hash, because the app reads
 * its screen from the hash and Back would have one more step to undo.
 */
export function SkipLink() {
  function skip() {
    const start = contentStart();
    if (!start) return;
    // Only there to take focus: neither a Tab stop nor ringed, and as it was once focus moves on.
    if (!start.hasAttribute('tabindex')) {
      start.tabIndex = -1;
      start.setAttribute(QUIET_FOCUS_ATTRIBUTE, '');
      start.addEventListener(
        'blur',
        () => {
          start.removeAttribute('tabindex');
          start.removeAttribute(QUIET_FOCUS_ATTRIBUTE);
        },
        { once: true },
      );
    }
    start.focus();
  }
  return (
    <button type="button" className="pulse-button primary skip-link" onClick={skip}>
      Skip to content
    </button>
  );
}
