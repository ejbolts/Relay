import { act } from 'react';

/**
 * Presses the browser's Back or Forward and waits until the page has been told (`popstate`), with the app's
 * own reaction to it flushed. jsdom moves through history on a later task, and on a busy machine
 * that task can take longer than any fixed wait, so tests wait for the event itself.
 */
async function browserMove(steps: number): Promise<void> {
  await act(async () => {
    const moved = new Promise<void>((resolve) =>
      window.addEventListener('popstate', () => resolve(), { once: true }),
    );
    window.history.go(steps);
    await moved;
  });
}

export const browserBack = () => browserMove(-1);
export const browserForward = () => browserMove(1);
