// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SkipLink } from './SkipLink';

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // jsdom lays nothing out, so everything gets a height except what the app would not show.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const height = this.closest('[hidden]') ? 0 : this.matches('.sr-only') ? 1 : 40;
    return { height } as DOMRect;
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
          <p className="sr-only" />
          <div id="content">
            <button>First</button>
          </div>
        </section>
      </div>
    </>,
  );
  expect(focused.id).toBe('content');
});

it('goes into the live workout, not to the screen still showing behind it', async () => {
  const focused = await skipOver(
    <>
      <div className="cached-tab-panel" inert>
        <section>
          {header}
          <div id="behind" />
        </section>
      </div>
      <div className="cached-tab-panel">
        <section>
          <header className="live-workout-header">
            <button>Minimise workout</button>
          </header>
          <div id="logger" />
        </section>
      </div>
    </>,
  );
  expect(focused.id).toBe('logger');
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
