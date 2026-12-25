// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { holdUnits } from './profileBorderLabels';
import { SharedCollectionDialog } from './SharedCollectionDialog';
import type { SharedCollection } from './types';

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
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const requirement = () =>
  document.querySelector('.border-preview .border-preview-requirement')?.textContent ?? null;

async function open(borders: SharedCollection['borders']) {
  vi.spyOn(api.sharing, 'collection').mockResolvedValue({ borders, badges: [] });
  await act(async () =>
    root.render(
      <SharedCollectionDialog
        memberId="friend"
        member={{ display_name: 'Sample Friend', username: '', profile_photo_url: null }}
        initialTab="borders"
        onClose={() => {}}
      />,
    ),
  );
}

it("shows what each of a friend's borders takes, locked ones included", async () => {
  await open([
    {
      key: 'first-steps',
      name: 'First Steps',
      group: 'Consistency',
      rarity: 'common',
      unlocked: true,
      unlocked_on: '2026-11-12',
      requirement: 'Log 5 workouts',
    },
    {
      key: 'dawn-patrol',
      name: 'Dawn Patrol',
      group: 'Consistency',
      rarity: 'rare',
      unlocked: false,
      requirement: 'Start 25 workouts before 7 am',
    },
  ]);
  expect(requirement()).toBe(holdUnits('Log 5 workouts'));

  const locked = document.querySelector<HTMLButtonElement>(
    'button[aria-label="Dawn Patrol, locked"]',
  )!;
  await act(async () => locked.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  expect(requirement()).toBe(holdUnits('Start 25 workouts before 7 am'));
  expect(document.body.textContent).toContain('Not unlocked yet');
});

it('leaves the requirement out when an older server does not send one', async () => {
  await open([
    {
      key: 'first-steps',
      name: 'First Steps',
      group: 'Consistency',
      rarity: 'common',
      unlocked: true,
      unlocked_on: '2026-11-12',
    },
  ]);
  expect(document.body.textContent).toContain('Unlocked 12 Nov 2026');
  expect(requirement()).toBeNull();
});

it('lets a visitor inspect each unlock date and locked tier without offering to wear it', async () => {
  await open(
    [1, 2, 3].map((tier) => ({
      key: 'bench-club-' + tier,
      name: 'Bench Club ' + tier,
      family: 'bench',
      tier,
      group: 'Strength',
      rarity: 'rare',
      unlocked: tier < 3,
      unlocked_on: tier < 3 ? '2026-11-1' + tier : null,
      requirement: 'Lift ' + tier,
    })),
  );
  const tiers = document.querySelectorAll<HTMLButtonElement>('.border-tiers button');
  expect(tiers).toHaveLength(3);
  for (const i of [1, 0, 2]) {
    await act(async () => tiers[i].click());
    expect(tiers[i].getAttribute('aria-pressed')).toBe('true');
    expect(requirement()).toBe(holdUnits('Lift ' + (i + 1)));
    expect(document.body.textContent).toContain(
      i === 2 ? 'Not unlocked yet' : 'Unlocked 1' + (i + 1) + ' Nov 2026',
    );
  }
  expect(document.querySelector('.border-wear')).toBeNull();
});
