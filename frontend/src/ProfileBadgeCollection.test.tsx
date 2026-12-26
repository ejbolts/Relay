// @vitest-environment jsdom
import { act, useState } from 'react';
import type { Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { api } from './api';
import { challengePace } from './awardPace';
import { refreshCollection, resetCollectionStore } from './collectionStore';
import { LAST_USER_KEY } from './deviceAccount';
import { ProfileBadge } from './ProfileBadge';
import { ProfileBadgeRow } from './ProfileBadgeRow';
import { ProfileBorderPicker } from './ProfileBorderPicker';
import { holdUnits } from './profileBorderLabels';
import {
  badgeEarnedLabel,
  badgeGoalLabel,
  badgeGoalPercent,
  badgeKindLabel,
  badgeSets,
  challengeRunLabel,
  challengeRunShort,
  pinnedBadges,
  pinnedInSet,
  shownBadgeTier,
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

const badge = (fields: Partial<BadgeData> & Pick<BadgeData, 'key' | 'name'>): BadgeData => ({
  kind: 'badge',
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

const climb = (tier: number, metres: number) =>
  badge({
    key: tier === 1 ? 'long-way-up' : `long-way-up-${tier}`,
    name: `The Long Way Up ${['I', 'II', 'III'][tier - 1]}`,
    kind: 'challenge',
    days: 7,
    family: 'long-way-up',
    tier,
    requirement: `Climb ${metres} m on foot`,
  });
const distance = (key: string, name: string, tier: number, earned_on?: string) =>
  badge({ key, name, family: 'distance', tier, earned_on, requirement: `Run ${name}` });

const loaded: ProfileBadges = {
  pinned: [],
  badges: [
    climb(1, 300),
    climb(2, 800),
    climb(3, 2000),
    badge({ key: 'first-pr', name: 'First PR', earned_on: '2026-04-02' }),
    distance('first-5k', 'First 5 km', 1, '2026-03-10'),
    distance('first-10k', 'First 10 km', 2),
    distance('first-half', 'First Half Marathon', 3),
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
  resetCollectionStore();
  // The Collection reads both lists at once; each test sets the lists it needs.
  vi.spyOn(api, 'profileBadges').mockResolvedValue(loaded);
  vi.spyOn(api, 'profileCollection').mockImplementation(async () => {
    const [borders, badges] = await Promise.all([api.profileBorders(), api.profileBadges()]);
    return { borders, badges };
  });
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
    expect(badgeKindLabel({ kind: 'badge' })).toBe('Badge');
    expect(badgeKindLabel({ kind: 'season-pass' })).toBe('Badge');
    expect(badgeEarnedLabel('2026-11-14')).toBe('Earned 14 Nov 2026');
    expect(badgeEarnedLabel(null)).toBeNull();
    expect(challengeRunLabel(running)).toBe('4 days left');
    expect(challengeRunShort(running)).toBe('4d');
    expect(challengeRunLabel({ ...running, status: 'ended', days_left: 0 })).toBe('Ended 4 Dec');
    expect(badgeGoalLabel(running.goals[0])).toBe('120 / 300 m');
    expect(badgeGoalLabel({ label: 'Distance', current: 12.25, target: 10, unit: 'km' })).toBe(
      '10 / 10 km',
    );
  });

  it('counts the last day of a run in hours, then its last hour in minutes', () => {
    const lastDay = { ...running, days_left: 1 };
    // The run ends at midnight after 4 December, on the phone's clock.
    expect(challengeRunLabel(lastDay, new Date(2026, 11, 4, 19, 0))).toBe('5 hours left');
    expect(challengeRunShort(lastDay, new Date(2026, 11, 4, 19, 0))).toBe('5h');
    expect(challengeRunLabel(lastDay, new Date(2026, 11, 4, 22, 59))).toBe('1 hour left');
    expect(challengeRunLabel(lastDay, new Date(2026, 11, 4, 23, 18))).toBe('42 minutes left');
    expect(challengeRunShort(lastDay, new Date(2026, 11, 4, 23, 59, 30))).toBe('1m');
    // A phone a day behind the server never shows more than a day on the last one.
    expect(challengeRunLabel(lastDay, new Date(2026, 11, 3, 12, 0))).toBe('1 day left');
  });

  it('reads a time goal as a time to beat', () => {
    const best = {
      label: 'Best 3 km',
      current: 1294,
      target: 1260,
      unit: '',
      kind: 'time' as const,
    };
    expect(badgeGoalLabel(best)).toBe('21:34 / 21:00');
    expect(badgeGoalPercent(best)).toBe(97.4);
    expect(badgeGoalLabel({ ...best, current: 1200 })).toBe('21:00 / 21:00');
    expect(badgeGoalPercent({ ...best, current: 1200 })).toBe(100);
  });

  it('gathers badge families, easiest tier first, and shows each at its best tier earned', () => {
    const sets = badgeSets([...loaded.badges].reverse());
    expect(sets.map((set) => set.map((item) => item.key))).toEqual([
      ['first-5k', 'first-10k', 'first-half'],
      ['first-pr'],
      ['long-way-up', 'long-way-up-2', 'long-way-up-3'],
    ]);
    expect(shownBadgeTier(sets[0]).key).toBe('first-5k');
    expect(shownBadgeTier(sets[2]).key).toBe('long-way-up');
    expect(pinnedInSet(sets[0], ['first-pr', 'first-10k'])).toBe('first-10k');
    expect(pinnedInSet(sets[2], ['first-pr'])).toBeNull();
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
    renderToStaticMarkup(<ProfileBadge badge={{ key, kind: 'badge' }} locked={locked} />);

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
    expect(draw('trained-together-25')).toContain('badge-medal-wings');
    expect(draw('trained-together-150')).toContain('badge-medal-laurel');
    // So does training with the same friend, from bronze at ten.
    expect(draw('gym-buddies-10')).toContain('data-level="1"');
    expect(draw('gym-buddies-50')).toContain('badge-medal-wings');
    expect(draw('gym-buddies-100')).toContain('badge-medal-laurel');
    // Each challenge's tiers are bronze, silver and gold, from The Long Way Up I in bronze.
    for (const family of ['there-and-back', 'long-way-up']) {
      expect(draw(family)).toContain('data-level="1"');
      expect(draw(`${family}-2`)).toContain('data-level="2"');
      expect(draw(`${family}-3`)).toContain('data-level="3"');
    }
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
      'trained-together-25',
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
    const pinned = [{ key: 'first-pr', name: 'First PR', kind: 'badge' as const }];
    const own = renderToStaticMarkup(<ProfileBadgeRow badges={pinned} onOpen={() => undefined} />);
    expect(own).toContain('aria-label="First PR badge"');
    expect(own).toContain('Collection');
    expect(own.match(/profile-badge-empty/g)).toHaveLength(3);
    const empty = renderToStaticMarkup(<ProfileBadgeRow badges={[]} onOpen={() => undefined} />);
    expect(empty.match(/profile-badge-empty/g)).toHaveLength(4);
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
        kind: 'badge' as const,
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
    expect(card.querySelector('.badge-kind')?.textContent).toBe('Badge');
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
  it('groups challenges and badges, one tile a family, and starts on an earned badge', async () => {
    await open();
    const selected = dialog().querySelector('[role="tab"][aria-selected="true"]');
    expect(selected?.textContent).toBe('Badges 2/7');
    expect([...dialog().querySelectorAll('.border-group h3')].map((h) => h.textContent)).toEqual([
      'Challenges',
      'Badges',
    ]);
    expect(dialog().querySelectorAll('.badge-tile')).toHaveLength(3);
    expect(preview().textContent).toContain('First PR');
    expect(preview().textContent).toContain('Earned 2 Apr 2026');
    // A family's tile shows its best tier earned, with a pip for each tier.
    const runs = tile('First 5 km');
    expect(runs.getAttribute('aria-label')).toBe('First 5 km, earned, 1 of 3 tiers earned');
    expect([...runs.querySelectorAll('.border-tile-pips i')].map((pip) => pip.className)).toEqual([
      'is-earned',
      '',
      '',
    ]);
    expect(tile('The Long Way Up I').getAttribute('aria-label')).toBe(
      'The Long Way Up I, locked, 0 of 3 tiers earned',
    );
    // Locked tiles are dimmed and carry a lock, as locked borders do; earned ones don't.
    expect(tile('The Long Way Up I').querySelector('.badge-medal.is-locked')).not.toBeNull();
    expect(tile('The Long Way Up I').querySelector('.border-tile-badge')).not.toBeNull();
    expect(tile('First PR').querySelector('.is-locked, .border-tile-badge')).toBeNull();
    expect(tile('First PR').querySelector('.border-tile-pips')).toBeNull();
    // The card above shows the selected badge at full strength, as it is earned.
    expect(preview().querySelector('.badge-medal.is-locked')).toBeNull();
  });

  it('shows each tier of a family from the tier buttons', async () => {
    await open(loaded, 'first-5k');
    const tiers = [...preview().querySelectorAll<HTMLButtonElement>('.border-tiers button')];
    expect(tiers.map((item) => item.getAttribute('aria-label'))).toEqual([
      'Tier 1, earned',
      'Tier 2, locked',
      'Tier 3, locked',
    ]);
    expect(tiers[0].getAttribute('aria-pressed')).toBe('true');
    await press(tiers[2]);
    expect(preview().querySelector('strong')?.textContent).toBe('First Half Marathon');
    expect(preview().textContent).toContain(holdUnits('Run First Half Marathon'));
    expect(preview().querySelector('.badge-preview-art.is-locked')).not.toBeNull();
    // The tile still shows the family's best tier earned.
    expect(tile('First 5 km').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the next distance on an earned badge and the selected goal on locked tiers', async () => {
    const data = structuredClone(loaded);
    for (const item of data.badges.filter(
      (item) => item.family === 'distance' && !item.earned_on,
    )) {
      item.progress = {
        label: 'Best session',
        current: 7.5,
        target: item.tier === 2 ? 10 : 21.1,
        unit: 'km',
      };
    }
    await open(data, 'first-5k');
    expect(preview().textContent).toContain('Next · First 10 km');
    expect(preview().textContent).toContain('7.5 / 10 km');
    expect(
      tile('First 5 km').querySelector<HTMLElement>('.border-tile-progress > span')?.style.width,
    ).toBe('75%');
    await press(preview().querySelectorAll<HTMLButtonElement>('.border-tiers button')[2]);
    expect(preview().textContent).toContain('7.5 / 21.1 km');
  });

  it('shows how far a counted badge is while locked', async () => {
    const buddies = badge({
      key: 'gym-buddies-10',
      name: 'Gym Buddies ×10',
      family: 'gym-buddies',
      tier: 1,
      requirement: 'Save 10 workouts you trained together with the same friend',
      progress: { label: 'Same friend', current: 3, target: 10, unit: 'workouts' },
    });
    await open({ ...loaded, badges: [...loaded.badges, buddies] }, 'gym-buddies-10');
    expect(preview().textContent).toContain('Badge');
    // A locked badge's card is dimmed like its tile.
    expect(preview().querySelector('.badge-preview-art.is-locked')).not.toBeNull();
    const bar = preview().querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuetext')).toBe('3 / 10 workouts');
    expect(preview().querySelector('.border-preview-actions, .border-wear')).toBeNull();
    const line = tile('Gym Buddies ×10').querySelector<HTMLElement>('.border-tile-progress > span');
    expect(line?.style.width).toBe('30%');
  });

  it('pins a family and shows it on the profile', async () => {
    await open(loaded, 'first-5k');
    const saved = { ...loaded, pinned: ['first-5k'] };
    saved.badges = saved.badges.map((item) =>
      item.key === 'first-5k' ? { ...item, pinned: true } : item,
    );
    const pin = vi.spyOn(api, 'pinProfileBadges').mockResolvedValue(saved);
    await press(button('Pin to profile'));
    expect(pin).toHaveBeenCalledWith(['first-5k']);
    expect(toastText()).toBe('Badge pinned');
    expect(document.querySelector('[data-testid="pins"]')?.textContent).toBe('first-5k');
    expect(preview().textContent).toContain('Pinned');
    expect(tile('First 5 km').getAttribute('aria-label')).toBe(
      'First 5 km, pinned, 1 of 3 tiers earned',
    );
    expect(tile('First 5 km').querySelector('.badge-tile-pin')).not.toBeNull();

    const unpin = vi.spyOn(api, 'pinProfileBadges').mockResolvedValue(loaded);
    await press(button('Unpin'));
    expect(unpin).toHaveBeenLastCalledWith([]);
    expect(toastText()).toBe('Badge unpinned');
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

  it('starts a challenge for every tier, shows its countdown and goals, and stops it', async () => {
    await open(loaded, 'long-way-up');
    expect(preview().textContent).toContain('Challenge · 7 days');
    const started = {
      ...loaded,
      badges: loaded.badges.map((item) =>
        item.family === 'long-way-up' ? { ...item, run: running } : item,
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
    expect(tile('The Long Way Up I').querySelector('.border-tile-timer')?.textContent).toBe('4d');
    // Every tier's card shows the same run, with its own goals.
    const tiers = [...preview().querySelectorAll<HTMLButtonElement>('.border-tiers button')];
    await press(tiers[1]);
    expect(preview().textContent).toContain('4 days left');
    expect(button('Stop challenge')).toBeTruthy();

    const stop = vi.spyOn(api, 'stopChallenge').mockResolvedValue(loaded);
    await press(button('Stop challenge'));
    await press(button('Stop'));
    expect(stop).toHaveBeenCalledWith('long-way-up-2');
    expect(button('Start challenge')).toBeTruthy();
  });

  it('lets a run that reached a tier run to its end, without Stop', async () => {
    const reached = { ...running, tiers_reached: 1 };
    const data = {
      ...loaded,
      badges: loaded.badges.map((item) =>
        item.key === 'long-way-up'
          ? { ...item, earned_on: '2026-11-29' }
          : item.family === 'long-way-up'
            ? { ...item, run: reached }
            : item,
      ),
    };
    await open(data, 'long-way-up-2');
    expect(preview().textContent).toContain('4 days left');
    expect(
      [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent === 'Stop challenge',
      ),
    ).toBeUndefined();
    expect(
      [...dialog().querySelectorAll('button')].find(
        (item) => item.textContent === 'Start challenge',
      ),
    ).toBeUndefined();
  });

  it('counts hours on the last day of a run', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 4, 19, 0));
    try {
      const lastDay = { ...running, days_left: 1 };
      const started = {
        ...loaded,
        badges: loaded.badges.map((item) =>
          item.family === 'long-way-up' ? { ...item, run: lastDay } : item,
        ),
      };
      await open(started, 'long-way-up');
      expect(preview().textContent).toContain('5 hours left');
      expect(tile('The Long Way Up I').querySelector('.border-tile-timer')?.textContent).toBe('5h');
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers a fresh start after a run ended', async () => {
    const ended = {
      ...loaded,
      badges: loaded.badges.map((item) =>
        item.family === 'long-way-up'
          ? { ...item, run: { ...running, status: 'ended' as const, days_left: 0 } }
          : item,
      ),
    };
    await open(ended, 'long-way-up');
    expect(preview().textContent).toContain('Ended 4 Dec');
    expect(preview().querySelector('[role="progressbar"]')).toBeNull();
    expect(button('Start again')).toBeTruthy();
  });

  it('counts the pinned badges in four slots, and opens a pinned one from its slot', async () => {
    await open(loaded, 'first-5k');
    const pins = () => dialog().querySelector('.badge-pins')!;
    expect(pins().getAttribute('aria-label')).toBe('Pinned badges, 0/4');
    expect(pins().querySelector('.badge-pins-label')?.textContent).toBe('Pinned 0/4');
    expect(pins().querySelectorAll('li')).toHaveLength(4);
    expect(pins().querySelectorAll('.badge-pins-empty')).toHaveLength(4);

    const saved = { ...loaded, pinned: ['first-5k'] };
    vi.spyOn(api, 'pinProfileBadges').mockResolvedValue(saved);
    await press(button('Pin to profile'));
    expect(pins().querySelector('.badge-pins-label')?.textContent).toBe('Pinned 1/4');
    expect(pins().querySelectorAll('.badge-pins-empty')).toHaveLength(3);

    await press(tile('First PR'));
    await press(pins().querySelector('button[aria-label="First 5 km"]')!);
    expect(preview().querySelector('.border-preview-name strong')?.textContent).toBe('First 5 km');
  });

  describe('a run falling short', () => {
    const started = {
      ...loaded,
      badges: loaded.badges.map((item) =>
        item.family === 'long-way-up' ? { ...item, run: running } : item,
      ),
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 1, 12, 0));
    });
    afterEach(() => vi.useRealTimers());

    it("shows each goal's pace and offers a restart once", async () => {
      await open(started, 'long-way-up');
      const paces = running.goals.map((goal) => challengePace(running, goal, '2026-12-01'));
      const notes = [...preview().querySelectorAll('.badge-goal .award-pace')];
      expect(notes.map((note) => note.querySelector('.award-pace-chip')?.textContent)).toEqual(
        paces.map((pace) => pace?.label),
      );
      expect(paces[0]?.status).toBe('behind');
      expect(notes[0].classList.contains('is-behind')).toBe(true);
      // The restart line shows once for the run, not under each goal.
      const restarts = [...preview().querySelectorAll('.award-pace-restart')];
      expect(restarts.map((line) => line.textContent)).toEqual(['Start again for a full 7 days']);
      expect(button('Restart challenge')).toBeTruthy();
      expect(button('Stop challenge')).toBeTruthy();
    });

    it('restarts the run after confirming, and says so', async () => {
      await open(started, 'long-way-up');
      const fresh = {
        ...loaded,
        badges: loaded.badges.map((item) =>
          item.family === 'long-way-up'
            ? {
                ...item,
                run: {
                  ...running,
                  started_on: '2026-12-01',
                  ends_on: '2026-12-07',
                  days_left: 7,
                  goals: running.goals.map((goal) => ({ ...goal, current: 0 })),
                },
              }
            : item,
        ),
      };
      const order: string[] = [];
      vi.spyOn(api, 'stopChallenge').mockImplementation(async (key) => {
        order.push(`stop ${key}`);
        return loaded;
      });
      vi.spyOn(api, 'startChallenge').mockImplementation(async (key) => {
        order.push(`start ${key}`);
        return fresh;
      });
      await press(button('Restart challenge'));
      // Only the confirm step shows while it asks.
      expect(
        [...dialog().querySelectorAll('button')].find(
          (item) => item.textContent === 'Stop challenge',
        ),
      ).toBeUndefined();
      await press(button('Restart'));
      expect(order).toEqual(['stop long-way-up', 'start long-way-up']);
      expect(toastText()).toBe('Challenge restarted');
      expect(preview().textContent).toContain('7 days left');
      expect(
        [...dialog().querySelectorAll('button')].find(
          (item) => item.textContent === 'Restart challenge',
        ),
      ).toBeUndefined();
    });

    it('shows Stop challenge again when a refresh takes the restart away', async () => {
      // Refreshes reach an open Collection for a signed-in account.
      localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: user.id, display_name: 'Sample' }));
      onTestFinished(() => localStorage.removeItem(LAST_USER_KEY));
      await open(started, 'long-way-up');
      await press(button('Restart challenge'));
      expect(button('Stop challenge')).toBeUndefined();
      // Training synced meanwhile puts the run back on track, so there's no restart to confirm.
      const onTrack = {
        ...loaded,
        badges: loaded.badges.map((item) =>
          item.family === 'long-way-up'
            ? {
                ...item,
                run: {
                  ...running,
                  goals: running.goals.map((goal) => ({ ...goal, current: goal.target * 0.9 })),
                },
              }
            : item,
        ),
      };
      vi.spyOn(api, 'profileBadges').mockResolvedValue(onTrack);
      await act(async () => {
        await refreshCollection();
      });
      expect(button('Restart challenge')).toBeUndefined();
      expect(button('Stop challenge')).toBeTruthy();
    });

    it('shows the run stopped when the new run fails to start', async () => {
      await open(started, 'long-way-up');
      vi.spyOn(api, 'stopChallenge').mockResolvedValue(loaded);
      vi.spyOn(api, 'startChallenge').mockRejectedValue(new Error('Could not start'));
      await press(button('Restart challenge'));
      await press(button('Restart'));
      expect(preview().querySelector('[role=alert]')?.textContent).toBe(
        "The run stopped, but a new one didn't start. Could not start",
      );
      expect(button('Start challenge')).toBeTruthy();
    });
  });
});
