// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeTopOverlay } from './overlayBack';
import { PlateCalculatorDialog } from './PlateCalculator';
import { TrainingPreferencesContext } from './trainingPreferencesContext';
import type { WeightUnit } from './weightUnits';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function open(
  unit: WeightUnit,
  weightKg: number | null,
  barType: 'olympic' | 'ez' | 'trap' = 'olympic',
) {
  const onUse = vi.fn();
  const onClose = vi.fn();
  await act(async () =>
    root.render(
      <TrainingPreferencesContext.Provider
        value={{
          preferences: {
            preferred_weight_unit: unit,
            week_start: 'monday',
            zone2_goal_minutes: 150,
            weekly_muscle_set_goal: 10,
          },
          error: null,
          applySaved: vi.fn(),
        }}
      >
        <PlateCalculatorDialog
          exercise={{ id: 'bench', name: 'Barbell Bench Press' }}
          barType={barType}
          setLabel="Set 2"
          weightKg={weightKg}
          onUse={onUse}
          onClose={onClose}
        />
      </TrainingPreferencesContext.Provider>,
    ),
  );
  return { onUse, onClose };
}

const dialog = () => document.querySelector('dialog.plate-calculator')!;
const text = () => dialog().textContent ?? '';
const button = (label: string | RegExp) =>
  [...dialog().querySelectorAll<HTMLElement>('button, [role="button"]')].find((item) => {
    const name = item.getAttribute('aria-label') ?? item.textContent ?? '';
    return typeof label === 'string' ? name === label : label.test(name);
  })!;
const click = (label: string | RegExp) =>
  act(async () => {
    button(label).dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

/** A finger down and up; the page updates in between, as it does on a phone. */
async function press(target: Element, at: { clientX?: number; clientY?: number } = {}) {
  for (const type of ['pointerdown', 'click']) {
    await act(async () => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, ...at }));
    });
  }
}
const side = () => dialog().querySelector('.plate-calculator-side')?.textContent;
/** The open bubble's plate and count, or null while it is closed. */
const bubble = () => {
  const open = dialog().querySelector('.plate-picker.is-open .plate-bubble');
  return open && `${open.getAttribute('aria-label')}: ${open.querySelector('b')?.textContent}`;
};

