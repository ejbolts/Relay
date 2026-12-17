// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WorkoutPhotos } from './WorkoutPhotos';

const photo = {
  id: 'photo',
  thumbnail_url: '/tile',
  medium_url: '/medium',
  full_url: '/full',
  width: 1800,
  height: 1200,
  created_at: '2026-01-01',
};
let host: HTMLDivElement;
let root: Root;
const requests: { src: string; fetchPriority: string }[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'Image',
    class {
      src = '';
      fetchPriority = '';
      constructor() {
        requests.push(this);
      }
    },
  );
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<WorkoutPhotos photos={[photo]} subject="Upper body" />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  requests.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function pointer(type: string) {
  host.querySelector('button')!.dispatchEvent(new Event(type, { bubbles: true }));
}

it('warms only the intended full photograph after a sustained hover', () => {
  vi.advanceTimersByTime(1000);
  expect(requests).toEqual([]);
  pointer('pointerover');
  vi.advanceTimersByTime(100);
  expect(requests).toEqual([]);
  vi.advanceTimersByTime(150);
  expect(requests).toEqual([{ src: '/full', fetchPriority: 'low' }]);
});

it('cancels a passing pointer, a touch scroll and removal of the tile', () => {
  pointer('pointerover');
  pointer('pointerout');
  vi.advanceTimersByTime(300);
  pointer('pointerover');
  pointer('pointercancel');
  vi.advanceTimersByTime(300);
  pointer('pointerover');
  act(() => root.render(<WorkoutPhotos photos={[]} subject="Upper body" />));
  vi.advanceTimersByTime(300);
  expect(requests).toEqual([]);
});

it.each([
  { onLine: false },
  { onLine: true, connection: { saveData: true } },
  { onLine: true, connection: { effectiveType: '3g' } },
])('leaves the full copy to the viewer on constrained connections %o', (network) => {
  vi.stubGlobal('navigator', network);
  pointer('pointerover');
  vi.advanceTimersByTime(300);
  expect(requests).toEqual([]);
});
