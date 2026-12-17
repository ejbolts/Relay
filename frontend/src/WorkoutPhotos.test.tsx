// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  CONFIRM_OFFLINE_MS,
  connectionState,
  MIN_OFFLINE_SHOWN_MS,
  reportConnectionFailure,
  reportServerReached,
  resetConnectionStatus,
  setConnectionCheck,
} from './connectionStatus';
import type { WorkoutPhoto } from './types';
import { WorkoutPhotos } from './WorkoutPhotos';

let container: HTMLDivElement;
let root: Root;
let serverAnswers = false;

const photo = (id: string): WorkoutPhoto => ({
  id,
  thumbnail_url: `/api/workout-photos/${id}?size=thumb`,
  full_url: `/api/workout-photos/${id}`,
  width: 1600,
  height: 1200,
  created_at: '2026-12-16T08:00:00Z',
});

const render = (photos: WorkoutPhoto[]) =>
  act(async () => root.render(<WorkoutPhotos photos={photos} subject="Alex’s Leg day" />));
const tiles = () => [...container.querySelectorAll<HTMLButtonElement>('.workout-photos > button')];
const fail = (index: number) =>
  act(async () => {
    tiles()[index].querySelector('img')!.dispatchEvent(new Event('error'));
  });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  serverAnswers = false;
  setConnectionCheck(async () => serverAnswers);
  resetConnectionStatus();
  reportServerReached();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  setConnectionCheck();
  resetConnectionStatus();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('shows an empty box at the photo’s shape instead of a broken image', async () => {
  await render([photo('a')]);
  await fail(0);

  const [tile] = tiles();
  expect(tile.querySelector('img')).toBeNull();
  expect(tile.getAttribute('aria-label')).toBeTruthy();
  expect(
    container
      .querySelector<HTMLElement>('.workout-photos')!
      .style.getPropertyValue('--photo-ratio'),
  ).toBe('1600 / 1200');
});

it('keeps the other photos and loads new ones', async () => {
  await render([photo('a'), photo('b')]);
  await fail(0);
  expect(tiles().map((tile) => !!tile.querySelector('img'))).toEqual([false, true]);

  await render([photo('c'), photo('b')]);
  expect(tiles().map((tile) => !!tile.querySelector('img'))).toEqual([true, true]);
});

it('tries the photos again when the connection changes', async () => {
  await render([photo('a')]);
  await act(async () => reportConnectionFailure());
  await act(async () => void (await vi.advanceTimersByTimeAsync(CONFIRM_OFFLINE_MS)));
  expect(connectionState().phase).toBe('offline');
  await fail(0);
  expect(tiles()[0].querySelector('img')).toBeNull();

  serverAnswers = true;
  await act(async () => reportServerReached());
  await act(async () => void (await vi.advanceTimersByTimeAsync(MIN_OFFLINE_SHOWN_MS)));
  expect(connectionState().phase).not.toBe('offline');
  expect(tiles()[0].querySelector('img')).not.toBeNull();
});
