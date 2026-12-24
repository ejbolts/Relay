// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSessionSearch, type SessionSearchView } from './useSessionSearch';

let account = 'first';
vi.mock('./deviceAccount', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./deviceAccount')>()),
  readLastUser: () => ({ id: account }),
}));

let search: ReturnType<typeof useSessionSearch>;
function Screen({ shown }: { shown: boolean }) {
  search = useSessionSearch(shown);
  return null;
}

let root: Root;
const show = (shown: boolean) => act(async () => root.render(<Screen shown={shown} />));
const squats: SessionSearchView = { query: 'squat', outcome: null, found: null, scroll: 40 };

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  account = 'first';
  window.history.replaceState({ index: 3 }, '');
  root = createRoot(document.createElement('div'));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

/** Searches, then leaves for another screen, which adds an entry of its own. */
async function searchAndLeave() {
  await show(true);
  await act(async () => search.open());
  search.onChange(squats);
  await show(false);
  expect(search.view).toBeNull();
  const left = window.history.state as unknown;
  expect(left).toMatchObject({ index: 3 });
  window.history.pushState({ index: 4 }, '');
  return left;
}

it('is as it was on the way back to the same entry, once', async () => {
  const left = await searchAndLeave();
  window.history.replaceState(left, '');
  await show(true);
  expect(search.view).toEqual(squats);
  await act(async () => search.close());
  await show(false);
  await show(true);
  expect(search.view).toBeNull();
});

it('is closed when the list is opened as a new screen', async () => {
  await searchAndLeave();
  await show(true);
  expect(search.view).toBeNull();
});

it('never opens for another account', async () => {
  const left = await searchAndLeave();
  account = 'second';
  window.history.replaceState(left, '');
  await show(true);
  expect(search.view).toBeNull();
});
