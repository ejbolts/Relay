// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CollectionScroll } from './CollectionScroll';

// A phone with 400 px for the scroll and 300 px of details above a long list.
let detailsHeight = 300;
let fraction = 0;
let resized: () => void;
let container: HTMLDivElement;
let root: Root;
let now = 0;
const wear = vi.fn();

const box = () => container.querySelector<HTMLDivElement>('.border-scroll')!;
const tile = (name: string) =>
  [...container.querySelectorAll('button')].find((item) => item.textContent === name)!;
const press = (name: string) => act(async () => tile(name).click());
const scrollTo = (top: number) =>
  act(async () => {
    box().scrollTop = top;
    box().dispatchEvent(new Event('scroll'));
  });
const over = () => box().classList.contains('is-called');

beforeEach(async () => {
  detailsHeight = 300;
  fraction = 0;
  now = 10_000;
  wear.mockClear();
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(() => now);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => detailsHeight);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const top = this.classList.contains('border-groups')
      ? detailsHeight - fraction - box().scrollTop
      : 0;
    return { top } as DOMRect;
  });
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () =>
    root.render(
      <CollectionScroll
        details={
          <section>
            <button type="button" onClick={wear}>
              Wear border
            </button>
          </section>
        }
      >
        <button type="button" className="border-tile">
          First
        </button>
        <button type="button" className="border-tile">
          Last
        </button>
      </CollectionScroll>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('leaves the details in their place while they are in view', async () => {
  await press('First');
  expect(over()).toBe(false);
  // 299.6 px, which the browser reports as a height of 300.
  fraction = 0.4;
  await press('First');
  expect(over()).toBe(false);
});

it('brings the details over the list for a choice further down, without moving the list', async () => {
  await scrollTo(900);
  await press('Last');
  expect(over()).toBe(true);
  expect(box().scrollTop).toBe(900);
});

it('puts the details away once the list moves, either way', async () => {
  for (const to of [960, 840]) {
    await scrollTo(900);
    await press('Last');
    await scrollTo(904);
    expect(over()).toBe(true);
    await scrollTo(to);
    expect(over()).toBe(false);
    expect(box().scrollTop).toBe(to);
  }
});

it('keeps the list in place when the details over it change height', async () => {
  await scrollTo(900);
  await press('Last');
  detailsHeight = 360;
  await act(async () => {
    resized();
    box().dispatchEvent(new Event('scroll'));
  });
  expect(box().scrollTop).toBe(960);
  expect(over()).toBe(true);
});

it('keeps the list in place at its end, where shorter details cut the scroll short first', async () => {
  await scrollTo(900);
  await press('Last');
  detailsHeight = 200;
  box().scrollTop = 830;
  await act(async () => resized());
  expect(box().scrollTop).toBe(800);
});

it('lets the details grow in their own place without scrolling', async () => {
  await scrollTo(100);
  detailsHeight = 360;
  await act(async () => resized());
  expect(box().scrollTop).toBe(100);
});

it('ignores a press in the details', async () => {
  await scrollTo(900);
  await press('Wear border');
  expect(over()).toBe(false);
});

it('keeps the details before the list for the keyboard and screen readers', async () => {
  await scrollTo(900);
  await press('Last');
  expect([...container.querySelectorAll('button')].map((item) => item.textContent)).toEqual([
    'Wear border',
    'First',
    'Last',
  ]);
});

it('takes no tap on the details until they are at rest', async () => {
  for (const top of [900, 0]) {
    // Over the list, and in their own place, where taller details may reach the finger too.
    await scrollTo(top);
    await press('Last');
    now += 250;
    await press('Wear border');
    expect(wear).not.toHaveBeenCalled();
  }
  now += 400;
  await press('Wear border');
  expect(wear).toHaveBeenCalledTimes(1);
});

it('fills a height with a fraction up to a whole pixel, so swipes reach the list', async () => {
  const style = getComputedStyle(document.body);
  const read = vi.spyOn(window, 'getComputedStyle');
  read.mockReturnValue(
    new Proxy(style, { get: (_, key) => (key === 'height' ? '449.125px' : '') }),
  );
  await act(async () => resized());
  expect(box().style.getPropertyValue('--details-height')).toBe('450px');
  expect(box().style.getPropertyValue('--details-fill')).toBe('0.875px');
});
