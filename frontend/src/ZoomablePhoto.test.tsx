// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EdgeSwipeBack } from './EdgeSwipeBack';
import { ToastProvider } from './Toast';
import type { WorkoutPhoto } from './types';
import { WorkoutPhotos } from './WorkoutPhotos';

const photo = (id: string): WorkoutPhoto => ({
  id,
  created_at: '',
  width: 900,
  height: 1800,
  thumbnail_url: `/thumb/${id}`,
  full_url: `/full/${id}`,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  // Photos jump to their place, so each step can be read straight away.
  document.documentElement.setAttribute('data-reduce-motion', '');
  const size = (name: string, value: number) =>
    vi.spyOn(HTMLElement.prototype, name as 'offsetWidth', 'get').mockReturnValue(value);
  size('offsetWidth', 400);
  size('offsetHeight', 800);
  for (const [name, value] of [
    ['clientWidth', 400],
    ['clientHeight', 800],
  ] as const)
    vi.spyOn(Element.prototype, name, 'get').mockReturnValue(value);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.documentElement.removeAttribute('data-reduce-motion');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(extra?: React.ReactNode) {
  await act(async () =>
    root.render(
      <ToastProvider>
        {extra}
        <WorkoutPhotos photos={[photo('a'), photo('b')]} subject="Alex’s Push day" />
      </ToastProvider>,
    ),
  );
  await act(async () =>
    container.querySelector<HTMLButtonElement>('.workout-photos button')!.click(),
  );
}

const stage = () => document.querySelector<HTMLElement>('.zoomable-photo')!;
const image = () => stage().querySelector('img')!;
const button = (label: string) =>
  document.querySelector<HTMLButtonElement>(`dialog button[aria-label="${label}"]`)!;

/** jsdom has no PointerEvent: a mouse event with the fields the viewer reads. */
function pointer(type: string, id: number, x: number, y: number, pointerType = 'touch') {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
  Object.assign(event, { pointerId: id, pointerType, isPrimary: id === 1 });
  stage().dispatchEvent(event);
}
function tap(x: number, y: number) {
  pointer('pointerdown', 1, x, y);
  pointer('pointerup', 1, x, y);
}
function pinch(ratio: number) {
  pointer('pointerdown', 1, 150, 400);
  pointer('pointerdown', 2, 250, 400);
  pointer('pointermove', 1, 200 - 50 * ratio, 400);
  pointer('pointermove', 2, 200 + 50 * ratio, 400);
}

it('pinches and drags a workout photo, within its edges', async () => {
  await open();
  pinch(2);
  expect(image().style.transform).toBe('translate(0px, 0px) scale(2)');
  pointer('pointerup', 1, 100, 400);
  pointer('pointermove', 2, 210, 460);
  expect(image().style.transform).toBe('translate(-90px, 60px) scale(2)');
  pointer('pointermove', 2, -900, 460);
  pointer('pointerup', 2, -900, 460);
  expect(image().style.transform).toBe('translate(-200px, 60px) scale(2)');
  expect(image().style.willChange).toBe('');
});

it('starts the next photo whole, with the buttons working while zoomed', async () => {
  await open();
  tap(200, 400);
  tap(200, 400);
  expect(image().style.transform).toContain('scale(2.5)');
  await act(async () => button('Next photo').click());
  expect(image().getAttribute('src')).toBe('/full/b');
  expect(image().style.transform).toBe('');
  expect(stage().hasAttribute('data-zoomed')).toBe(false);
  tap(200, 400);
  tap(200, 400);
  await act(async () => button('Back').click());
  expect(document.querySelector('dialog')).toBeNull();
});

it('takes two quick taps on one spot, and a second pair zooms back out', async () => {
  await open();
  tap(100, 400);
  tap(300, 400);
  expect(image().style.transform).toBe('');
  tap(300, 400);
  expect(image().style.transform).toBe('translate(-150px, 0px) scale(2.5)');
  tap(300, 400);
  tap(300, 400);
  expect(image().style.transform).toBe('');
});

it('zooms with ctrl and the wheel, a double click and the keyboard', async () => {
  await open();
  const wheel = (init: WheelEventInit) => {
    const event = new WheelEvent('wheel', {
      cancelable: true,
      clientX: 200,
      clientY: 400,
      ...init,
    });
    stage().dispatchEvent(event);
    return event.defaultPrevented;
  };
  expect(wheel({ deltaY: -10 })).toBe(false);
  expect(image().style.transform).toBe('');
  expect(wheel({ deltaY: -10, ctrlKey: true })).toBe(true);
  expect(image().style.transform).toMatch(/scale\(1\.105/);
  const key = (name: string) =>
    document
      .querySelector('dialog')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
  key('0');
  expect(image().style.transform).toBe('');
  key('+');
  expect(image().style.transform).toContain('scale(1.5)');
  key('-');
  expect(image().style.transform).toBe('');
  pointer('pointerdown', 1, 200, 400, 'mouse');
  pointer('pointerup', 1, 200, 400, 'mouse');
  stage().dispatchEvent(new MouseEvent('dblclick', { clientX: 200, clientY: 400 }));
  expect(image().style.transform).toContain('scale(2.5)');
});

it('keeps the page still under a touch, and Safari’s own pinch away', async () => {
  await open();
  for (const type of ['touchmove', 'gesturestart', 'gesturechange']) {
    const event = new Event(type, { cancelable: true });
    stage().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  }
});

it('drags a zoomed photo from the screen’s edge without going back', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('standalone') }));
  const back = vi.fn();
  await open(<EdgeSwipeBack enabled onBack={back} />);
  const swipe = () => {
    const touch = (type: string, x: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      const touches = [{ identifier: 1, clientX: x, clientY: 400 }];
      Object.assign(event, { touches, changedTouches: touches });
      image().dispatchEvent(event);
    };
    touch('touchstart', 4);
    for (const x of [30, 90, 200]) touch('touchmove', x);
    touch('touchend', 200);
  };
  tap(200, 400);
  tap(200, 400);
  swipe();
  expect(back).not.toHaveBeenCalled();
  tap(200, 400);
  tap(200, 400);
  swipe();
  expect(back).toHaveBeenCalledOnce();
});
