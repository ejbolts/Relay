// @vitest-environment jsdom
import { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PullRefresh } from './PullRefresh';
import { PULL_REFRESH_OFFSET, pullOffset } from './pullToRefresh';

let root: Root;
let page: HTMLElement;
let finish: () => void;
const refresh = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('innerHeight', 800);
  refresh.mockClear();
  page = document.createElement('main');
  const content = createRef<HTMLElement>();
  content.current = page;
  root = createRoot(page);
  await act(async () => root.render(<PullRefresh content={content} onRefresh={refresh} />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function touch(type: string, y = 0, x = 0, fingers = 1, target: Element = page) {
  const touches = Array.from({ length: fingers }, () => ({ clientX: x, clientY: y }) as Touch);
  const event = new TouchEvent(type, { bubbles: true, cancelable: true, touches });
  act(() => {
    target.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

const pageOffset = () => parseFloat(page.style.getPropertyValue('--pull-offset') || '0');
const label = () => page.querySelector('[role="status"]')?.textContent;

it('follows the finger with growing resistance and needs a long enough pull', () => {
  expect(pullOffset(0, 800)).toBe(0);
  expect(pullOffset(20, 800)).toBeCloseTo(11, 0);
  expect(pullOffset(100, 800)).toBeLessThan(PULL_REFRESH_OFFSET);
  expect(pullOffset(130, 800)).toBeGreaterThan(PULL_REFRESH_OFFSET);
  expect(pullOffset(2000, 800)).toBeLessThan(500);
});

it('moves the page with the pull, holds it open while refreshing and puts it back after', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  touch('touchstart');
  expect(touch('touchmove', 60)).toBe(true);
  expect(page.dataset.pull).toBe('drag');
  expect(pageOffset()).toBeCloseTo(pullOffset(60, 800));
  expect(label()).toBe('Pull to refresh');
  expect(touch('touchmove', 160)).toBe(true);
  expect(pageOffset()).toBeGreaterThan(PULL_REFRESH_OFFSET);
  expect(pageOffset()).toBeLessThan(160);
  expect(label()).toBe('Release to refresh');
  expect(refresh).not.toHaveBeenCalled();

  touch('touchend');
  expect(page.dataset.pull).toBe('settle');
  expect(pageOffset()).toBe(PULL_REFRESH_OFFSET);
  expect(label()).toBe('Refreshing…');
  touch('touchstart');
  touch('touchmove', 160);
  touch('touchend');
  expect(refresh).toHaveBeenCalledOnce();
  expect(pageOffset()).toBe(PULL_REFRESH_OFFSET);

  await act(async () => finish());
  expect(page.dataset.pull).toBe('settle');
  expect(pageOffset()).toBe(0);
  act(() => vi.advanceTimersByTime(300));
  expect(page.dataset.pull).toBeUndefined();
  expect(page.style.getPropertyValue('--pull-offset')).toBe('');
  expect(label()).toBe('');
});

it('puts the page back without refreshing after a short pull', () => {
  touch('touchstart');
  touch('touchmove', 90);
  expect(pageOffset()).toBeGreaterThan(0);
  touch('touchend');
  expect(page.dataset.pull).toBe('settle');
  expect(pageOffset()).toBe(0);
  expect(refresh).not.toHaveBeenCalled();
});

it('ignores short, reversed, cancelled, horizontal and multi-touch gestures', () => {
  touch('touchstart');
  touch('touchmove', 30);
  touch('touchend');
  touch('touchstart');
  touch('touchmove', 160);
  touch('touchmove', 20);
  touch('touchend');
  touch('touchstart');
  touch('touchmove', 160);
  touch('touchcancel');
  touch('touchend');
  touch('touchstart');
  expect(touch('touchmove', 100, 150)).toBe(false);
  touch('touchend');
  touch('touchstart');
  expect(touch('touchmove', 110, 0, 2)).toBe(false);
  touch('touchend');
  expect(refresh).not.toHaveBeenCalled();
});

it('leaves scrolling back to the top, editing fields and fixed layers alone', () => {
  vi.stubGlobal('scrollY', 50);
  touch('touchstart');
  vi.stubGlobal('scrollY', 0);
  expect(touch('touchmove', 160)).toBe(false);
  touch('touchend');
  const input = page.appendChild(document.createElement('input'));
  touch('touchstart', 0, 0, 1, input);
  expect(touch('touchmove', 160)).toBe(false);
  touch('touchend');
  const sheet = page.appendChild(document.createElement('div'));
  sheet.style.position = 'fixed';
  const inside = sheet.appendChild(document.createElement('p'));
  touch('touchstart', 0, 0, 1, inside);
  expect(touch('touchmove', 160)).toBe(false);
  touch('touchend');
  expect(refresh).not.toHaveBeenCalled();
  expect(page.dataset.pull).toBeUndefined();
});

it('leaves the page in place when it stops listening mid-pull', async () => {
  touch('touchstart');
  touch('touchmove', 120);
  expect(page.dataset.pull).toBe('drag');
  await act(async () => root.render(<></>));
  expect(page.dataset.pull).toBeUndefined();
  expect(page.style.getPropertyValue('--pull-offset')).toBe('');
});
