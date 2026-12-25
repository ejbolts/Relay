// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { celebrationQueue } from './profileUnlocks';
import { ToastProvider } from './Toast';
import type { ProfileUnlock, User } from './types';
import { UnlockSpotlight } from './UnlockSpotlight';

const user = { id: 'me', display_name: 'Sam Sample', profile_badges: [] } as unknown as User;
const unlock = (kind: 'border' | 'badge', key: string) =>
  ({
    kind,
    key,
    name: key,
    requirement: 'Earn it',
    unlocked_on: '2026-12-01',
    rarity: kind === 'border' ? 'common' : undefined,
    badge_kind: kind === 'badge' ? 'badge' : undefined,
  }) as ProfileUnlock;

let root: Root;
let container: HTMLDivElement;
const dialog = () => document.querySelector('dialog');
const toast = () => document.querySelector('.toast')?.textContent ?? '';
const press = (label: string) =>
  act(async () =>
    [...document.querySelectorAll<HTMLButtonElement>('dialog button')]
      .find((item) => item.textContent === label)!
      .click(),
  );

function Popup({ unlocks, save }: { unlocks: ProfileUnlock[]; save: () => Promise<void> }) {
  const [open, setOpen] = useState(true);
  return open ? (
    <UnlockSpotlight
      items={celebrationQueue(unlocks, () => 1).items}
      more={0}
      user={user}
      onWear={save}
      onPin={save}
      onClose={() => setOpen(false)}
    />
  ) : null;
}
const show = (unlocks: ProfileUnlock[], save = vi.fn().mockResolvedValue(undefined)) =>
  act(async () =>
    root.render(
      <ToastProvider>
        <Popup unlocks={unlocks} save={save} />
      </ToastProvider>,
    ),
  );

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it('says a badge was pinned once the reward popup has closed, not over the next reward', async () => {
  await show([unlock('badge', 'first-pr'), unlock('badge', 'early-bird')]);
  await press('Pin badge');
  expect(dialog()?.textContent).toContain('2 of 2');
  expect(toast()).toBe('');
  await press('Done');
  expect(dialog()).toBeNull();
  expect(toast()).toContain('Badge pinned to your profile');
});

it('says so for a border worn from the last reward', async () => {
  await show([unlock('border', 'first-steps')]);
  await press('Wear border');
  expect(dialog()).toBeNull();
  expect(toast()).toContain('Border worn on your profile');
});

it('says nothing when the popup closes without a change, or after one that failed', async () => {
  await show([unlock('badge', 'first-pr')], vi.fn().mockRejectedValue(new Error('no')));
  await press('Pin badge');
  expect(dialog()?.textContent).toContain("Couldn't pin this badge");
  await press('Done');
  expect(dialog()).toBeNull();
  expect(toast()).toBe('');
});
