// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MovementNoteDialog } from './MovementNoteDialog';
import { closeTopOverlay } from './overlayBack';

let root: Root;
let container: HTMLDivElement;
const onSave = vi.fn();
const onClose = vi.fn();

const note = () => document.querySelector<HTMLDialogElement>('dialog.movement-note-dialog')!;
const question = () => document.querySelector<HTMLDialogElement>('dialog.discard-changes-dialog');
const field = () => note().querySelector('textarea')!;
const press = (dialog: HTMLElement, label: string) =>
  act(async () =>
    [...dialog.querySelectorAll('button')]
      .find((item) => (item.getAttribute('aria-label') ?? item.textContent) === label)!
      .click(),
  );
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
      field(),
      text,
    );
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  onSave.mockReset();
  onClose.mockReset();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () =>
    root.render(
      <MovementNoteDialog
        exerciseName="Bench press"
        value="Pause at the chest"
        onSave={onSave}
        onClose={onClose}
      />,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe.each([
  // Back and Escape both cancel the dialog in front.
  ['Back', () => act(async () => void closeTopOverlay())],
  ['the X', () => press(note(), 'Close Bench press')],
])('leaving a note by %s', (_, leave) => {
  it('closes at once while nothing changed, spaces around it aside', async () => {
    await type('Pause at the chest ');
    await leave();
    expect(question()).toBeNull();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('asks before a change is lost, and keeps the text until Discard', async () => {
    await type('Left shoulder clicks');
    await leave();
    expect(question()?.textContent).toContain('Your changes to this note will be lost.');
    expect(onClose).not.toHaveBeenCalled();

    // Back on the question keeps the note open too.
    await act(async () => void closeTopOverlay());
    expect(question()).toBeNull();
    expect(field().value).toBe('Left shoulder clicks');

    await leave();
    await press(question()!, 'Discard');
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSave).not.toHaveBeenCalled();
  });
});

it('drops the text at once on Cancel, and saves it trimmed', async () => {
  await type(' Left shoulder clicks ');
  await press(note(), 'Cancel');
  expect(question()).toBeNull();
  expect(onClose).toHaveBeenCalledOnce();
  await act(async () => note().querySelector('form')!.requestSubmit());
  expect(onSave).toHaveBeenCalledWith('Left shoulder clicks');
});
