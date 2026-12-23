// @vitest-environment jsdom
import { act, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EdgeSwipeBack } from './EdgeSwipeBack';
import { closeTopOverlay, overlayOpen, topOverlay, useBackLayer } from './overlayBack';
import { useDetailsMenu } from './menuDismiss';

vi.mock('./Tips', () => ({ useTips: () => ({ learn: vi.fn() }) }));

function openDialog(onCancel = vi.fn()) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('open', '');
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    onCancel();
  });
  document.body.append(dialog);
  return { dialog, onCancel };
}

function openSheet(parent: HTMLElement = document.body) {
  const sheet = document.createElement('section');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  parent.append(sheet);
  return sheet;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('Back with a sheet or dialog open', () => {
  it('closes the newest dialog through its own cancel handling', () => {
    const older = openDialog();
    const newer = openDialog();
    expect(topOverlay()).toBe(newer.dialog);
    expect(closeTopOverlay()).toBe(true);
    expect(newer.onCancel).toHaveBeenCalledOnce();
    expect(older.onCancel).not.toHaveBeenCalled();
  });

  it('closes a dialog without its own handling the way the browser would', () => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    dialog.close = vi.fn();
    document.body.append(dialog);
    closeTopOverlay();
    expect(dialog.close).toHaveBeenCalledOnce();
  });

  it('sends Escape to a sheet that closes on Escape', () => {
    const sheet = openSheet();
    const escape = vi.fn();
    window.addEventListener('keydown', escape);
    expect(closeTopOverlay()).toBe(true);
    window.removeEventListener('keydown', escape);
    expect(escape).toHaveBeenCalledOnce();
    expect(escape.mock.calls[0][0]).toMatchObject({ key: 'Escape', target: sheet });
  });

  it('leaves the live workout, and anything hidden, to their own controls', () => {
    const live = document.createElement('div');
    live.className = 'live-workout-sheet';
    openSheet(live);
    document.body.append(live);
    const hidden = document.createElement('div');
    hidden.hidden = true;
    openSheet(hidden);
    document.body.append(hidden);
    expect(topOverlay()).toBeNull();
    expect(closeTopOverlay()).toBe(false);
  });
});

/** Two menus, one that a tap beside it closes and one that stays, a `<details>` menu and a field. */
function Menus({ hidden = false }: { hidden?: boolean }) {
  const [menu, setMenu] = useState(false);
  const [fold, setFold] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const foldSection = useRef<HTMLElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  useBackLayer(menu, () => setMenu(false), menuButton);
  useBackLayer(fold, () => setFold(false), foldSection);
  useDetailsMenu(details);
  return (
    <main hidden={hidden} onPointerDown={() => setMenu(false)}>
      <button ref={menuButton} id="menu" aria-expanded={menu} onClick={() => setMenu(!menu)} />
      <section ref={foldSection} id="fold">
        <button aria-expanded={fold} onClick={() => setFold(!fold)} />
        <input />
      </section>
      <details ref={details}>
        <summary tabIndex={0}>Actions</summary>
        <button id="item" />
      </details>
      <input id="field" />
    </main>
  );
}

