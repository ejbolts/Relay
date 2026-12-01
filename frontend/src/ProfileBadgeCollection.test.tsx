// @vitest-environment jsdom
import { act, useState } from 'react';
import type { Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { ProfileBadge } from './ProfileBadge';
import { ProfileBadgeRow } from './ProfileBadgeRow';
import { ProfileBorderPicker } from './ProfileBorderPicker';
import {
  badgeEarnedLabel,
  badgeGoalLabel,
  badgeKindLabel,
  challengeRunLabel,
  pinnedBadges,
  togglePinned,
} from './profileBadges';
import { createToastRoot, toastText } from './toastTestUtils';
import type { ChallengeRun, ProfileBadge as BadgeData, ProfileBadges, User } from './types';

const user: User = {
  id: 'sample',
  username: 'sample',
  display_name: 'Sample Lifter',
  is_admin: false,
  can_upload_videos: false,
  created_at: '2026-10-01T12:00:00Z',
  profile_photo_url: null,
  profile_border: null,
  profile_badges: [],
};

const badge = (fields: Partial<BadgeData> & Pick<BadgeData, 'key' | 'name'>) => ({
  kind: 'first' as const,
  requirement: 'Do the thing',
  pinned: false,
  ...fields,
});

const running: ChallengeRun = {
  started_on: '2026-11-28',
  ends_on: '2026-12-04',
  status: 'active',
  days_left: 4,
  goals: [
    { label: 'Climb', current: 120, target: 300, unit: 'm' },
    { label: 'Distance', current: 4.5, target: 10, unit: 'km' },
  ],
};

const loaded: ProfileBadges = {
  pinned: [],
  badges: [
    badge({
      key: 'long-way-up',
      name: 'The Long Way Up',
      kind: 'challenge',
      days: 7,
      requirement: 'Climb 300 m and cover 10 km on foot',
    }),
    badge({ key: 'first-pr', name: 'First PR', earned_on: '2026-04-02' }),
    badge({ key: 'first-5k', name: 'First 5 km', earned_on: '2026-03-10' }),
    badge({ key: 'first-half', name: 'First Half Marathon' }),
  ],
};

let root: Root;
let container: HTMLDivElement;

async function open(data: ProfileBadges = loaded, initialBadge: string | null = null) {
  vi.spyOn(api, 'profileBorders').mockResolvedValue({ selected: null, sex: null, borders: [] });
  vi.spyOn(api, 'profileBadges').mockResolvedValue(data);
  function Harness() {
    const [current, setCurrent] = useState(user);
    return (
      <>
        <output data-testid="pins">
          {(current.profile_badges ?? []).map((item) => item.key).join(',') || 'none'}
        </output>
        <ProfileBorderPicker
          user={current}
          onSaved={setCurrent}
          onClose={() => undefined}
          onSetSex={() => undefined}
          initialTab="badges"
          initialBadge={initialBadge}
        />
      </>
    );
  }
  await act(async () => root.render(<Harness />));
}

const dialog = () => document.querySelector<HTMLDialogElement>('dialog.border-picker')!;
const preview = () => dialog().querySelector('.badge-preview')!;
const tile = (name: string) =>
  [...dialog().querySelectorAll<HTMLButtonElement>('.badge-tile')].find(
    (item) => item.querySelector('.border-tile-name')?.textContent === name,
  )!;
const button = (text: string) =>
  [...dialog().querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent === text,
  )!;
const press = (element: Element) =>
  act(async () => element.dispatchEvent(new MouseEvent('click', { bubbles: true })));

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
  root = createToastRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('badge rules', () => {
  it('labels kinds, earned days, runs and goals', () => {
    expect(badgeKindLabel({ kind: 'challenge', days: 7 })).toBe('Challenge · 7 days');
    expect(badgeKindLabel({ kind: 'first' })).toBe('First');
    expect(badgeKindLabel({ kind: 'milestone' })).toBe('Milestone');
    expect(badgeKindLabel({ kind: 'season-pass' })).toBe('Badge');
    expect(badgeEarnedLabel('2026-11-14')).toBe('Earned 14 Nov 2026');
    expect(badgeEarnedLabel(null)).toBeNull();
    expect(challengeRunLabel(running)).toBe('4 days left');
    expect(challengeRunLabel({ ...running, days_left: 1 })).toBe('Last day');
    expect(challengeRunLabel({ ...running, status: 'ended', days_left: 0 })).toBe('Ended 4 Dec');
    expect(badgeGoalLabel(running.goals[0])).toBe('120 / 300 m');
    expect(badgeGoalLabel({ label: 'Distance', current: 12.25, target: 10, unit: 'km' })).toBe(
      '10 / 10 km',
    );
  });

  it('pins up to four badges and unpins any', () => {
    expect(togglePinned([], 'a')).toEqual(['a']);
    expect(togglePinned(['a', 'b'], 'a')).toEqual(['b']);
    expect(togglePinned(['a', 'b', 'c', 'd'], 'e')).toBeNull();
    expect(togglePinned(['a', 'b', 'c', 'd'], 'c')).toEqual(['a', 'b', 'd']);
  });

  it('reads the profile row from the pinned keys, in order and earned only', () => {
    expect(
      pinnedBadges({ ...loaded, pinned: ['first-5k', 'first-half', 'first-pr'] }).map(
        (item) => item.key,
      ),
    ).toEqual(['first-5k', 'first-pr']);
  });
});

describe('ProfileBadge', () => {
  const draw = (key: string, locked = false) =>
    renderToStaticMarkup(<ProfileBadge badge={{ key, kind: 'first' }} locked={locked} />);

  it('trims a badge by how hard it is to earn', () => {
    // Plain, then silver wings, then gold laurels with a glow.
    expect(draw('first-pr')).toContain('data-level="1"');
    expect(draw('first-pr')).not.toMatch(/badge-medal-(wings|laurel|glow)/);
    expect(draw('first-10k')).toContain('data-level="2"');
    expect(draw('first-10k')).toContain('badge-medal-wings');
    expect(draw('first-10k')).not.toContain('badge-medal-laurel');
    expect(draw('first-half')).toContain('data-level="3"');
    expect(draw('first-half')).toContain('badge-medal-laurel');
    expect(draw('first-half')).toContain('badge-medal-glow');
    // Training together steps up with the count: plain, then wings, then laurels.
    expect(draw('trained-together')).toContain('data-level="1"');
    expect(draw('trained-together')).not.toContain('badge-medal-scene');
    expect(draw('trained-together-10')).toContain('badge-medal-wings');
    expect(draw('trained-together-100')).toContain('badge-medal-laurel');
    // So does training with the same friend, from bronze at ten.
    expect(draw('gym-buddies-10')).toContain('data-level="1"');
    expect(draw('gym-buddies-50')).toContain('badge-medal-wings');
    expect(draw('gym-buddies-100')).toContain('badge-medal-laurel');
  });

  it('gives each badge its own scene, and keeps a locked badge in its colours', () => {
    const scene = (key: string) =>
      /<g class="badge-medal-scene"[^>]*>(.*?)<\/g>/.exec(draw(key))?.[1];
    const keys = [
      'first-pr',
      'first-pull-up',
      'bodyweight-bar',
      'first-5k',
      'first-10k',
      'first-half',
      'trained-together-10',
      'gym-buddies-10',
      'one-year-strong',
    ];
    expect(new Set(keys.map(scene)).size).toBe(keys.length);
    expect(keys.map(scene)).not.toContain(undefined);
    // A locked badge is the same drawing, marked for its stylesheet to dim.
    const ids = (markup: string) => markup.replace(/bd[A-Za-z0-9]+(rim|face|clip|glow)/g, '$1');
    const locked = draw('first-half', true);
    expect(locked).toContain('class="badge-medal is-locked"');
    expect(ids(locked).replace(' is-locked', '')).toBe(ids(draw('first-half')));
  });

  it('draws a badge it has never seen as a plain one', () => {
    expect(draw('from-a-newer-server')).toContain('data-level="1"');
    expect(draw('from-a-newer-server')).toContain('badge-medal-rim');
  });
});

describe('ProfileBadgeRow', () => {
  it('shows pinned badges and the Collection button, or nothing to show', () => {
    const pinned = [{ key: 'first-pr', name: 'First PR', kind: 'first' as const }];
    const own = renderToStaticMarkup(<ProfileBadgeRow badges={pinned} onOpen={() => undefined} />);
    expect(own).toContain('aria-label="First PR badge"');
    expect(own).toContain('Collection');
    const closed = renderToStaticMarkup(<ProfileBadgeRow badges={pinned} />);
    expect(closed).not.toContain('Collection');
    expect(closed).toContain('aria-label="First PR badge"');
    expect(renderToStaticMarkup(<ProfileBadgeRow badges={[]} />)).toBe('');
  });

  it('opens a tapped badge larger, with its challenge and the day it was earned', async () => {
    const onOpen = vi.fn();
    const pinned = [
      {
        key: 'first-pr',
        name: 'First PR',
        kind: 'first' as const,
        requirement: 'Set your first personal record',
        earned_on: '2026-04-02',
      },
    ];
    await act(async () => root.render(<ProfileBadgeRow badges={pinned} onOpen={onOpen} />));
    const pin = container.querySelector<HTMLButtonElement>('.profile-badge-pin')!;
    await act(async () => pin.click());

    const card = document.querySelector<HTMLDialogElement>('dialog.badge-info-dialog')!;
    expect(card.open).toBe(true);
    expect(card.querySelector('h2')?.textContent).toBe('First PR');
    expect(card.querySelector('.badge-kind')?.textContent).toBe('First');
    expect(card.querySelector('.badge-info-art')).not.toBeNull();
    expect(card.querySelector('.border-info-requirement')?.textContent).toBe(
      'Set your first personal record',
    );
    expect(card.querySelector('.border-info-unlocked')?.textContent).toBe('Earned 2 Apr 2026');
    // The badge opens its card, not the collection.
    expect(onOpen).not.toHaveBeenCalled();

    await act(async () => card.querySelector<HTMLButtonElement>('.popup-dialog-close')!.click());
    expect(document.querySelector('dialog.badge-info-dialog')).toBeNull();
    // Focus goes back to the badge on the next frame.
    await act(async () => new Promise((resolve) => requestAnimationFrame(() => resolve())));
    expect(document.activeElement).toBe(pin);
  });
});

describe('Badges tab', () => {
  it('groups challenges and firsts and starts on an earned badge', async () => {
    await open();
    const selected = dialog().querySelector('[role="tab"][aria-selected="true"]');
    expect(selected?.textContent).toBe('Badges 2/4');
    expect([...dialog().querySelectorAll('.border-group h3')].map((h) => h.textContent)).toEqual([
      'Challenges',
      'Firsts',
    ]);
    expect(preview().textContent).toContain('First PR');
    expect(preview().textContent).toContain('Earned 2 Apr 2026');
    expect(tile('First Half Marathon').getAttribute('aria-label')).toBe(
      'First Half Marathon, locked',
    );
    // Locked tiles are dimmed and carry a lock, as locked borders do; earned ones don't.
    expect(tile('First Half Marathon').querySelector('.badge-medal.is-locked')).not.toBeNull();
    expect(tile('First Half Marathon').querySelector('.border-tile-badge')).not.toBeNull();
    expect(tile('First PR').querySelector('.is-locked, .border-tile-badge')).toBeNull();
    // The card above shows the selected badge at full strength, as it is earned.
    expect(preview().querySelector('.badge-medal.is-locked')).toBeNull();
  });

  it('lists milestones in their own group, with progress while locked', async () => {
    const together = badge({
      key: 'trained-together-10',
      name: 'Trained Together ×10',
      kind: 'milestone',
      requirement: 'Save 10 workouts you trained together with a friend',
      progress: { label: 'Together', current: 3, target: 10, unit: 'workouts' },
    });
    await open({ ...loaded, badges: [...loaded.badges, together] }, 'trained-together-10');
    expect([...dialog().querySelectorAll('.border-group h3')].map((h) => h.textContent)).toEqual([
      'Challenges',
      'Firsts',
      'Milestones',
    ]);
    expect(preview().textContent).toContain('Milestone');
    // A locked badge's card is dimmed like its tile.
    expect(preview().querySelector('.badge-preview-art.is-locked')).not.toBeNull();
    const bar = preview().querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuetext')).toBe('3 / 10 workouts');
    expect(preview().querySelector('button')).toBeNull();
    const line = tile('Trained Together ×10').querySelector<HTMLElement>(
      '.border-tile-progress > span',
    );
    expect(line?.style.width).toBe('30%');
  });

  it('pins an earned badge and shows it on the profile', async () => {
    await open();
    const saved = { ...loaded, pinned: ['first-pr'] };
    saved.badges = saved.badges.map((item) =>
      item.key === 'first-pr' ? { ...item, pinned: true } : item,
    );
    const pin = vi.spyOn(api, 'pinProfileBadges').mockResolvedValue(saved);
    await press(button('Pin to profile'));
    expect(pin).toHaveBeenCalledWith(['first-pr']);
    expect(toastText()).toBe('Badge pinned');
    expect(document.querySelector('[data-testid="pins"]')?.textContent).toBe('first-pr');
    expect(preview().textContent).toContain('Pinned');
    expect(tile('First PR').getAttribute('aria-label')).toBe('First PR, pinned');
  });

  it('says when four badges are pinned already', async () => {
    const full = {
      pinned: ['a', 'b', 'c', 'd'],
      badges: [...loaded.badges],
    };
    await open(full, 'first-5k');
    const pin = button('4 of 4 pinned');
    expect(pin.disabled).toBe(true);
  });

  it('starts a challenge, shows its countdown and goals, and stops it', async () => {
    await open(loaded, 'long-way-up');
    expect(preview().textContent).toContain('Challenge · 7 days');
    const started = {
      ...loaded,
      badges: loaded.badges.map((item) =>
        item.key === 'long-way-up' ? { ...item, run: running } : item,
      ),
    };
    const start = vi.spyOn(api, 'startChallenge').mockResolvedValue(started);
    await press(button('Start challenge'));
    expect(start).toHaveBeenCalledWith('long-way-up');
    expect(toastText()).toBe('Challenge started');
    expect(preview().textContent).toContain('4 days left');
    const bars = [...preview().querySelectorAll('[role="progressbar"]')];
    expect(bars.map((bar) => bar.getAttribute('aria-valuetext'))).toEqual([
      '120 / 300 m',
      '4.5 / 10 km',
    ]);
    expect(tile('The Long Way Up').querySelector('.border-tile-timer')?.textContent).toBe('4d');

    const stop = vi.spyOn(api, 'stopChallenge').mockResolvedValue(loaded);
    await press(button('Stop challenge'));
    await press(button('Stop'));
    expect(stop).toHaveBeenCalledWith('long-way-up');
    expect(button('Start challenge')).toBeTruthy();
  });

  it('offers a fresh start after a run ended', async () => {
    const ended = {
      ...loaded,
      badges: loaded.badges.map((item) =>
        item.key === 'long-way-up'
          ? { ...item, run: { ...running, status: 'ended' as const, days_left: 0 } }
          : item,
      ),
    };
    await open(ended, 'long-way-up');
    expect(preview().textContent).toContain('Ended 4 Dec');
    expect(preview().querySelector('[role="progressbar"]')).toBeNull();
    expect(button('Start again')).toBeTruthy();
  });
});
