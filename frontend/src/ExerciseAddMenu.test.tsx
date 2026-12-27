// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ExerciseAddMenu } from './ExerciseAddMenu';
import { closeTopOverlay } from './overlayBack';

let host: HTMLDivElement, root: Root;
const run = vi.fn();
const trigger = () => host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
const item = () => host.querySelector<HTMLButtonElement>('[role="menuitem"]');

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  run.mockReset();
  await act(async () =>
    root.render(<ExerciseAddMenu actions={[{ label: 'Add exercise', icon: 'plus', run }]} />),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it('closes with Back, runs nothing and returns focus to its button', async () => {
  await act(async () => trigger().click());
  expect(document.activeElement).toBe(item());
  expect(await act(async () => closeTopOverlay())).toBe(true);
  expect(item()).toBeNull();
  expect(document.activeElement).toBe(trigger());
  expect(run).not.toHaveBeenCalled();
  expect(closeTopOverlay()).toBe(false);
});
