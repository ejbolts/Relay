// @vitest-environment jsdom
import { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HomeRefresh } from './HomeRefresh';

let root: Root;
let page: HTMLElement;
let finish: () => void;
const refresh = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  refresh.mockClear();
  page = document.createElement('main');
  const content = createRef<HTMLElement>();
  content.current = page;
  root = createRoot(page);
  await act(async () => root.render(<HomeRefresh content={content} onRefresh={refresh} />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

function touch(type: string, y = 0, x = 0, fingers = 1, target = page) {
  const touches = Array.from({ length: fingers }, () => ({ clientX: x, clientY: y }) as Touch);
  const event = new TouchEvent(type, { bubbles: true, cancelable: true, touches });
  act(() => {
    target.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

it('refreshes once on release, blocks duplicate pulls and resets when the request settles', async () => {
  touch('touchstart');
  expect(touch('touchmove', 100)).toBe(true);
  expect(page.textContent).toBe('Release to refresh');
  expect(refresh).not.toHaveBeenCalled();
  touch('touchend');
  expect(page.textContent).toBe('Refreshing…');
  touch('touchstart');
  touch('touchmove', 110);
  touch('touchend');
  expect(refresh).toHaveBeenCalledOnce();
  await act(async () => finish());
  expect(page.textContent).toBe('');
});

it('ignores short, reversed, cancelled, horizontal and multi-touch gestures', () => {
  touch('touchstart');
  touch('touchmove', 30);
  touch('touchend');
  touch('touchstart');
  touch('touchmove', 120);
  touch('touchmove', 20);
  touch('touchend');
  touch('touchstart');
  touch('touchmove', 120);
  touch('touchcancel');
  touch('touchend');
  touch('touchstart');
  expect(touch('touchmove', 100, 150)).toBe(false);
  touch('touchend');
  touch('touchstart');
  expect(touch('touchmove', 110, 0, 2)).toBe(false);
  touch('touchend');
  expect(refresh).not.toHaveBeenCalled();
  expect(page.textContent).toBe('');
});

it('leaves scrolling back to the top and editing fields alone', () => {
  vi.stubGlobal('scrollY', 50);
  touch('touchstart');
  vi.stubGlobal('scrollY', 0);
  expect(touch('touchmove', 120)).toBe(false);
  touch('touchend');
  const input = page.appendChild(document.createElement('input'));
  touch('touchstart', 0, 0, 1, input);
  expect(touch('touchmove', 120)).toBe(false);
  touch('touchend');
  expect(refresh).not.toHaveBeenCalled();
});
