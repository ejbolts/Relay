import { useSyncExternalStore } from 'react';

// Opening the app: Home's own reads go first, and the reads for things not on screen yet (the
// other tabs, tips, notices, admin counts, train together, the collection, award checks) wait
// until Home has drawn with its data and its other reads have finished, so on a slow connection
// they never share the line with it.
//
// An app launch (`beginOpening`, from the root layout) and a sign-in each start an opening.
// Screens rendered on their own, as in tests, are always past it.

/** How long after Home has drawn (and the JS thread is next idle) the waiting reads start. */
const SETTLE_AFTER_DRAWN_MS = 300;
/** The longest the waiting reads wait for an idle moment after Home has drawn. */
const IDLE_TIMEOUT_MS = 1000;
/** The waiting reads start by then anyway, as when the app opens on another screen. */
const OPENING_FALLBACK_MS = 8000;
/**
 * After Home has drawn, the longest the waiting reads wait for Home's other reads (the rest of
 * its history, its records) to finish. On a first open over a poor signal, the other tabs' photos
 * would otherwise download alongside them.
 */
const HOME_READS_WAIT_MS = 8000;

/** What Home's reads are doing: the app's query client. */
export type HomeReads = {
  isFetching: () => number;
  getQueryCache: () => { subscribe: (listener: () => void) => () => void };
};

type Phase = 'opening' | 'drawn' | 'settled';

let phase: Phase = 'settled';
/** Whether the opening under way began with a sign-in, when the phone has none of its photos. */
let afterSignIn = false;
let fallback: ReturnType<typeof setTimeout> | undefined;
let stopWaiting: (() => void) | undefined;
const listeners = new Set<() => void>();

function settle() {
  if (phase === 'settled') return;
  phase = 'settled';
  clearTimeout(fallback);
  fallback = undefined;
  stopWaiting?.();
  stopWaiting = undefined;
  listeners.forEach((listener) => listener());
}

/** Settles shortly after the JS thread's next idle moment. */
function settleWhenIdle() {
  const later = () => setTimeout(settle, SETTLE_AFTER_DRAWN_MS);
  if (typeof requestIdleCallback === 'function')
    requestIdleCallback(later, { timeout: IDLE_TIMEOUT_MS });
  else later();
}

/**
 * The app is opening: reads that wait for Home hold back until it has drawn. `signIn` marks the
 * first open after signing in.
 */
export function beginOpening({ signIn = false }: { signIn?: boolean } = {}) {
  phase = 'opening';
  afterSignIn = signIn;
  clearTimeout(fallback);
  stopWaiting?.();
  stopWaiting = undefined;
  fallback = setTimeout(settle, OPENING_FALLBACK_MS);
  listeners.forEach((listener) => listener());
}

/**
 * Home has drawn its cards with data (or found none). The waiting reads follow once `reads` has
 * no read in flight (at most `HOME_READS_WAIT_MS` later), at the next idle moment.
 */
export function markHomeDrawn(reads?: HomeReads) {
  if (phase !== 'opening') return;
  phase = 'drawn';
  clearTimeout(fallback);
  listeners.forEach((listener) => listener());
  let waiting = true;
  const done = () => {
    if (!waiting) return;
    waiting = false;
    unsubscribe();
    clearTimeout(cap);
    if (phase === 'drawn') settleWhenIdle();
  };
  const cap = setTimeout(done, HOME_READS_WAIT_MS);
  const unsubscribe = reads
    ? reads.getQueryCache().subscribe(() => {
        if (reads.isFetching() === 0) done();
      })
    : () => {};
  stopWaiting = () => {
    waiting = false;
    unsubscribe();
    clearTimeout(cap);
  };
  if (!reads || reads.isFetching() === 0) done();
}

/** True once opening has settled (and for screens outside an app launch). */
export function openingSettled() {
  return phase === 'settled';
}

/** True once Home has drawn (or opening has settled). */
export function homeDrawn() {
  return phase !== 'opening';
}

/**
 * True until the first open after a sign-in has settled. Large photo copies wait for it, with the
 * small copy meanwhile: the phone has none of the account's photos yet, and on a poor signal they
 * would share the line with Home's reads.
 */
export function openingAfterSignIn() {
  return afterSignIn && phase !== 'settled';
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

/** Re-renders when the first open after a sign-in settles. */
export function useOpeningAfterSignIn(): boolean {
  return useSyncExternalStore(subscribe, openingAfterSignIn, openingAfterSignIn);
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
