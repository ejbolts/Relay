import { topOverlay } from './overlayBack';

/** Whether a popup lies over the screen, which holds what was typed in it until its own Save. */
export const popupOpen = (): boolean => topOverlay() !== null;

/** Runs `then` when the last open popup has closed. Returns how to stop waiting for that. */
export function onPopupsClosed(then: () => void): () => void {
  // A popup is added to the end of the page as it opens, and removed as it closes.
  const watcher = new MutationObserver(() => {
    if (popupOpen()) return;
    watcher.disconnect();
    then();
  });
  watcher.observe(document.body, { childList: true });
  return () => watcher.disconnect();
}
