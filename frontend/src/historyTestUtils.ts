import { act } from 'react';

/**
 * Presses the browser's Back and waits until the page has been told (`popstate`), with the app's
 * own reaction to it flushed. jsdom moves through history on a later task, and on a busy machine
 * that task can take longer than any fixed wait, so tests wait for the event itself.
 */
export async function browserBack(): Promise<void> {
  await act(async () => {
    const moved = new Promise<void>((resolve) =>
      window.addEventListener('popstate', () => resolve(), { once: true }),
    );
    window.history.back();
    await moved;
  });
}
