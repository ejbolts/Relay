// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A fresh copy of the modules, with one lazy screen whose download the test can watch. */
async function setup() {
  const { lazyComponent } = await import('./lazyComponent');
  const prefetch = await import('./screenPrefetch');
  const load = vi.fn(async () => () => <p>Screen</p>);
  lazyComponent(load);
  function Opened({ shown }: { shown: boolean }) {
    prefetch.usePrefetchScreens(shown);
    return null;
  }
  return { ...prefetch, load, Opened };
}

it('waits for the first screen before downloading the other screens', async () => {
  const { load, Opened } = await setup();
  await act(async () => root.render(<Opened shown={false} />));
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(load).not.toHaveBeenCalled();

  await act(async () => root.render(<Opened shown />));
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
});

it('downloads the background tabs as soon as the first screen shows, before the idle prefetch', async () => {
  const { lazyComponent } = await import('./lazyComponent');
  const { load, Opened } = await setup();
  const tab = vi.fn(async () => () => <p>Tab</p>);
  lazyComponent(tab, { soon: true });
  // The page never goes idle, so only the files that do not wait for it download.
  vi.stubGlobal('requestIdleCallback', () => 0);
  await act(async () => root.render(<Opened shown={false} />));
  expect(tab).not.toHaveBeenCalled();

  await act(async () => root.render(<Opened shown />));
  await vi.waitFor(() => expect(tab).toHaveBeenCalledTimes(1));
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(load).not.toHaveBeenCalled();
});

it('lets the offline worker start straight after the app file when the app never opened', async () => {
  const { pageFilesSettled, load } = await setup();
  await expect(pageFilesSettled(Promise.resolve())).resolves.toBeUndefined();
  // Signed out: nothing else downloads on its behalf.
  expect(load).not.toHaveBeenCalled();
});

it('holds the offline worker until the opened app has shown its first screen and fetched the rest', async () => {
  const { pageFilesSettled, load, Opened } = await setup();
  await act(async () => root.render(<Opened shown={false} />));
  let settled = false;
  const waiting = pageFilesSettled(Promise.resolve()).then(() => {
    settled = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(settled).toBe(false);

  await act(async () => root.render(<Opened shown />));
  await waiting;
  expect(load).toHaveBeenCalledTimes(1);
});

it('stops holding the offline worker after the longest wait, even if no screen shows', async () => {
  const { pageFilesSettled, load, Opened } = await setup();
  await act(async () => root.render(<Opened shown={false} />));
  await expect(pageFilesSettled(Promise.resolve(), 50)).resolves.toBeUndefined();
  expect(load).not.toHaveBeenCalled();
});

it('finishes quietly when the page goes away while it is still fetching', async () => {
  const { lazyComponent } = await import('./lazyComponent');
  const { prefetchScreens } = await setup();
  const second = vi.fn(async () => () => <p>Second</p>);
  lazyComponent(second);
  // As when a test's page is torn down mid-prefetch: no window, frames or idle callbacks.
  const page = Object.fromEntries(
    ['window', 'requestAnimationFrame', 'requestIdleCallback'].map((name) => [
      name,
      (globalThis as Record<string, unknown>)[name],
    ]),
  );
  for (const name of Object.keys(page)) vi.stubGlobal(name, undefined);
  try {
    await expect(prefetchScreens()).resolves.toBeUndefined();
    expect(second).toHaveBeenCalledTimes(1);
  } finally {
    for (const [name, value] of Object.entries(page)) vi.stubGlobal(name, value);
  }
});