describe('Back with a menu open', () => {
  let root: Root;
  let container: HTMLDivElement;
  const find = <T extends HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
  const click = (selector: string) => act(async () => find(selector).click());
  const back = () => act(async () => closeTopOverlay());
  const press = (target: HTMLElement, clientX = 200) =>
    act(async () => {
      target.dispatchEvent(new MouseEvent('pointerdown', { clientX, bubbles: true }));
    });
  const menuOpen = () => find('#menu').getAttribute('aria-expanded') === 'true';
  const foldOpen = () => find('#fold button').getAttribute('aria-expanded') === 'true';
  const details = () => find<HTMLDetailsElement>('details');
  async function openDetails() {
    details().open = true;
    // `toggle` arrives on a later task.
    await act(async () => new Promise((resolve) => setTimeout(resolve)));
  }

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => root.render(<Menus />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('closes the newest first, one at a time, and hands focus back to its button', async () => {
    await click('#fold button');
    await click('#menu');
    expect(overlayOpen()).toBe(true);
    expect(await back()).toBe(true);
    expect([menuOpen(), foldOpen()]).toEqual([false, true]);
    expect(document.activeElement).toBe(find('#menu'));
    expect(await back()).toBe(true);
    expect(foldOpen()).toBe(false);
    expect(document.activeElement).toBe(find('#fold button'));
    expect(overlayOpen()).toBe(false);
    expect(await back()).toBe(false);
  });

  it('does not close the same menu twice when Back comes twice before a render', async () => {
    await click('#menu');
    await act(async () => {
      expect(closeTopOverlay()).toBe(true);
      expect(closeTopOverlay()).toBe(false);
    });
    expect(menuOpen()).toBe(false);
  });

  it('closes a dialog over a menu first, and a menu inside a dialog before that dialog', async () => {
    await click('#menu');
    const above = openDialog();
    expect(await back()).toBe(true);
    expect(above.onCancel).toHaveBeenCalledOnce();
    expect(menuOpen()).toBe(true);
    above.dialog.append(container);
    expect(await back()).toBe(true);
    expect(menuOpen()).toBe(false);
    expect(above.onCancel).toHaveBeenCalledOnce();
  });

  it('leaves alone what is on a hidden screen or scrolled out of sight', async () => {
    await click('#fold button');
    await act(async () => root.render(<Menus hidden />));
    expect(overlayOpen()).toBe(false);
    expect(await back()).toBe(false);
    await act(async () => root.render(<Menus />));
    const box = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    box.mockReturnValue({ top: -300, bottom: -20 } as DOMRect);
    expect(await back()).toBe(false);
    expect(foldOpen()).toBe(true);
    box.mockReturnValue({ top: -300, bottom: 20 } as DOMRect);
    expect(await back()).toBe(true);
  });

  it('does not take someone out of the field they are typing in', async () => {
    await click('#fold button');
    find('#field').focus();
    await back();
    expect(foldOpen()).toBe(false);
    expect(document.activeElement).toBe(find('#field'));
    // A field inside what closes goes away with it.
    await click('#fold button');
    find('#fold input').focus();
    await back();
    expect(document.activeElement).toBe(find('#fold button'));
  });

  it('counts a Back swipe as done when its own touch at the side already closed the menu', async () => {
    await click('#menu');
    await press(find('main'), 6);
    expect(menuOpen()).toBe(false);
    expect(await back()).toBe(true);
    expect(await back()).toBe(false);
  });

  it('lets Back change screen after a tap beside the menu, or a touch long ago', async () => {
    await click('#menu');
    await press(find('main'));
    expect(await back()).toBe(false);
    await click('#menu');
    await press(find('main'), 6);
    await act(async () => find('main').click());
    expect(await back()).toBe(false);
    await click('#menu');
    await press(find('main'), 6);
    const later = performance.now() + 5000;
    vi.spyOn(performance, 'now').mockReturnValue(later);
    expect(await back()).toBe(false);
  });

  it('closes a details menu with Back, Escape, a tap outside or focus moving on', async () => {
    await openDetails();
    expect(await back()).toBe(true);
    expect(details().open).toBe(false);
    expect(document.activeElement).toBe(find('summary'));

    await openDetails();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    await act(async () => find('#item').dispatchEvent(escape));
    expect(details().open).toBe(false);
    expect(escape.defaultPrevented).toBe(true);

    await openDetails();
    await press(find('#item'));
    expect(details().open).toBe(true);
    await press(find('#field'));
    expect(details().open).toBe(false);

    await openDetails();
    find('#field').focus();
    expect(details().open).toBe(false);
    expect(await back()).toBe(false);
  });
});

describe('the edge swipe in the installed app', () => {
  let root: Root;
  let container: HTMLDivElement;
  const onBack = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('standalone') }));
    onBack.mockReset();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  function swipe() {
    const at = (type: string, clientX: number) =>
      window.dispatchEvent(
        Object.assign(new MouseEvent(type, { clientX, clientY: 300, button: 0, bubbles: true }), {
          pointerType: 'mouse',
          pointerId: 1,
          isPrimary: true,
        }),
      );
    at('pointerdown', 4);
    for (const x of [30, 80, 140, 200]) at('pointermove', x);
    at('pointerup', 200);
  }

  it('does nothing on the first screen with nothing open', async () => {
    await act(async () => root.render(<EdgeSwipeBack onBack={onBack} enabled={false} />));
    swipe();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('still closes a sheet open on the first screen', async () => {
    await act(async () => root.render(<EdgeSwipeBack onBack={onBack} enabled={false} />));
    openDialog();
    swipe();
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('closes a menu open on the first screen, and a fold open in the live workout', async () => {
    await act(async () =>
      root.render(
        <>
          <EdgeSwipeBack onBack={onBack} enabled={false} />
          <section className="live-workout-sheet" aria-modal="true">
            <Menus />
          </section>
        </>,
      ),
    );
    swipe();
    expect(onBack).not.toHaveBeenCalled();
    await act(async () => container.querySelector<HTMLElement>('#fold button')!.click());
    swipe();
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('works above the live workout, which on its own keeps the edge for itself', async () => {
    await act(async () => root.render(<EdgeSwipeBack onBack={onBack} enabled />));
    const live = document.createElement('div');
    live.className = 'live-workout-sheet';
    openSheet(live);
    document.body.append(live);
    swipe();
    expect(onBack).not.toHaveBeenCalled();
    openDialog();
    swipe();
    expect(onBack).toHaveBeenCalledOnce();
  });
});
