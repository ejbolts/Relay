// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUTTON_TAP_MS, showWholeMenu } from './menuInView';
import { SECOND_TAP_MS } from './setTickGuard';

afterEach(() => document.documentElement.removeAttribute('data-reduce-motion'));

it('scrolls only as far as the menu needs, without sliding for someone who asked for less motion', () => {
  const menu = document.createElement('div');
  menu.scrollIntoView = vi.fn();
  showWholeMenu(menu);
  expect(menu.scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest', behavior: 'smooth' });

  document.documentElement.setAttribute('data-reduce-motion', '');
  showWholeMenu(menu);
  expect(menu.scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest', behavior: 'auto' });
});

it('does nothing without a menu, or in a browser that cannot scroll to it', () => {
  const menu = document.createElement('div');
  Object.defineProperty(menu, 'scrollIntoView', { value: undefined });
  expect(() => [null, undefined, menu].forEach(showWholeMenu)).not.toThrow();
});

describe('a double tap on the button of a menu that slides up under the finger', () => {
  const chosen = vi.fn();
  let button: HTMLButtonElement;
  let item: HTMLButtonElement;
  /** A click as the browser sends it: `detail` 0 comes from a key or a screen reader. */
  function tap(target: Element, at: number, { x = 340, y = 800, detail = 1 } = {}) {
    const event = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      detail,
    });
    Object.defineProperty(event, 'timeStamp', { value: at });
    target.dispatchEvent(event);
  }

  beforeEach(() => {
    chosen.mockClear();
    vi.spyOn(performance, 'now').mockReturnValue(0);
    document.body.innerHTML = '<button>Menu</button><div><button>Remove exercise</button></div>';
    [button, item] = document.querySelectorAll('button');
    button.addEventListener('click', () => showWholeMenu(item.parentElement));
    item.addEventListener('click', chosen);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('presses nothing in the menu', () => {
    tap(button, 5000);
    for (const later of [120, 450, BUTTON_TAP_MS - 1]) tap(item, 5000 + later, { x: 346, y: 792 });
    expect(chosen).not.toHaveBeenCalled();
  });

  it('presses nothing either when a busy phone shows the menu late', () => {
    vi.spyOn(performance, 'now').mockReturnValue(6400);
    tap(button, 5000);
    tap(item, 6400 + SECOND_TAP_MS - 1);
    expect(chosen).not.toHaveBeenCalled();
    tap(item, 6400 + SECOND_TAP_MS);
    expect(chosen).toHaveBeenCalledTimes(1);
  });

  it('is not a later tap, a tap on another item, or a key', () => {
    tap(button, 5000);
    tap(item, 5000 + BUTTON_TAP_MS);
    expect(chosen).toHaveBeenCalledTimes(1);

    tap(button, 9000);
    tap(item, 9200, { y: 740 });
    expect(chosen).toHaveBeenCalledTimes(2);

    tap(button, 12_000);
    tap(item, 12_200, { detail: 0 });
    expect(chosen).toHaveBeenCalledTimes(3);
  });
});
