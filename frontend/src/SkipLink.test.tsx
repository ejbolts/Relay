// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SkipLink } from './SkipLink';

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // jsdom lays nothing out; everything outside a hidden panel counts as shown.
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    return { length: this.closest('[hidden]') ? 0 : 1 } as DOMRectList;
  });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function skipOver(screen: React.ReactNode) {
  await act(async () =>
    root.render(
      <>
        <SkipLink />
        <main>{screen}</main>
      </>,
    ),
  );
  const link = host.querySelector('button')!;
  expect(link.textContent).toBe('Skip to content');
  await act(async () => link.click());
  return document.activeElement as HTMLElement;
}
const header = (
  <header className="page-header">
    <button>Settings</button>
  </header>
);

it('goes past the header of the screen on show, not of one kept hidden', async () => {
  const focused = await skipOver(
    <>
      <div className="cached-tab-panel" hidden>
        <section>
          {header}
          <div id="hidden-content" />
        </section>
      </div>
      <div className="cached-tab-panel">
        <section>
          {header}
          <div hidden />
          <div id="content">
            <button>First</button>
          </div>
        </section>
      </div>
    </>,
  );
  expect(focused.id).toBe('content');
});

it('goes to the top of a screen without a header, or to the page while one is opening', async () => {
  const settings = await skipOver(
    <div className="cached-tab-panel">
      <section id="settings" />
    </div>,
  );
  expect(settings.id).toBe('settings');
  expect((await skipOver(null)).tagName).toBe('MAIN');
});

it('leaves no Tab stop, ring or step for Back behind', async () => {
  const steps = history.length;
  const address = location.href;
  const content = await skipOver(
    <div className="cached-tab-panel">
      <section>
        {header}
        <div id="content">
          <button id="first">First</button>
        </div>
      </section>
    </div>,
  );
  expect([history.length, location.href]).toEqual([steps, address]);
  expect(content.tabIndex).toBe(-1);
  await act(async () => document.getElementById('first')!.focus());
  expect(content.getAttributeNames()).toEqual(['id']);
});
