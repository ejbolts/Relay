import { useSyncExternalStore } from 'react';

// Opening the app: Home's own reads go first, and the reads for things not on screen yet (the
// other tabs, tips, notices, admin counts, train together, the collection, award checks) wait
// until Home has drawn with its data, so on a slow connection they never queue ahead of it.
//
// Only an app launch has an opening (`beginOpening`, from the root layout). Screens rendered on
// their own, as in tests, are always past it.

/** How long after Home has drawn (and the JS thread is next idle) the waiting reads start. */
const SETTLE_AFTER_DRAWN_MS = 300;
/** The longest the waiting reads wait for an idle moment after Home has drawn. */
const IDLE_TIMEOUT_MS = 1000;
/** The waiting reads start by then anyway, as when the app opens on another screen. */
const OPENING_FALLBACK_MS = 8000;

type Phase = 'opening' | 'drawn' | 'settled';

let phase: Phase = 'settled';
let fallback: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function settle() {
  if (phase === 'settled') return;
  phase = 'settled';
  clearTimeout(fallback);
  fallback = undefined;
  listeners.forEach((listener) => listener());
}

/** The app is opening: reads that wait for Home hold back until it has drawn. */
export function beginOpening() {
  phase = 'opening';
  clearTimeout(fallback);
  fallback = setTimeout(settle, OPENING_FALLBACK_MS);
  listeners.forEach((listener) => listener());
}

/** Home has drawn its cards with data (or found none): the waiting reads follow shortly. */
export function markHomeDrawn() {
  if (phase !== 'opening') return;
  phase = 'drawn';
  listeners.forEach((listener) => listener());
  const later = () => setTimeout(settle, SETTLE_AFTER_DRAWN_MS);
  if (typeof requestIdleCallback === 'function')
    requestIdleCallback(later, { timeout: IDLE_TIMEOUT_MS });
  else later();
}

/** True once opening has settled (and for screens outside an app launch). */
export function openingSettled() {
  return phase === 'settled';
}

/** True once Home has drawn (or opening has settled). */
export function homeDrawn() {
  return phase !== 'opening';
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Re-renders when opening settles. */
export function useOpeningSettled(): boolean {
  return useSyncExternalStore(subscribe, openingSettled, openingSettled);
}

/** Re-renders when Home has drawn. */
export function useHomeDrawn(): boolean {
  return useSyncExternalStore(subscribe, homeDrawn, homeDrawn);
}

/** Runs `run` once opening has settled (at once if it has). Returns a cancel function. */
export function whenOpeningSettled(run: () => void): () => void {
  if (phase === 'settled') {
    run();
    return () => {};
  }
  let cancelled = false;
  const unsubscribe = subscribe(() => {
    if (phase !== 'settled' || cancelled) return;
    unsubscribe();
    run();
  });
  return () => {
    cancelled = true;
    unsubscribe();
  };
}
