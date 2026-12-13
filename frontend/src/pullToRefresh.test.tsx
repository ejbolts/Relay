// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CachedTabPanel } from './CachedTabPanel';
import { reloadPullRefreshParts, usePullRefresh } from './pullToRefresh';

let root: Root;
let container: HTMLElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

function Part({ reload }: { reload: () => Promise<unknown> }) {
  usePullRefresh(reload);
  return null;
}

it('reloads only the parts in shown tab panels, and waits for them', async () => {
  let finishFeed = () => undefined as void;
  const feed = vi.fn(() => new Promise<void>((resolve) => (finishFeed = resolve)));
  const friends = vi.fn(() => Promise.resolve());
  const hiddenTab = vi.fn(() => Promise.resolve());
  const hiddenSection = vi.fn(() => Promise.resolve());
  let showFriends = () => undefined as void;
  function Screen() {
    const [section, setSection] = useState<'feed' | 'friends'>('feed');
    showFriends = () => setSection('friends');
    return (
      <>
        <CachedTabPanel active>
          <Part reload={friends} />
          <CachedTabPanel active={section === 'feed'}>
            <Part reload={feed} />
          </CachedTabPanel>
          <CachedTabPanel active={section === 'friends'}>
            <Part reload={hiddenSection} />
          </CachedTabPanel>
        </CachedTabPanel>
        <CachedTabPanel active={false}>
          <Part reload={hiddenTab} />
        </CachedTabPanel>
      </>
    );
  }
  await act(async () => root.render(<Screen />));

  let settled = false;
  const pull = reloadPullRefreshParts().then(() => (settled = true));
  expect(friends).toHaveBeenCalledOnce();
  expect(feed).toHaveBeenCalledOnce();
  expect(hiddenTab).not.toHaveBeenCalled();
  expect(hiddenSection).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(settled).toBe(false);
  finishFeed();
  await pull;
  expect(settled).toBe(true);

  await act(async () => showFriends());
  await reloadPullRefreshParts();
  expect(hiddenSection).toHaveBeenCalledOnce();
  expect(feed).toHaveBeenCalledOnce();
});
