// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExerciseReorderSheet } from './ExerciseReorderSheet';
import { reorderDropIndex } from './reorderDrop';

const movements = ['Bench press', 'Overhead press', 'Seated row', 'Leg press'].map(
  (name, index) => ({ key: `m${index + 1}`, exercise: { name } }),
);

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  // jsdom has no pointer capture or layout: rows are 44 px tall with a 6 px gap.
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => true);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const index = [...(this.parentElement?.children ?? [])].indexOf(this);
    return { top: index * 50, bottom: index * 50 + 44, height: 44 } as DOMRect;
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderSheet(onMove = vi.fn(), onClose = vi.fn()) {
  await act(async () =>
    root.render(
      <ExerciseReorderSheet
        movements={movements}
        focusKey="m4"
        onMove={onMove}
        onClose={onClose}
      />,
    ),
  );
  return onMove;
}

const handle = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('.exercise-reorder-handle')].find((button) =>
    button.getAttribute('aria-label')?.startsWith(`Move ${name},`),
  )!;

function pointer(type: string, clientY: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientY, button: 0 });
  Object.assign(event, { pointerId: 1, isPrimary: true });
  return event;
}

describe('the reorder sheet', () => {
  it('drops a dragged row any number of places away, staying within the list', () => {
    expect(reorderDropIndex(3, -100, 50, 4)).toBe(1);
    expect(reorderDropIndex(3, -124, 50, 4)).toBe(1);
    expect(reorderDropIndex(3, -126, 50, 4)).toBe(0);
    expect(reorderDropIndex(0, 400, 50, 4)).toBe(3);
    expect(reorderDropIndex(2, 10, 50, 4)).toBe(2);
    expect(reorderDropIndex(2, 10, 0, 4)).toBe(2);
  });

  it('lists only the exercise names and marks the one it was opened from', async () => {
    await renderSheet();
    const rows = [...document.querySelectorAll('.exercise-reorder-row')];
    expect(rows.map((row) => row.textContent)).toEqual(movements.map((m) => m.exercise.name));
    expect(rows.map((row) => row.classList.contains('is-focus'))).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it('moves a row by dragging its handle, making room as it goes', async () => {
    const onMove = await renderSheet();
    const leg = handle('Leg press');
    await act(async () => leg.dispatchEvent(pointer('pointerdown', 300)));
    await act(async () => leg.dispatchEvent(pointer('pointermove', 200)));
    const rows = [...document.querySelectorAll<HTMLElement>('.exercise-reorder-row')];
    // Leg press follows the pointer; the rows it passed shift down a place to make room.
    expect(rows.map((row) => row.style.transform)).toEqual([
      '',
      'translateY(50px)',
      'translateY(50px)',
      'translateY(-100px)',
    ]);
    expect(onMove).not.toHaveBeenCalled();
    await act(async () => leg.dispatchEvent(pointer('pointerup', 200)));
    expect(onMove).toHaveBeenCalledWith('m4', 'm2');
    expect(document.querySelector('.exercise-reorder-list.is-dragging')).toBeNull();
  });

  it('stays put and open while a finger drags a row down', async () => {
    const onClose = vi.fn();
    await renderSheet(vi.fn(), onClose);
    const dialog = document.querySelector('dialog')!;
    const swipe = async (from: Element) => {
      for (const [type, clientY] of [
        ['touchstart', 100],
        ['touchmove', 300],
        ['touchmove', 500],
        ['touchend', 500],
      ] as const) {
        const point = { identifier: 1, clientX: 340, clientY };
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.assign(event, {
          touches: type === 'touchend' ? [] : [point],
          changedTouches: [point],
        });
        await act(async () => from.dispatchEvent(event));
        if (type === 'touchmove' && dialog.classList.contains('sheet-dragging')) return 'follows';
      }
      return 'stays';
    };
    expect(await swipe(handle('Bench press').firstElementChild!)).toBe('stays');
    expect(dialog.classList.contains('is-closing')).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    // Beside the handle, the sheet still follows the finger.
    expect(await swipe(document.querySelector('.exercise-reorder-name')!)).toBe('follows');
  });

  it('moves a row a place at a time with the arrow keys', async () => {
    const onMove = await renderSheet();
    await act(async () =>
      handle('Bench press').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      ),
    );
    expect(onMove).toHaveBeenCalledWith('m1', 'm2');
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe(
      'Bench press moved to place 2 of 4.',
    );
    // Nothing above the first row.
    await act(async () =>
      handle('Bench press').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
      ),
    );
    expect(onMove).toHaveBeenCalledTimes(1);
  });
});
