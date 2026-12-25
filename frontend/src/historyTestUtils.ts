import { act } from 'react';

/**
 * Presses the browser's Back and waits until the page has been told (`popstate`), with the app's
 * own reaction to it flushed. jsdom moves through history on a later task, and on a busy machine
 * that task can take longer than any fixed wait, so tests wait for the event itself.
 */
export const browserBack = (): Promise<void> => travel(() => window.history.back());

/** The same for the browser's Forward. */
export const browserForward = (): Promise<void> => travel(() => window.history.forward());

/**
 * Waits until the app has taken its own steps too, such as the one up again to the entry of a
 * screen that Back did not leave. jsdom has queued them all before this timer.
 */
export async function historySettled(): Promise<void> {
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
}

async function travel(press: () => void): Promise<void> {
  await act(async () => {
    const moved = new Promise<void>((resolve) =>
      window.addEventListener('popstate', () => resolve(), { once: true }),
    );
    press();
    await moved;
  });
}
