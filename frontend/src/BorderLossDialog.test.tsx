// @vitest-environment jsdom
import { act, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BorderLossDialog } from './BorderLossDialog';
import type { LostBorder } from './borderImpact';
import type { User } from './types';
import { UserContext, type UserSession } from './userContext';

const user = {
  id: 'lifter',
  username: 'lifter',
  display_name: 'Lifter',
  profile_photo_url: '/api/profile/photo?v=abc',
  profile_border: 'locked-in',
} as User;

const session: UserSession = {
  user,
  updateUser: () => undefined,
  signOut: async () => undefined,
  accountDeleted: async () => undefined,
};

const borders: LostBorder[] = [
  { key: 'locked-in', name: 'Locked In', rarity: 'rare', worn: true },
  { key: 'bench-club-3', name: 'Bench Club III', rarity: 'epic', worn: false },
];

let container: HTMLDivElement;
let root: Root;
const onConfirm = vi.fn();
const onCancel = vi.fn();

/** Opens the popup from a Delete button, as History does, and closes it on either answer. */
function Harness({ shown = borders }: { shown?: LostBorder[] }) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <UserContext.Provider value={session}>
      <button ref={opener} type="button" onClick={() => setOpen(true)}>
        Delete
      </button>
      {open && (
        <BorderLossDialog
          borders={shown}
          returnFocus={opener}
          onCancel={() => {
            onCancel();
            setOpen(false);
          }}
          onConfirm={() => {
            onConfirm();
            setOpen(false);
          }}
        />
      )}
    </UserContext.Provider>
  );
}

const dialog = () => document.querySelector<HTMLDialogElement>('dialog.border-loss-dialog');
const opener = () =>
  [...container.querySelectorAll('button')].find((button) => button.textContent === 'Delete')!;
const button = (label: string) =>
  [...dialog()!.querySelectorAll('button')].find(
    (item) => item.textContent === label || item.getAttribute('aria-label') === label,
  )!;
const items = () => [...dialog()!.querySelectorAll('.border-loss-item')];

async function open(shown?: LostBorder[]) {
  await act(async () => root.render(<Harness shown={shown} />));
  opener().focus();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await act(async () => opener().click());
}

async function click(target: HTMLElement) {
  await act(async () => target.click());
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // Like a browser, showModal() opens the dialog and focuses its first control.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
    this.querySelector<HTMLElement>('button')?.focus();
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe('BorderLossDialog', () => {
  it('shows each border around your own photo, with its name and rarity', async () => {
    await open();

    expect(dialog()?.querySelector('h2')?.textContent).toBe('Delete this workout?');
    expect(dialog()?.getAttribute('role')).toBe('alertdialog');
    const message = dialog()!.querySelector('.border-loss-message')!;
    expect(message.textContent).toBe("You'll lose these 2 borders.");
    expect(dialog()?.getAttribute('aria-describedby')).toBe(message.id);

    expect(
      items().map((item) => [
        item.querySelector('.border-loss-name')?.childNodes[0]?.textContent,
        item.querySelector('.border-rarity')?.textContent,
      ]),
    ).toEqual([
      ['Locked In', 'Rare'],
      // The numeral is held to the word before it.
      ['Bench Club\u00a0III', 'Epic'],
    ]);
    for (const [index, item] of items().entries()) {
      expect(item.querySelector('img')?.getAttribute('src')).toBe('/api/profile/photo?v=abc');
      expect(item.querySelector('.profile-border-art')?.getAttribute('data-border')).toBe(
        borders[index].key,
      );
      expect(item.querySelector('.border-rarity')?.classList).toContain(borders[index].rarity);
    }
  });

  it('shows each badge as its medal after the borders, with its metal and pin', async () => {
    await act(async () =>
      root.render(
        <UserContext.Provider value={session}>
          <BorderLossDialog
            borders={borders.slice(0, 1)}
            badges={[
              { key: 'first-half', name: 'First Half Marathon', kind: 'badge', pinned: true },
              { key: 'first-pull-up', name: 'First Pull-up', kind: 'badge', pinned: false },
            ]}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        </UserContext.Provider>,
      ),
    );
    expect(dialog()?.querySelector('.border-loss-message')?.textContent).toBe(
      "You'll lose 1 border and 2 badges.",
    );
    const badges = [...dialog()!.querySelectorAll('.border-loss-item.is-badge')];
    expect(badges.map((item) => item.querySelector('.border-loss-name')?.textContent)).toEqual([
      'First Half Marathon, pinned',
      'First Pull-up',
    ]);
    expect(badges.map((item) => item.querySelector('.badge-kind')?.textContent)).toEqual([
      'Gold badge',
      'Bronze badge',
    ]);
    expect(badges[0].querySelector('.badge-medal')).not.toBeNull();
    expect(badges[0].querySelector('.border-loss-pinned')).not.toBeNull();
    expect(badges[1].querySelector('.border-loss-pinned')).toBeNull();
  });

  it('marks the border you wear', async () => {
    await open();
    const [worn, other] = items();
    expect(worn.querySelector('.border-loss-worn')).not.toBeNull();
    expect(worn.querySelector('.border-loss-name')?.textContent).toBe('Locked In, wearing');
    expect(other.querySelector('.border-loss-worn')).toBeNull();
    expect(other.querySelector('.border-loss-name')?.textContent).toBe('Bench Club\u00a0III');
  });

  it('counts one border on its own', async () => {
    await open([borders[1]]);
    expect(dialog()?.querySelector('.border-loss-message')?.textContent).toBe(
      "You'll lose this border.",
    );
    expect(items()).toHaveLength(1);
  });

  it('names a rarity the app does not know yet as it came', async () => {
    await open([{ ...borders[1], rarity: 'cosmic' as LostBorder['rarity'] }]);
    expect(items()[0].querySelector('.border-rarity')?.textContent).toBe('cosmic');
  });

  it('deletes with Delete workout', async () => {
    await open();
    await click(button('Delete workout'));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onCancel).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it('asks about saved changes in its own words, starting on Keep editing', async () => {
    await act(async () =>
      root.render(
        <UserContext.Provider value={session}>
          <BorderLossDialog
            action="save"
            borders={borders.slice(0, 1)}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        </UserContext.Provider>,
      ),
    );
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Save these changes?');
    expect(document.activeElement).toBe(button('Keep editing'));
    await click(button('Save anyway'));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('starts on Keep workout and returns focus to Delete when kept', async () => {
    await open();
    expect(document.activeElement).toBe(button('Keep workout'));

    await click(button('Keep workout'));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener());
  });

  it('cancels with Escape and with the close button', async () => {
    await open();
    const event = new Event('cancel', { cancelable: true });
    await act(async () => {
      dialog()!.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(onCancel).toHaveBeenCalledOnce();
    expect(dialog()).toBeNull();

    await act(async () => opener().click());
    await click(button('Close Delete this workout?'));
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it('still shows the borders outside the auth gate, around an initial', async () => {
    await act(async () =>
      root.render(<BorderLossDialog borders={borders} onCancel={onCancel} onConfirm={onConfirm} />),
    );
    expect(items()).toHaveLength(2);
    expect(items()[0].querySelector('img')).toBeNull();
    expect(items()[0].querySelector('.profile-border-art')).not.toBeNull();
  });
});
