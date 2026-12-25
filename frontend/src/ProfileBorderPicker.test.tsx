// @vitest-environment jsdom
import { act, useState } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { api } from './api';
import { borderPace } from './awardPace';
import { cachedCollection, refreshCollection, resetCollectionStore } from './collectionStore';
import { LAST_USER_KEY } from './deviceAccount';
import { replaceOfflineBackend, type OfflineBackend } from './offlineStore';
import { ProfileBorderPicker } from './ProfileBorderPicker';
import { createToastRoot, toastText } from './toastTestUtils';
import {
  borderProgressLabel,
  borderProgressPercent,
  borderSets,
  borderTimeBadge,
  borderTimeLabel,
  shownTier,
  tileName,
} from './profileBorderProgress';
import type {
  ProfileBadges,
  ProfileBorder,
  ProfileBorders,
  ProfileCollection,
  User,
} from './types';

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
  unlocked: false,
  progress: { current: 2, target: 5, unit: 'workouts' },
  needs_sex: false,
  ...fields,
});

const borders: ProfileBorders = {
  selected: null,
  sex: null,
  borders: [
    border({ key: 'first-steps', name: 'First Steps', unlocked: true }),
    border({
      key: 'centurion',
      name: 'Centurion',
      rarity: 'epic',
      requirement: 'Log 100 workouts',
      progress: { current: 29, target: 100, unit: 'workouts' },
    }),
    border({
      key: 'bench-club',
      name: 'Bench Club',
      group: 'Strength',
      rarity: 'epic',
      requirement: 'Bench press 100 kg (men) or 50 kg (women)',
      progress: null,
      needs_sex: true,
    }),
  ],
};

const badges: ProfileBadges = {
  pinned: [],
  badges: [
    {
      key: 'first-5k',
      name: 'First 5 km',
      kind: 'badge',
      requirement: 'Run or walk 5 km in one session',
      earned_on: '2026-03-10',
      pinned: false,
    },
    {
      key: 'long-way-up',
      name: 'The Long Way Up',
      kind: 'challenge',
      requirement: 'Climb 300 m and cover 10 km on foot',
      days: 7,
      pinned: false,
    },
  ],
};

let root: Root;
let container: HTMLDivElement;
let closed: Mock<() => void>;
let setSex: Mock<() => void>;

async function open(loaded: ProfileBorders | Promise<ProfileBorders> = borders) {
  vi.spyOn(api, 'profileBorders').mockImplementation(async () => loaded);
  vi.spyOn(api, 'profileBadges').mockResolvedValue(badges);
  function Harness() {
    const [current, setCurrent] = useState(user);
    return (
      <>
        <output data-testid="worn">{current.profile_border ?? 'none'}</output>
        <ProfileBorderPicker
          user={current}
          onSaved={setCurrent}
          onClose={closed}
          onSetSex={setSex}
        />
      </>
    );
  }
  await act(async () => root.render(<Harness />));
}

const dialog = () => document.querySelector<HTMLDialogElement>('dialog.border-picker')!;
const tile = (name: string) =>
  [...dialog().querySelectorAll<HTMLButtonElement>('.border-tile')].find(
    (item) => item.querySelector('.border-tile-name')?.textContent === tileName(name),
  )!;
