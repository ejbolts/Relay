// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { OutlineRipple } from './OutlineRipple';

afterEach(() => vi.unstubAllGlobals());

it('starts at the size of the outline it is drawn around, and follows it', async () => {
  let resize: (contentRect: Partial<DOMRectReadOnly>) => void = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        resize = (contentRect) =>
          callback([{ contentRect } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(<OutlineRipple />));
  const ripple = host.querySelector<HTMLElement>('.outline-ripple')!;
  const start = () => ripple.style.getPropertyValue('--ripple-start');
  expect(ripple.getAttribute('aria-hidden')).toBe('true');

  // This week's tile on a phone, then on an open foldable.
  resize({ width: 46, height: 82, left: 7, top: 7 });
  expect(start()).toBe('0.7333, 0.8333');
  resize({ width: 93, height: 82, left: 7, top: 7 });
  expect(start()).toBe('0.8505, 0.8333');
  // A hidden screen has no size; keep the last one.
  resize({ width: 0, height: 0, left: 7, top: 7 });
  expect(start()).toBe('0.8505, 0.8333');

  await act(async () => root.unmount());
  expect(disconnect).toHaveBeenCalled();
});
