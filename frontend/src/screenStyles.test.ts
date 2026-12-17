// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { loadScreenStyles } from './screenStyles';

it('keeps Home styled through a failed load, shares the retry and swaps only on success', async () => {
  expect(loadScreenStyles()).toBeUndefined();
  const home = document.createElement('link');
  home.dataset.screenStyles = '/app.css';
  document.head.append(home);
  const first = loadScreenStyles();
  const link = home.nextElementSibling!;
  expect(link.getAttribute('href')).toBe('/app.css');
  link.dispatchEvent(new Event('error'));
  await expect(first).rejects.toThrow();
  expect(home.isConnected).toBe(true);
  expect(link.isConnected).toBe(false);
  const second = loadScreenStyles();
  expect(loadScreenStyles()).toBe(second);
  const retry = home.nextElementSibling!;
  retry.dispatchEvent(new Event('load'));
  await second;
  expect(home.isConnected).toBe(false);
  expect(retry.isConnected).toBe(true);
  retry.remove();
});
