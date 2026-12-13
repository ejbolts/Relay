// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { ProfileBadgeCollection } from './ProfileBadgeCollection';
import { ProfileBorderPicker } from './ProfileBorderPicker';
import { onSavedWorkoutRequested } from './savedWorkoutRequest';
import { SharedCollectionDialog } from './SharedCollectionDialog';
import type { ProfileBadges, ProfileBorder, ProfileBorders, User } from './types';

const user: User = {
  id: 'sample',
  username: 'sample',
  display_name: 'Sample Lifter',
  is_admin: false,
  can_upload_videos: false,
  created_at: '2026-10-01T12:00:00Z',
  profile_photo_url: null,
  profile_border: null,
};

const border = (fields: Partial<ProfileBorder> & Pick<ProfileBorder, 'key' | 'name'>) => ({
  group: 'Consistency',
  rarity: 'common' as const,
  requirement: 'Log 5 workouts',
  unlocked: true,
  progress: { current: 5, target: 5, unit: 'workouts' },
  needs_sex: false,
  ...fields,
});

const borders: ProfileBorders = {
  selected: null,
  sex: null,
  borders: [
    border({
      key: 'first-steps',
      name: 'First Steps',
      unlocked_on: '2026-09-12',
      unlocked_workout_id: 'workout-5',
    }),
    // Unlocked by cardio logged on its own: there is no workout to open.
    border({
      key: 'seven-straight',
      name: 'Seven Straight',
      requirement: 'Log on 7 days in a row',
      unlocked_on: '2026-09-14',
      unlocked_workout_id: null,
    }),
  ],
};

const badges: ProfileBadges = {
  pinned: [],
  badges: [
    {
      key: 'first-pr',
      name: 'First PR',
      kind: 'badge',
      requirement: 'Set your first personal record',
      earned_on: '2026-08-04',
      earned_workout_id: 'workout-2',
      pinned: false,
    },
    {
      key: 'first-5k',
      name: 'First 5 km',
      kind: 'badge',
      requirement: 'Run or walk 5 km in one session',
      earned_on: '2026-08-09',
      earned_workout_id: null,
      pinned: false,
    },
  ],
};

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0);
    return 0;
  });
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

const click = (element: Element) =>
  act(async () => element.dispatchEvent(new MouseEvent('click', { bubbles: true })));
const preview = () => document.querySelector('.border-preview')!;
const link = () => preview().querySelector<HTMLButtonElement>('button.unlock-workout-link');
const findButton = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find((item) =>
    item.textContent?.startsWith(text),
  )!;

describe('Collection unlock links', () => {
  async function open(onClose = vi.fn()) {
    vi.spyOn(api, 'profileBorders').mockResolvedValue(borders);
    vi.spyOn(api, 'profileBadges').mockResolvedValue(badges);
    vi.spyOn(api, 'profileCollection').mockImplementation(async () => ({
      borders: await api.profileBorders(),
      badges: await api.profileBadges(),
    }));
    await act(async () =>
      root.render(
        <ProfileBorderPicker
          user={user}
          onSaved={() => {}}
          onClose={onClose}
          onSetSex={() => {}}
        />,
      ),
    );
    return onClose;
  }

  it("sits beside a border's unlock date and opens the workout that unlocked it", async () => {
    const requested = vi.fn();
    const stop = onSavedWorkoutRequested(requested);
    const onClose = await open();

    const unlocked = preview().querySelector('.border-preview-unlocked')!;
    expect(unlocked.textContent).toBe('Unlocked 12 Sep 2026');
    expect(link()?.parentElement).toBe(unlocked);
    expect(link()?.getAttribute('aria-label')).toBe('Open the workout that unlocked First Steps');

    await click(link()!);

    expect(requested).toHaveBeenCalledExactlyOnceWith({
      workoutId: 'workout-5',
      workoutDate: '2026-09-12',
    });
    expect(onClose).toHaveBeenCalledOnce();
    stop();
  });

  it('is left out when no workout earned the border', async () => {
    await open();
    await click(
      [...document.querySelectorAll('.border-tile')].find(
        (tile) => tile.querySelector('.border-tile-name')?.textContent === 'Seven Straight',
      )!,
    );

    expect(preview().querySelector('.border-preview-unlocked')?.textContent).toBe(
      'Unlocked 14 Sep 2026',
    );
    expect(link()).toBeNull();
  });

  it("opens the workout that earned a badge from the badge's date", async () => {
    const requested = vi.fn();
    const stop = onSavedWorkoutRequested(requested);
    const onClose = await open();
    await click(findButton('Badges'));

    expect(preview().querySelector('.border-preview-unlocked')?.textContent).toBe(
      'Earned 4 Aug 2026',
    );
    expect(link()?.getAttribute('aria-label')).toBe('Open the workout that earned First PR');
    await click(link()!);

    expect(requested).toHaveBeenCalledExactlyOnceWith({
      workoutId: 'workout-2',
      workoutDate: '2026-08-04',
    });
    expect(onClose).toHaveBeenCalledOnce();
    stop();
  });

  it('leaves a badge without a workout, or a collection that cannot open one, unlinked', async () => {
    await act(async () =>
      root.render(
        <ProfileBadgeCollection data={badges} initialKey="first-5k" onChange={() => {}} />,
      ),
    );
    expect(link()).toBeNull();

    await act(async () =>
      root.render(
        <ProfileBadgeCollection
          key="first-pr"
          data={badges}
          initialKey="first-pr"
          onChange={() => {}}
        />,
      ),
    );
    expect(preview().querySelector('.border-preview-unlocked')?.textContent).toBe(
      'Earned 4 Aug 2026',
    );
    expect(link()).toBeNull();
  });

  it("is not shown in a friend's collection", async () => {
    vi.spyOn(api.sharing, 'collection').mockResolvedValue({
      borders: [
        {
          key: 'first-steps',
          name: 'First Steps',
          group: 'Consistency',
          rarity: 'common',
          unlocked: true,
          unlocked_on: '2026-09-12',
        },
      ],
      badges: [
        {
          key: 'first-pr',
          name: 'First PR',
          kind: 'badge',
          requirement: 'Set your first personal record',
          earned_on: '2026-08-04',
        },
      ],
    });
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

    expect(document.body.textContent).toContain('Unlocked 12 Sep 2026');
    expect(document.querySelector('.unlock-workout-link')).toBeNull();
    await click(findButton('Badges'));
    expect(document.body.textContent).toContain('Earned 4 Aug 2026');
    expect(document.querySelector('.unlock-workout-link')).toBeNull();
  });
});
