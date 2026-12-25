// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { showWholeMenu } from './menuInView';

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
