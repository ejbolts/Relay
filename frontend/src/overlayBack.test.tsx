// @vitest-environment jsdom
import { act, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EdgeSwipeBack } from './EdgeSwipeBack';
import {
  closeTopOverlay,
  overlayOpen,
  topOverlay,
  useBackLayer,
  watchOverlays,
} from './overlayBack';
import { useDetailsMenu } from './menuDismiss';
import { PopupDialog } from './PopupDialog';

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
  const touch = (type: string) =>
    find('main').dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { touches: [] }));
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
    vi.useRealTimers();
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
    box.mockReturnValue({ top: -300, bottom: -20, height: 280 } as DOMRect);
    expect(await back()).toBe(false);
    expect(foldOpen()).toBe(true);
    box.mockReturnValue({ top: -300, bottom: 40, height: 340 } as DOMRect);
    expect(await back()).toBe(true);
  });

  it('leaves alone a fold under the workout’s header, but not the header’s own menu or a dialog', async () => {
    const show = (Place: 'header' | 'dialog' | 'section') =>
      act(async () =>
        root.render(
          <div className="live-workout-sheet">
            <header className="live-workout-header">
              {Place === 'header' ? <Menus /> : <button />}
            </header>
            {Place === 'dialog' && (
              <dialog open>
                <Menus />
              </dialog>
            )}
            {Place === 'section' && <Menus />}
          </div>,
        ),
      );
    let bottom = 60;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.matches('.live-workout-header'))
        return { top: 0, bottom: 86, height: 86 } as DOMRect;
      return { top: bottom - 40, bottom, height: 40 } as DOMRect;
    });
    await show('section');
    await click('#fold button');
    expect(await back()).toBe(false);
    bottom = 96; // Only the card's padding shows.
    expect(await back()).toBe(false);
    expect(foldOpen()).toBe(true);
    bottom = 120;
    expect(await back()).toBe(true);
    expect(foldOpen()).toBe(false);
    bottom = 60;
    for (const place of ['header', 'dialog'] as const) {
      await show(place);
      await click('#menu');
      expect(await back(), place).toBe(true);
      expect(menuOpen()).toBe(false);
    }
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

  it('lets Back change screen after a tap, scroll or drag at the side closed the menu', async () => {
    vi.useFakeTimers();
    await click('#menu');
    await press(find('main'));
    expect(await back()).toBe(false);
    for (const end of [['click'], ['pointerup', 'touchend'], ['pointercancel', 'touchend']]) {
      await click('#menu');
      await press(find('main'), 6);
      expect(menuOpen()).toBe(false);
      end.forEach((type) => touch(type));
      if (end.length > 1) vi.advanceTimersByTime(1100);
      expect(await back(), end.join()).toBe(false);
    }
    vi.useRealTimers();
  });

  it("counts the browser's own swipe as done, whose Back follows the end of the touch", async () => {
    vi.useFakeTimers();
    await click('#menu');
    await press(find('main'), 6);
    touch('pointercancel');
    touch('touchend');
    vi.advanceTimersByTime(900);
    expect(await back()).toBe(true);
    expect(await back()).toBe(false);
    vi.useRealTimers();
  });

  it('waits a moment for the Back of a swipe the phone took over, and no longer', async () => {
    vi.useFakeTimers();
    for (const end of ['pointercancel', 'touchcancel', 'pointerup']) {
      await click('#menu');
      await press(find('main'), 6);
      vi.advanceTimersByTime(10_000); // The finger is still down.
      touch(end);
      vi.advanceTimersByTime(1500);
      expect(await back(), end).toBe(true);
      await click('#menu');
      await press(find('main'), 6);
      touch(end);
      vi.advanceTimersByTime(2500);
      expect(await back(), end).toBe(false);
    }
    // The end of one touch does not cut the next one short.
    await click('#menu');
    await press(find('main'), 6);
    touch('pointercancel');
    vi.advanceTimersByTime(1500);
    await click('#menu');
    await press(find('main'), 6);
    vi.advanceTimersByTime(1500);
    expect(await back()).toBe(true);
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

  it('only closes the menu when its touch did that already, and goes back on the next', async () => {
    onBack.mockImplementation(() => closeTopOverlay());
    await act(async () =>
      root.render(
        <>
          <EdgeSwipeBack onBack={onBack} enabled />
          <Menus />
        </>,
      ),
    );
    const main = container.querySelector('main')!;
    const at = (type: string, clientX: number) => {
      const touches = [{ identifier: 1, clientX, clientY: 300 }];
      const event = new Event(type, { bubbles: true, cancelable: true });
      main.dispatchEvent(Object.assign(event, { touches, changedTouches: touches }));
    };
    const touchSwipe = async () => {
      await act(async () => {
        main.dispatchEvent(new MouseEvent('pointerdown', { clientX: 4, bubbles: true }));
      });
      // The menu is gone by the time the finger moves.
      expect(overlayOpen()).toBe(false);
      await act(async () => {
        at('touchstart', 4);
        for (const x of [30, 80, 140, 200]) at('touchmove', x);
        main.dispatchEvent(new Event('pointerup', { bubbles: true }));
        at('touchend', 200);
      });
    };
    await act(async () => container.querySelector<HTMLElement>('#menu')!.click());
    await touchSwipe();
    await touchSwipe();
    expect(onBack.mock.results.map((result) => result.value)).toEqual([true, false]);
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

it('tells once a popup or menu has opened and closed', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  function Menu() {
    const place = useRef<HTMLParagraphElement>(null);
    useBackLayer(true, () => undefined, place);
    return <p ref={place} />;
  }
  const seen: boolean[] = [];
  const stop = watchOverlays(() => seen.push(overlayOpen()));
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const popup = (
    <PopupDialog title="Records" onClose={vi.fn()}>
      <p>Body</p>
    </PopupDialog>
  );
  for (const shown of [popup, null, <Menu key="menu" />, null])
    await act(async () => root.render(shown));
  expect(seen).toEqual([true, false, true, false]);

  stop();
  await act(async () => root.render(popup));
  expect(seen).toHaveLength(4);
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});
