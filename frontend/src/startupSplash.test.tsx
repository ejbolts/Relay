// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AuthLoading } from './AuthGate';
import { StartupSplashEnd } from './startupSplash';

let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="startup-splash"></div><div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  document.body.innerHTML = '';
});

const splash = () => document.getElementById('startup-splash');
const show = (screen: ReactNode) =>
  act(async () =>
    root.render(
      <>
        {screen}
        <StartupSplashEnd />
      </>,
    ),
  );

it('fades the logo out as soon as the first screen is drawn', async () => {
  await show(<p>Home</p>);
  expect(splash()?.className).toBe('is-leaving');
  vi.runAllTimers();
  expect(splash()).toBeNull();
});

it('keeps the logo up while there is only a loading outline, even when one follows another', async () => {
  await show(<AuthLoading key="session" />);
  expect(splash()?.className).toBe('');
  await show(<AuthLoading key="app" />);
  expect(splash()?.className).toBe('');
  await show(<p>Home</p>);
  expect(splash()?.className).toBe('is-leaving');
});