const preview = () => dialog().querySelector('.border-preview-copy')!;
/** The requirement as it reads: its numbers are held to their units by no-break spaces. */
const requirement = () =>
  preview().querySelector('.border-preview-requirement')!.textContent!.replaceAll('\u00a0', ' ');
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
  closed = vi.fn<() => void>();
  setSex = vi.fn<() => void>();
  container = document.createElement('div');
  document.body.append(container);
  root = createToastRoot(container);
  resetCollectionStore();
  // The Collection reads both lists at once; each test sets the lists it needs.
  vi.spyOn(api, 'profileBadges').mockResolvedValue(badges);
  vi.spyOn(api, 'profileCollection').mockImplementation(async () => {
    const [borders, badges] = await Promise.all([api.profileBorders(), api.profileBadges()]);
    return { borders, badges };
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('borderProgressLabel', () => {
  it('shows how far the account is, never past the target', () => {
    expect(borderProgressLabel({ current: 29, target: 100, unit: 'workouts' })).toBe(
      '29 / 100 workouts',
    );
    expect(borderProgressLabel({ current: 1544.5, target: 8849, unit: 'm' })).toBe(
      '1,544.5 / 8,849 m',
    );
    expect(borderProgressLabel({ current: 130, target: 100, unit: 'km' })).toBe('100 / 100 km');
    expect(borderProgressLabel({ current: 3.2, target: 3.75, unit: '× body weight' })).toBe(
      '3.2 / 3.75 × body weight',
    );
  });

  it('reads a time in minutes and seconds, where less is better', () => {
    const time = (current: number) => ({ current, target: 1320, unit: '', kind: 'time' as const });
    expect(borderProgressLabel(time(1500))).toBe('25:00 / 22:00');
    expect(borderProgressLabel(time(1185))).toBe('22:00 / 22:00');
    expect(borderProgressLabel(time(0))).toBe('– / 22:00');
    expect(borderProgressPercent(time(1500))).toBe(88);
    expect(borderProgressPercent(time(1100))).toBe(100);
    expect(borderProgressPercent(time(0))).toBe(0);
  });

  it('fills the bar by a clean percentage', () => {
    expect(borderProgressPercent({ current: 29, target: 100, unit: 'workouts' })).toBe(29);
    expect(borderProgressPercent({ current: 1, target: 3, unit: 'PRs' })).toBe(33.3);
    expect(borderProgressPercent({ current: 500, target: 100, unit: 'km' })).toBe(100);
  });
});

describe('tileName', () => {
  it('holds a tier to the word before it and leaves other names alone', () => {
    expect(tileName('Bench Club III')).toBe('Bench Club\u00a0III');
    expect(tileName('Living Legend')).toBe('Living Legend');
    expect(tileName('Christmas 2026')).toBe('Christmas 2026');
  });

  it('lets Cardiomaniac break in two, so its numeral never stands alone', () => {
    expect(tileName('Cardiomaniac III')).toBe('Cardio\u00admaniac\u00a0III');
  });
});

describe('ProfileBorderPicker', () => {
  it('lists every border by group and starts on the first one earned', async () => {
    await open();
    // One of three borders and one of two badges.
    expect(dialog().querySelector('.section-kicker')?.textContent).toBe('2 of 5 collected');
    expect([...dialog().querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).toEqual([
      'Borders 1/3',
      'Badges 1/2',
    ]);
    expect([...dialog().querySelectorAll('.border-group h3')].map((h) => h.textContent)).toEqual([
      'Consistency',
      'Strength',
    ]);
    expect(tile('First Steps').getAttribute('aria-pressed')).toBe('true');
    expect(tile('First Steps').getAttribute('aria-label')).toBe('First Steps, unlocked');
    expect(tile('Centurion').getAttribute('aria-label')).toBe('Centurion, locked');
    expect(tile('Centurion').querySelector('.profile-border-art')).not.toBeNull();
    expect(requirement()).toBe('Log 5 workouts');
    expect(preview().querySelector('.border-wear')?.textContent).toBe('Wear border');
    // An earned border is previewed at full strength.
    expect(dialog().querySelector('.border-preview-avatar.is-locked')).toBeNull();
  });

  it('shows progress for a locked border instead of a way to wear it', async () => {
    await open();
    await press(tile('Centurion'));
    expect(requirement()).toBe('Log 100 workouts');
    expect(preview().querySelector('.border-wear')).toBeNull();
    const bar = preview().querySelector('[role=progressbar]')!;
    expect(bar.getAttribute('aria-valuetext')).toBe('29 / 100 workouts');
    expect(bar.querySelector('span')?.style.width).toBe('29%');
    // The preview draws the locked border, dimmed like its tile.
    expect(
      dialog().querySelector('.border-preview-avatar.is-locked .profile-border-art'),
    ).not.toBeNull();
  });

  it('wears an earned border, confirms it and can take it off again', async () => {
    const choose = vi
      .spyOn(api, 'chooseProfileBorder')
      .mockImplementation(async (key) => ({ ...user, profile_border: key }));
    await open();
    await press(preview().querySelector('.border-wear')!);
    expect(choose).toHaveBeenCalledWith('first-steps');
    expect(container.querySelector('[data-testid=worn]')?.textContent).toBe('first-steps');
    expect(preview().querySelector('.border-wearing')?.textContent).toBe('Wearing');
    expect(tile('First Steps').getAttribute('aria-label')).toBe('First Steps, wearing');
    expect(toastText()).toBe('Border updated');

    await press(
      [...preview().querySelectorAll('button')].find((item) => item.textContent === 'Take off')!,
    );
    expect(choose).toHaveBeenLastCalledWith(null);
    expect(container.querySelector('[data-testid=worn]')?.textContent).toBe('none');
    expect(preview().querySelector('.border-wear')).not.toBeNull();
  });

  it('keeps the border off and explains a refused choice', async () => {
    vi.spyOn(api, 'chooseProfileBorder').mockRejectedValue(new Error('offline'));
    await open();
    await press(preview().querySelector('.border-wear')!);
    expect(preview().querySelector('[role=alert]')).not.toBeNull();
    expect(container.querySelector('[data-testid=worn]')?.textContent).toBe('none');
    expect(preview().querySelector('.border-wear')).not.toBeNull();
  });

  it('sends a strength border without a sex to the profile editor', async () => {
    await open();
    await press(tile('Bench Club'));
    expect(requirement()).toBe('Bench press 100 kg (men) or 50 kg (women)');
    expect(preview().querySelector('[role=progressbar]')).toBeNull();
    await press(
      [...preview().querySelectorAll('button')].find(
        (item) => item.textContent === 'Choose a standard',
      )!,
    );
    expect(setSex).toHaveBeenCalledOnce();
  });

  it('says once, above the strength tiles, that they wait on a standard', async () => {
    await open();
    const choices = [...dialog().querySelectorAll('.border-group-choice')];
    expect(choices.map((item) => item.closest('section')?.getAttribute('aria-label'))).toEqual([
      'Strength',
    ]);
    await press(choices[0]);
    expect(setSex).toHaveBeenCalledOnce();
  });

  it('starts a new account on First Steps, not on an event it can miss', async () => {
    await open({
      selected: null,
      sex: null,
      borders: [
        border({
          key: 'christmas-2026',
          name: 'Christmas 2026',
          group: 'Events',
          progress: { current: 0, target: 12, unit: 'days' },
          kind: 'event',
          status: 'active',
          starts_on: '2026-12-01',
          ends_on: '2026-12-31',
          days_left: 8,
        }),
        border({
          key: 'first-steps',
          name: 'First Steps',
          family: 'workouts',
          tier: 1,
          progress: { current: 0, target: 5, unit: 'workouts' },
        }),
      ],
    });
    expect(preview().querySelector('.border-preview-name strong')?.textContent).toBe('First Steps');
    expect(preview().textContent).toContain('0 / 5 workouts');
    expect(dialog().textContent).not.toContain('Out of reach');
  });

  it('opens at the border it is asked for instead of the worn one', async () => {
    vi.spyOn(api, 'profileBorders').mockResolvedValue({ ...borders, selected: 'first-steps' });
    await act(async () =>
      root.render(
        <ProfileBorderPicker
          user={{ ...user, profile_border: 'first-steps' }}
          onSaved={() => {}}
          onClose={closed}
          onSetSex={setSex}
          initialBorder="centurion"
        />,
      ),
    );
    expect(preview().querySelector('.border-preview-name strong')?.textContent).toBe('Centurion');
  });

  it('opens on the border already worn', async () => {
    vi.spyOn(api, 'profileBorders').mockResolvedValue({ ...borders, selected: 'first-steps' });
    await act(async () =>
      root.render(
        <ProfileBorderPicker
          user={{ ...user, profile_border: 'first-steps' }}
          onSaved={() => {}}
          onClose={closed}
          onSetSex={setSex}
        />,
      ),
    );
    expect(preview().querySelector('.border-wearing')).not.toBeNull();
    expect(tile('First Steps').querySelector('.border-tile-badge.is-worn')).not.toBeNull();
  });

  it('opens on the border it is asked to open at, not the one worn', async () => {
    vi.spyOn(api, 'profileBorders').mockResolvedValue({ ...borders, selected: 'first-steps' });
    await act(async () =>
      root.render(
        <ProfileBorderPicker
          user={{ ...user, profile_border: 'first-steps' }}
          onSaved={() => {}}
          onClose={closed}
          onSetSex={setSex}
          initialBorder="centurion"
        />,
      ),
    );
    expect(preview().querySelector('strong')?.textContent).toBe('Centurion');
  });

  it('offers a retry when the borders cannot be loaded', async () => {
    const load = vi.spyOn(api, 'profileBorders').mockRejectedValueOnce(new Error('offline'));
    await act(async () =>
      root.render(
        <ProfileBorderPicker user={user} onSaved={() => {}} onClose={closed} onSetSex={setSex} />,
      ),
    );
    expect(dialog().querySelector('[role=alert]')).not.toBeNull();
    load.mockResolvedValue(borders);
    await press(
      [...dialog().querySelectorAll('button')].find((item) => item.textContent === 'Try again')!,
    );
    expect(tile('First Steps')).toBeDefined();
  });
});

const deadlift = (tier: number, unlocked: boolean) =>
  border({
    key: `deadlift-club-${tier}`,
    name: `Deadlift Club ${['I', 'II', 'III'][tier - 1]}`,
    group: 'Strength',
    requirement: `Deadlift ${[140, 180, 220][tier - 1]} kg`,
    unlocked,
    progress: { current: 185, target: [140, 180, 220][tier - 1], unit: 'kg' },
    family: 'deadlift',
    tier,
  });

const tiered: ProfileBorders = {
  selected: null,
  sex: 'male',
  // Listed out of order to show the picker sorts tiers itself.
  borders: [deadlift(3, false), deadlift(1, true), deadlift(2, true)],
};

describe('tiered borders', () => {
  it('groups a family into one set, easiest first, and shows its best earned tier', () => {
    const [[group, [set]]] = borderSets(tiered.borders);
    expect(group).toBe('Strength');
    expect(set.map((item) => item.tier)).toEqual([1, 2, 3]);
    expect(shownTier(set, null).key).toBe('deadlift-club-2');
    expect(shownTier(set, 'deadlift-club-1').key).toBe('deadlift-club-1');
    expect(shownTier([deadlift(1, false), deadlift(2, false)], null).key).toBe('deadlift-club-1');
  });

  it('shows one tile per family with a pip for each tier earned', async () => {
    await open(tiered);
    const tiles = dialog().querySelectorAll('.border-tile');
    expect(tiles).toHaveLength(1);
    const family = tile('Deadlift Club II');
    expect(family.getAttribute('aria-label')).toBe(
      'Deadlift Club II, unlocked, 2 of 3 tiers earned',
    );
    expect(family.querySelectorAll('.border-tile-pips > i.is-earned')).toHaveLength(2);
    expect(family.querySelectorAll('.border-tile-pips > i')).toHaveLength(3);
    expect(family.querySelector('[data-border="deadlift-club-2"]')).not.toBeNull();
  });

  it('numbers a family of six and draws its newest tiers', async () => {
    const names = [
      ['first-steps', 'First Steps'],
      ['regular', 'Regular'],
      ['centurion', 'Centurion'],
      ['veteran', 'Veteran'],
      ['old-guard', 'Old Guard'],
      ['living-legend', 'Living Legend'],
    ];
    await open({
      ...tiered,
      borders: names.map(([key, name], index) =>
        border({ key, name, family: 'workouts', tier: index + 1, unlocked: index < 5 }),
      ),
    });
    const tiers = [...preview().querySelectorAll<HTMLButtonElement>('.border-tiers button')];
    expect(tiers.map((item) => item.textContent)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI']);

    for (const [index, key] of ['old-guard', 'living-legend'].entries()) {
      await press(tiers[index + 4]);
      const art = dialog().querySelector(`.border-preview-avatar [data-border="${key}"]`);
      expect(art?.querySelector('text')?.textContent).toBe(['V', 'VI'][index]);
    }
  });

  it('steps through a family from the preview, with progress towards a locked tier', async () => {
    await open(tiered);
    const tierButtons = () => [
      ...preview().querySelectorAll<HTMLButtonElement>('.border-tiers button'),
    ];
    expect(tierButtons().map((item) => item.getAttribute('aria-label'))).toEqual([
      'Tier 1, unlocked',
      'Tier 2, unlocked',
      'Tier 3, locked',
    ]);
    expect(tierButtons()[1].getAttribute('aria-pressed')).toBe('true');
    expect(preview().querySelector('.border-wear')).not.toBeNull();
    // An earned level names the one after it.
    expect(
      [...preview().querySelectorAll('.border-next-level small')].map((line) => line.textContent),
    ).toEqual(['Next: Deadlift Club III', '185 / 220 kg']);

    await press(tierButtons()[2]);
    expect(preview().textContent).toContain('Deadlift Club III');
    expect(requirement()).toBe('Deadlift 220 kg');
    expect(preview().querySelector('[role=progressbar]')?.getAttribute('aria-valuetext')).toBe(
      '185 / 220 kg',
    );
    expect(preview().querySelector('.border-wear')).toBeNull();
    expect(preview().querySelector('.border-next-level')).toBeNull();
    expect(tile('Deadlift Club II').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('limited editions', () => {
  const christmas = border({
    key: 'christmas-2026',
    name: 'Christmas 2026',
    group: 'Events',
    rarity: 'common',
    requirement: 'Train on 12 days in December 2026',
    progress: { current: 0, target: 12, unit: 'days' },
    kind: 'event',
    status: 'upcoming',
    starts_on: '2026-12-01',
    ends_on: '2026-12-31',
    days_left: 12,
  });
  const limited: ProfileBorders = {
    selected: null,
    sex: 'male',
    borders: [...borders.borders, christmas],
  };

  it('says how long a border is open, or how soon it opens', () => {
    expect(borderTimeLabel({ ...christmas, status: 'active', days_left: 12 })).toBe('12 days left');
    // On the last day it counts hours, then minutes in the last hour.
    const lastDay = { ...christmas, days_left: 1, status: 'active' as const };
    expect(borderTimeLabel(lastDay, new Date(2026, 11, 31, 19, 0))).toBe('5 hours left');
    expect(borderTimeLabel(lastDay, new Date(2026, 11, 31, 23, 20))).toBe('40 minutes left');
    expect(borderTimeBadge(lastDay, new Date(2026, 11, 31, 19, 0))).toBe('5h');
    expect(borderTimeLabel(christmas)).toBe('Starts in 12 days');
    expect(borderTimeLabel({ ...christmas, days_left: 1 })).toBe('Starts tomorrow');
    expect(borderTimeLabel({ ...christmas, status: 'ended', days_left: null })).toBe('Event over');
    expect(borderTimeLabel(border({ key: 'regular', name: 'Regular' }))).toBeNull();
    expect(borderTimeBadge({ ...christmas, status: 'active', days_left: 12 })).toBe('12d');
    expect(borderTimeBadge(christmas)).toBe('Soon');
    // Earned, it stays: nothing is running out.
    const earned = { ...christmas, status: 'active' as const, days_left: 9, unlocked: true };
    expect(borderTimeLabel(earned)).toBeNull();
    expect(borderTimeBadge(earned)).toBeNull();
  });

  it('badges a coming event and shows its countdown in the preview', async () => {
    await open(limited);
    expect(dialog().querySelector('[aria-label=Events] h3')?.textContent).toBe('Events');
    expect(tile('Christmas 2026').querySelector('.border-tile-timer')?.textContent).toBe('Soon');

    await press(tile('Christmas 2026'));
    expect(preview().querySelector('.border-preview-timer')?.textContent).toBe('Starts in 12 days');
    expect(preview().querySelector('.border-wear')).toBeNull();
  });

  it('labels mythic borders', async () => {
    await open({
      ...borders,
      borders: [
        border({ key: 'bench-club-5', name: 'Bench Club V', rarity: 'mythic', unlocked: true }),
      ],
    });
    expect(preview().querySelector('.border-rarity.mythic')?.textContent).toBe('Mythic');
  });
});

class MemoryBackend implements OfflineBackend {
  values = new Map<string, unknown>();
  async get(key: string) {
    return this.values.get(key);
  }
  async put(key: string, value: unknown) {
    this.values.set(key, value);
  }
  async delete(keys: string[]) {
    for (const key of keys) this.values.delete(key);
  }
  async clear() {
    this.values.clear();
  }
}

describe('the copy kept on the device', () => {
  const render = () =>
    act(async () =>
      root.render(
        <ProfileBorderPicker user={user} onSaved={() => {}} onClose={closed} onSetSex={setSex} />,
      ),
    );
  const earnedCenturion: ProfileBorders = {
    ...borders,
    borders: borders.borders.map((item) =>
      item.key === 'centurion' ? { ...item, unlocked: true, progress: null } : item,
    ),
  };

  beforeEach(async () => {
    replaceOfflineBackend(new MemoryBackend());
    localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: 'sample', display_name: 'Sample' }));
    // A read made earlier, by the background prefetch or an earlier opening.
    vi.spyOn(api, 'profileCollection').mockResolvedValueOnce({ borders, badges });
    await refreshCollection();
  });

  afterEach(() => localStorage.clear());

  it('opens on the copy at once and swaps in the fresh read', async () => {
    let answer: (value: ProfileCollection) => void = () => undefined;
    vi.spyOn(api, 'profileCollection').mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    await render();
    expect(dialog().textContent).not.toContain('Loading borders…');
    expect(tile('Centurion').classList.contains('is-locked')).toBe(true);

    await act(async () => answer({ borders: earnedCenturion, badges }));
    expect(tile('Centurion').classList.contains('is-locked')).toBe(false);
    expect(cachedCollection()?.borders).toEqual(earnedCenturion);
  });

  it('keeps the copy, without an error, when the refresh fails', async () => {
    vi.spyOn(api, 'profileCollection').mockRejectedValue(new TypeError('offline'));
    await render();
    expect(tile('First Steps')).toBeDefined();
    expect(dialog().querySelector('[role=alert]')).toBeNull();
  });

  it('keeps a worn border in the copy', async () => {
    vi.spyOn(api, 'profileCollection').mockResolvedValue({ borders, badges });
    vi.spyOn(api, 'chooseProfileBorder').mockResolvedValue({
      ...user,
      profile_border: 'first-steps',
    });
    await render();
    await press(tile('First Steps'));
    await press(preview().querySelector('.border-wear')!);
    expect(cachedCollection()?.borders.selected).toBe('first-steps');
  });
});

describe('pace on a time-limited border', () => {
  const everest = border({
    key: 'everest',
    name: 'Everest',
    group: 'Climbing',
    rarity: 'legendary',
    requirement: 'Climb 8,849 m within 45 days',
    progress: { current: 3120, target: 8849, unit: 'm' },
    attempt: {
      kind: 'rolling',
      days: 45,
      starts_on: '2026-10-29',
      ends_on: '2026-12-12',
      current: 3120,
      entries: [
        ['2026-11-14', 420],
        ['2026-12-01', 1310],
        ['2026-12-10', 1390],
      ],
    },
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 12, 12, 0));
  });
  afterEach(() => vi.useRealTimers());

  it('shows whether a locked timed border is on track, under its bar', async () => {
    const pace = borderPace(everest, '2026-12-12')!;
    expect(pace).not.toBeNull();
    await open({ ...borders, borders: [...borders.borders, everest] });
    await press(tile('Everest'));
    const note = preview().querySelector('.award-pace')!;
    expect(note.classList.contains(`is-${pace.status}`)).toBe(true);
    expect(note.querySelector('.award-pace-chip')?.textContent).toBe(pace.label);
    expect(note.textContent).toContain(pace.detail);
    expect(note.querySelector('.award-pace-restart')?.textContent ?? null).toBe(pace.restart);
  });

  it('shows no pace on a border without a time limit', async () => {
    await open();
    await press(tile('Centurion'));
    expect(preview().querySelector('[role=progressbar]')).not.toBeNull();
    expect(preview().querySelector('.award-pace')).toBeNull();
  });
});
