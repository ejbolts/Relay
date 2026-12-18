import { useEffect } from 'react';
import { preloadLazyComponents, preloadSoonComponents } from './lazyComponent';
import { clearReadAheads } from './readAhead';
import { finishFirstHome, firstHomePainted } from './firstHome';

/** How long the offline worker waits at most for the first screen and its files. */
export const PAGE_FILES_WAIT_MS = 30_000;

let markShown = () => {};
const firstScreenShown = new Promise<void>((resolve) => {
  markShown = resolve;
});
let prefetching: Promise<void> | null = null;
let appOpened = false;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Both read the functions from globalThis: a prefetch still running when a test's page has been
// torn down must not throw.

/** After the next frame is drawn (or a moment, where frames do not run, such as a hidden page). */
function afterPaint(): Promise<void> {
  if (typeof globalThis.requestAnimationFrame !== 'function') return delay(1);
  return Promise.race([
    new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    ),
    delay(200),
  ]);
}

/** When the page has nothing else to do, or after `timeoutMs` at the latest. */
function idle(timeoutMs = 1000): Promise<void> {
  return new Promise((resolve) => {
    if (typeof globalThis.requestIdleCallback === 'function')
      globalThis.requestIdleCallback(() => resolve(), { timeout: timeoutMs });
    else setTimeout(resolve, 1);
  });
}

/**
 * How many screen files the prefetch downloads at once. Most are a few kilobytes, so one at a time
 * spends more on the connection's round trips than on the files.
 */
export const PREFETCH_AT_ONCE = 3;

/**
 * Downloads the screens and dialogs that are files of their own (`lazyScreens.tsx`), so later
 * taps open them at once: the `soon` ones straight away, the rest a few at a time in idle
 * moments. Runs once.
 */
export function prefetchScreens(): Promise<void> {
  prefetching ??= Promise.all([
    preloadSoonComponents(),
    afterPaint()
      .then(() => idle())
      .then(() => preloadLazyComponents(() => idle(), PREFETCH_AT_ONCE)),
  ]).then(() => undefined);
  return prefetching;
}

/**
 * Starts `prefetchScreens` once the app's first screen is showing, so that screen never waits
 * for files it does not use.
 */
export function usePrefetchScreens(firstScreenShowing: boolean) {
  useEffect(() => {
    appOpened = true;
    // Reads started ahead belong to this account's app.
    return () => {
      finishFirstHome();
      clearReadAheads();
    };
  }, []);
  useEffect(() => {
    if (!firstScreenShowing) return;
    markShown();
    firstHomePainted(afterPaint);
    void prefetchScreens();
  }, [firstScreenShowing]);
}

/**
 * Settles once the page's own downloads are done: the signed-in app's file and, when the app has
 * opened, its first screen and the screens fetched after it (at most `PAGE_FILES_WAIT_MS`). The
 * offline worker starts after this, so its first download never shares the connection with
 * them, and finds those files already in the browser's cache.
 */
export function pageFilesSettled(
  appFile: Promise<void>,
  maxWaitMs = PAGE_FILES_WAIT_MS,
): Promise<void> {
  return appFile
    .then(() => idle())
    .then(() => {
      if (!appOpened) return;
      return Promise.race([firstScreenShown.then(prefetchScreens), delay(maxWaitMs)]);
    });
}
