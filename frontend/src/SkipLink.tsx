import { QUIET_FOCUS_ATTRIBUTE } from './dialogFocus';
import './skipLink.css';

/** Leaves out hidden parts, empty slots and lines that are only there for a screen reader. */
const shown = (element: Element) => element.getBoundingClientRect().height > 1;

/** The first of these that shows. Some wrappers have no box of their own, only what is in them. */
function firstShown(elements: Iterable<Element>): Element | undefined {
  for (const element of elements) {
    if (shown(element)) return element;
    if (getComputedStyle(element).display === 'contents') {
      const inside = firstShown(element.children);
      if (inside) return inside;
    }
  }
}

/** Where the screen on show starts: after its header's buttons, or at its top without any. */
function contentStart(): HTMLElement | null {
  const main = document.querySelector<HTMLElement>('main');
  // Behind the live workout the screen it was opened from still shows, but takes no focus.
  const screen = main?.querySelector(':scope > .cached-tab-panel:not([hidden], [inert])');
  // The live workout's header is an overlay-screen-header too.
  const headers = screen?.querySelectorAll('.page-header, .overlay-screen-header') ?? [];
  const header = firstShown(headers);
  const parts = [...((header?.parentElement ?? screen)?.children ?? [])];
  const start = firstShown(header ? parts.slice(parts.indexOf(header) + 1) : parts);
  return start instanceof HTMLElement ? start : main;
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
