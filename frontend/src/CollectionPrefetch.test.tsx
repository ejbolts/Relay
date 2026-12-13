// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  CollectionPrefetch,
  FIRST_PREFETCH_DELAY_MS,
  SAVED_PREFETCH_DELAY_MS,
} from './CollectionPrefetch';
import * as store from './collectionStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
let prefetch: ReturnType<typeof vi.spyOn>;
let saved: ReturnType<typeof vi.spyOn>;

const render = (props: { account: string | null; revision: string | null; ready: boolean }) =>
  act(async () => root.render(<CollectionPrefetch {...props} />));
const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  root = createRoot(host);
  prefetch = vi.spyOn(store, 'prefetchCollection').mockResolvedValue();
  saved = vi.spyOn(store, 'savedCollection').mockResolvedValue(null);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('waits for the app to settle, then reads the collection behind the opening reads', async () => {
  await render({ account: 'sample', revision: 'r1', ready: false });
  await wait(FIRST_PREFETCH_DELAY_MS * 2);
  expect(prefetch).not.toHaveBeenCalled();

  await render({ account: 'sample', revision: 'r1', ready: true });
  await wait(FIRST_PREFETCH_DELAY_MS - 1);
  expect(prefetch).not.toHaveBeenCalled();
  await wait(1);
  expect(prefetch).toHaveBeenCalledTimes(1);
});

it('reads it again after each save, and not for a revision it has read', async () => {
  await render({ account: 'sample', revision: 'r1', ready: true });
  await wait(FIRST_PREFETCH_DELAY_MS);
  await render({ account: 'sample', revision: 'r2', ready: true });
  await wait(SAVED_PREFETCH_DELAY_MS);
  expect(prefetch).toHaveBeenCalledTimes(2);

  // Settling again (closing the logger, say) on the same revision reads nothing new.
  await render({ account: 'sample', revision: 'r2', ready: false });
  await render({ account: 'sample', revision: 'r2', ready: true });
  await wait(FIRST_PREFETCH_DELAY_MS);
  expect(prefetch).toHaveBeenCalledTimes(2);
});

it('reads the device copy into memory as soon as the account is known', async () => {
  await render({ account: 'sample', revision: null, ready: false });
  expect(saved).toHaveBeenCalledTimes(1);
  expect(prefetch).not.toHaveBeenCalled();
});

it('reads nothing while signed out', async () => {
  await render({ account: null, revision: null, ready: true });
  await wait(FIRST_PREFETCH_DELAY_MS * 2);
  expect(prefetch).not.toHaveBeenCalled();
  expect(saved).not.toHaveBeenCalled();
});