describe('plate calculator', () => {
  it("loads the set's kg weight onto an Olympic bar and draws each side", async () => {
    await open('kg', 100);
    expect(text()).toContain('Set 2 · Barbell Bench Press');
    expect(text()).toContain('20 kg bar + 80 kg plates');
    expect(text()).toContain('✓ Loads exactly');
    expect(dialog().querySelector('.plate-calculator-side')?.textContent).toBe(
      'Each side: 25 + 15 kg',
    );
    expect(dialog().querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe(
      'Olympic bar with 25, 15 kg on each side',
    );
    // Two plates on each side of the bar.
    expect(dialog().querySelectorAll('.plate-calculator-plate')).toHaveLength(4);
  });

  it('explains weights it cannot load and offers the nearest one below', async () => {
    await open('kg', 67.5);
    expect(text()).toContain('67.5 kg needs 1.25 kg more per side');
    expect(button(/^Use /).textContent).toBe('Use 65 kg');
    // Changing the plates makes a weight of its own, so there is nothing left to explain.
    await click('2.5 kg plates, 1 on each side');
    await click('Add a pair of 2.5 kg plates');
    expect(button(/^Use /).textContent).toBe('Use 70 kg');
    expect(text()).toContain('✓ Loads exactly');
  });

  it('opens a bubble on a tapped plate without loading it, and adds or removes from there', async () => {
    const { onUse, onClose } = await open('kg', null);
    expect(text()).toContain('Just the bar');
    expect(bubble()).toBeNull();

    await click('20 kg plates, none on each side');
    expect(text()).toContain('Just the bar');
    expect(bubble()).toBe('20 kg plates: 0');
    expect((button('Remove a pair of 20 kg plates') as HTMLButtonElement).disabled).toBe(true);

    await click('Add a pair of 20 kg plates');
    await click('Add a pair of 20 kg plates');
    expect(bubble()).toBe('20 kg plates: 2');

    // Another plate moves the bubble across; again, nothing is loaded by the tap itself.
    await click('2.5 kg plates, none on each side');
    expect(bubble()).toBe('2.5 kg plates: 0');
    await click('Add a pair of 2.5 kg plates');
    expect(side()).toBe('Each side: 20 + 20 + 2.5 kg');

    await click('Remove a pair of 2.5 kg plates');
    expect(side()).toBe('Each side: 20 + 20 kg');
    expect(bubble()).toBe('2.5 kg plates: 0');

    await click('2.5 kg plates, none on each side');
    expect(bubble()).toBeNull();
    await click(/^Use /);
    expect(onUse).toHaveBeenCalledWith(100);
    expect(onClose).toHaveBeenCalled();
  });

  it('closes the bubble on a tap anywhere else, keeping the calculator open', async () => {
    const { onClose } = await open('kg', 100);
    const plate = '15 kg plates, 1 on each side';
    const elsewhere = [
      '.plate-calculator-bar',
      '.popup-dialog-header h2',
      '.plate-calculator-hint',
    ];
    for (const selector of elsewhere) {
      await click(plate);
      expect(bubble()).toBe('15 kg plates: 1');
      await press(dialog().querySelector(selector)!);
      expect(bubble()).toBeNull();
    }

    // Its own buttons and count are not elsewhere.
    await click(plate);
    await press(button('Add a pair of 15 kg plates'));
    await press(dialog().querySelector('.plate-bubble b')!);
    expect(bubble()).toBe('15 kg plates: 2');

    // Safari focuses the popup around a tapped button; tabbing on to another control closes it.
    await act(async () => {
      dialog().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    });
    expect(bubble()).toBe('15 kg plates: 2');
    await act(async () => button('Trap bar').focus());
    expect(bubble()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes only the bubble on a tap outside the popup, then the popup on the next', async () => {
    const { onClose } = await open('kg', 100);
    // jsdom lays nothing out, so the popup is a point at 0, 0 and any other place is outside it.
    const tapBackdrop = () => press(dialog(), { clientX: 5, clientY: 5 });
    await click('25 kg plates, 1 on each side');
    await tapBackdrop();
    expect(bubble()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await tapBackdrop();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes the bubble on Escape before the popup, and goes back to its plate', async () => {
    await open('kg', 100);
    await click('25 kg plates, 1 on each side');
    button('Add a pair of 25 kg plates').focus();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    await act(async () => {
      button('Add a pair of 25 kg plates').dispatchEvent(escape);
    });
    // Handled, so the browser does not also close the dialog.
    expect(escape.defaultPrevented).toBe(true);
    expect(bubble()).toBeNull();
    expect(document.activeElement).toBe(button('25 kg plates, 1 on each side'));
  });

  it('closes the bubble on Back before the popup', async () => {
    await open('kg', 100);
    await click('25 kg plates, 1 on each side');
    await act(async () => closeTopOverlay());
    expect(bubble()).toBeNull();
    expect(dialog().hasAttribute('open')).toBe(true);
    expect(document.activeElement).toBe(button('25 kg plates, 1 on each side'));
  });

  it('removes a plate tapped on the bar, letting it slide off before it goes', async () => {
    vi.useFakeTimers();
    try {
      await open('kg', 100);
      const drawn = () => [...dialog().querySelectorAll('.plate-calculator-plate')];
      await click('Remove a pair of 15 kg plates from the bar');
      expect(side()).toBe('Each side: 25 kg');
      expect(drawn().map((plate) => plate.classList.contains('is-leaving'))).toEqual([
        false,
        true,
        false,
        true,
      ]);
      // A plate on its way off is no longer a control.
      expect(button('Remove a pair of 15 kg plates from the bar')).toBeUndefined();
      await act(async () => vi.advanceTimersByTime(260));
      expect(drawn()).toHaveLength(2);

      // Put straight back on while it leaves, it is the loaded plate again and stays.
      await click('Remove a pair of 25 kg plates from the bar');
      await click('25 kg plates, none on each side');
      await click('Add a pair of 25 kg plates');
      await act(async () => vi.advanceTimersByTime(1000));
      expect(drawn()).toHaveLength(2);
      expect(button('Remove a pair of 25 kg plates from the bar')).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses pound plates and the 45 lb bar for pound users, saving the weight in kg', async () => {
    const { onUse } = await open('lb', 225 / 2.2046226218);
    expect(text()).toContain('45 lb bar + 180 lb plates');
    expect(dialog().querySelector('.plate-calculator-side')?.textContent).toBe(
      'Each side: 45 + 45 lb',
    );
    expect(
      [...dialog().querySelectorAll('.plate-calculator-plates b')].map((item) => item.textContent),
    ).toEqual(['45', '35', '25', '10', '5', '2.5']);
    await click('2.5 lb plates, none on each side');
    await click('Add a pair of 2.5 lb plates');
    await click(/^Use /);
    expect(onUse.mock.calls[0][0]).toBeCloseTo(230 / 2.2046226218, 6);
  });

  it('switches between Olympic, EZ and trap bars and remembers the choice', async () => {
    await open('kg', 60, 'ez');
    expect(button('EZ bar').getAttribute('aria-pressed')).toBe('true');
    expect(text()).toContain('10 kg bar + 50 kg plates');
    await click('Trap bar');
    expect(text()).toContain('25 kg bar');
    expect(button(/^Use /).textContent).toBe('Use 60 kg');
    expect(dialog().querySelector('input')).toBeNull();
    expect(JSON.parse(localStorage.getItem('gym-plate-calculator-bars')!)).toEqual({
      bench: { type: 'trap', weight: 25, unit: 'kg' },
    });
  });

  it('keeps a bar weight typed in an earlier version until a bar is chosen again', async () => {
    localStorage.setItem(
      'gym-plate-calculator-bars',
      JSON.stringify({ bench: { type: 'olympic', weight: 15, unit: 'kg' } }),
    );
    await open('kg', 55);
    expect(text()).toContain('15 kg bar + 40 kg plates');
    await click('Olympic bar');
    expect(text()).toContain('20 kg bar + 35 kg plates');
  });

  it('says when the weight is lighter than the bar', async () => {
    await open('kg', 15);
    expect(text()).toContain('15 kg is lighter than the 20 kg bar');
    expect(button(/^Use /).textContent).toBe('Use 20 kg');
  });
});
