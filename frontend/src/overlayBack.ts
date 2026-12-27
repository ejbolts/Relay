import { useEffect, useRef, type RefObject } from 'react';
import { returnFocus } from './dialogFocus';

/** An open menu, popover or fold that is not a dialog. */
interface BackLayer {
  close: () => void;
  /** The button that opened it, or an element around that button. */
  place: RefObject<Element | null>;
}

/** Open layers, newest last. */
const layers: BackLayer[] = [];

/** A touch this close to a side can be the start of a Back swipe. */
const BACK_SWIPE_EDGE_PX = 40;
/** The phone takes such a touch over from the page; its Back comes once the finger lifts. */
const BACK_SWIPE_MS = 2000;
/** Or the browser swipes back itself, up to a second after a busy page saw the finger lift. */
const BROWSER_SWIPE_MS = 1000;
/** The layer that was open when such a touch began, until the touch ends as something else. */
let layerAtSwipe: BackLayer | null = null;
let forgetTimer = 0;
let watchingPresses = false;

/** The newest open sheet or dialog. The live workout has its own minimise gesture, so not that. */
export function topOverlay(): HTMLElement | null {
  const open = [
    ...document.querySelectorAll<HTMLElement>('dialog[open], [aria-modal="true"]'),
  ].filter((element) => !element.closest('[hidden], .live-workout-sheet'));
  // Sheets and dialogs are portalled to the end of the page as they open, so the last is on top.
  return open.at(-1) ?? null;
}

/** Less than this of a card showing is only its padding. */
const SEEN_PX = 16;

function onScreen(place: Element): boolean {
  const boxes = [place, ...place.querySelectorAll('*')]
    .map((part) => part.getBoundingClientRect())
    .filter((box) => box.height > 0);
  // The workout scrolls under its own header, but a dialog in it is in front of that header.
  const header = place
    .closest('dialog, .live-workout-sheet')
    ?.querySelector('.live-workout-header');
  const top = header && !header.contains(place) ? header.getBoundingClientRect().bottom : 0;
  return (
    !boxes.length ||
    boxes.some((box) => box.bottom > top + SEEN_PX && box.top < window.innerHeight - SEEN_PX)
  );
}

/**
 * The newest layer in front of the user: not on a hidden screen or under a dialog, nor scrolled out
 * of sight or under the workout's header, where closing it would look as if Back did nothing.
 */
function topLayer(): BackLayer | null {
  if (!layers.length) return null;
  const overlay = topOverlay();
  const shown = layers.filter(({ place }) => {
    const element = place.current;
    return (
      element &&
      !element.closest('[hidden]') &&
      (!overlay || overlay.contains(element)) &&
      onScreen(element)
    );
  });
  return shown.at(-1) ?? null;
}

/** Whether Back would close something rather than change screen. */
export function overlayOpen(): boolean {
  return topOverlay() !== null || topLayer() !== null;
}

/**
 * A Back swipe starts with a touch at the side of the screen, which has already closed a menu that
 * closes on a tap beside it. The Back that follows must not also leave the screen.
 */
function watchPresses() {
  if (watchingPresses) return;
  watchingPresses = true;
  const forget = () => {
    window.clearTimeout(forgetTimer);
    layerAtSwipe = null;
  };
  window.addEventListener(
    'pointerdown',
    ({ clientX }) => {
      forget();
      const atSide = Math.min(clientX, window.innerWidth - clientX) <= BACK_SWIPE_EDGE_PX;
      if (atSide) layerAtSwipe = topLayer();
    },
    true,
  );
  const forgetAfter = (ms: number) => () => {
    window.clearTimeout(forgetTimer);
    forgetTimer = window.setTimeout(forget, ms);
  };
  for (const end of ['pointerup', 'pointercancel', 'touchcancel'])
    window.addEventListener(end, forgetAfter(BACK_SWIPE_MS), true);
  // A scroll or drag that ended on the page: a Back after this moment is a new one. A tap needs none.
  window.addEventListener('touchend', forgetAfter(BROWSER_SWIPE_MS), true);
  window.addEventListener('click', forget, true);
}

function closedByBackSwipe(): boolean {
  const layer = layerAtSwipe;
  layerAtSwipe = null;
  return layer !== null && !layers.includes(layer);
}

let watcher: (() => void) | null = null;

/** Calls `check` whenever a dialog or layer has opened or closed. */
export function watchOverlays(check: () => void): () => void {
  watcher = check;
  return () => {
    if (watcher === check) watcher = null;
  };
}

/** Once all that opens and closes together has done so. */
export function overlaysChanged() {
  queueMicrotask(() => watcher?.());
}

/** Adds an open layer; call the result once it has closed. `useBackLayer` does both. */
export function addBackLayer(layer: BackLayer): () => void {
  watchPresses();
  layers.push(layer);
  overlaysChanged();
  return () => {
    const index = layers.indexOf(layer);
    if (index >= 0) layers.splice(index, 1);
    overlaysChanged();
  };
}

/**
 * Lets Back close an open menu, popover or fold. Focus then returns to the button that opened it,
 * which is `place` or inside it.
 */
export function useBackLayer(open: boolean, close: () => void, place: RefObject<Element | null>) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (open) return addBackLayer({ close: () => latest.current(), place });
  }, [open, place]);
}

function closeLayer(layer: BackLayer) {
  // Removed at once, so a quick second Back moves on to what is behind it.
  layers.splice(layers.indexOf(layer), 1);
  const place = layer.place.current;
  const opener = place?.matches('button')
    ? place
    : place?.querySelector('summary, button[aria-expanded="true"]');
  const focused = document.activeElement;
  layer.close();
  // Someone typing somewhere else stays in their field.
  const typing = focused?.matches('input, select, textarea') && !place?.contains(focused);
  if (opener instanceof HTMLElement && !typing) returnFocus(opener);
}

/**
 * Back (the header, the edge swipe or the browser's Back) closes the newest open sheet, dialog or
 * menu, as Escape would, before it changes screen. Returns false when none is open. `first` runs
 * before anything closes, as closing a full-screen editor changes screen itself.
 */
export function closeTopOverlay(first?: () => void): boolean {
  if (closedByBackSwipe()) {
    first?.();
    return true;
  }
  const layer = topLayer();
  if (layer) {
    first?.();
    closeLayer(layer);
    return true;
  }
  const overlay = topOverlay();
  if (!overlay) return false;
  first?.();
  if (overlay instanceof HTMLDialogElement) {
    // A dialog's own cancel handler closes it the way it chooses; otherwise the browser's way.
    if (overlay.dispatchEvent(new Event('cancel', { cancelable: true }))) overlay.close();
  } else {
    overlay.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
  }
  return true;
}
