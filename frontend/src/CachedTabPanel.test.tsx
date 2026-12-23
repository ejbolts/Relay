// @vitest-environment jsdom
import { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CachedTabPanel } from './CachedTabPanel';

describe('CachedTabPanel', () => {
  it('defers updates only while hidden and reveals the latest content immediately', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = (active: boolean, text: string) =>
      root.render(<CachedTabPanel active={active}>{text}</CachedTabPanel>);
    try {
      await act(async () => render(true, 'Visible'));
      await act(async () => {
        flushSync(() => render(false, 'Leaving'));
        expect(container.textContent).toBe('Leaving');
      });
      await act(async () => {
        flushSync(() => render(false, 'Refreshed'));
        expect(container.textContent).toBe('Leaving');
      });
      expect(container.textContent).toBe('Refreshed');
      await act(async () => {
        flushSync(() => render(false, 'Pending'));
        flushSync(() => render(true, 'Current'));
        expect(container.textContent).toBe('Current');
      });
      expect(container.textContent).toBe('Current');
    } finally {
      await act(async () => root.unmount());
      vi.unstubAllGlobals();
    }
  });

  it('leaves a quiet hidden screen alone until its data changes or it is shown', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const container = document.createElement('div');
    const root = createRoot(container);
    const rendered = vi.fn();
    const Screen = ({ text, onOpen }: { text: string; onOpen: () => void }) => {
      rendered();
      return <button onClick={onOpen}>{text}</button>;
    };
    const render = (active: boolean, text: string, onOpen = () => undefined as void) =>
      act(async () =>
        root.render(
          <CachedTabPanel active={active} quietWhileHidden>
            <Screen text={text} onOpen={onOpen} />
          </CachedTabPanel>,
        ),
      );
    try {
      await render(true, 'Saved');
      await render(false, 'Saved');
      rendered.mockClear();
      await render(false, 'Saved');
      expect(rendered).not.toHaveBeenCalled();
      await render(false, 'Refreshed');
      expect(container.textContent).toBe('Refreshed');
      const latest = vi.fn();
      await render(false, 'Refreshed', latest);
      await render(true, 'Refreshed', latest);
      container.querySelector('button')!.click();
      expect(latest).toHaveBeenCalledOnce();
    } finally {
      await act(async () => root.unmount());
      vi.unstubAllGlobals();
    }
  });

  it('keeps inactive screen content mounted but hidden', () => {
    const markup = renderToStaticMarkup(
      <CachedTabPanel active={false}>
        <button>Previous screen action</button>
      </CachedTabPanel>,
    );

    expect(markup).toContain('hidden=""');
    expect(markup).toContain('Previous screen action');
  });

  it('reveals the cached content when it becomes active again', () => {
    const markup = renderToStaticMarkup(
      <CachedTabPanel active>
        <span>Ready</span>
      </CachedTabPanel>,
    );

    expect(markup).not.toContain('hidden=""');
    expect(markup).toContain('Ready');
  });
});
