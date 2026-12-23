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
/** The layer that was open when such a touch began, until it proves to be a tap or a scroll. */
let layerAtSwipe: BackLayer | null = null;
let watchingPresses = false;

/** The newest open sheet or dialog. The live workout has its own minimise gesture, so not that. */
export function topOverlay(): HTMLElement | null {
  const open = [
    ...document.querySelectorAll<HTMLElement>('dialog[open], [aria-modal="true"]'),
  ].filter((element) => !element.closest('[hidden], .live-workout-sheet'));
  // Sheets and dialogs are portalled to the end of the page as they open, so the last is on top.
  return open.at(-1) ?? null;
}

function onScreen(place: Element): boolean {
  const boxes = [place, ...place.querySelectorAll('*')]
    .map((part) => part.getBoundingClientRect())
    .filter((box) => box.height > 0);
  return !boxes.length || boxes.some((box) => box.bottom > 0 && box.top < window.innerHeight);
}

/**
 * The newest layer in front of the user: not on a hidden screen or under a dialog, nor scrolled out
 * of sight, where closing it would look as if Back did nothing.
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
  window.addEventListener(
    'pointerdown',
    ({ clientX }) => {
      const atSide = Math.min(clientX, window.innerWidth - clientX) <= BACK_SWIPE_EDGE_PX;
      layerAtSwipe = atSide ? topLayer() : null;
    },
    true,
  );
  const notASwipe = () => (layerAtSwipe = null);
  window.addEventListener('click', notASwipe, true);
  window.addEventListener('scroll', notASwipe, { capture: true, passive: true });
}

function closedByBackSwipe(): boolean {
  const layer = layerAtSwipe;
  layerAtSwipe = null;
  return layer !== null && !layers.includes(layer);
}

/** Adds an open layer; call the result once it has closed. `useBackLayer` does both. */
export function addBackLayer(layer: BackLayer): () => void {
  watchPresses();
  layers.push(layer);
  return () => {
    const index = layers.indexOf(layer);
    if (index >= 0) layers.splice(index, 1);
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
 * menu, as Escape would, before it changes screen. Returns false when none is open.
 */
export function closeTopOverlay(): boolean {
  if (closedByBackSwipe()) return true;
  const layer = topLayer();
  if (layer) {
    closeLayer(layer);
    return true;
  }
  const overlay = topOverlay();
  if (!overlay) return false;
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
