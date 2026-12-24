// @vitest-environment jsdom
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { alsoUnlockedLabel, celebrationQueue, type CelebrationGrade } from './profileUnlocks';
import { ToastProvider } from './Toast';
import type { ProfileUnlock, User } from './types';
import { UserContext, type UserSession } from './userContext';
import { UnlockCelebrations, UnlockSpotlight } from './UnlockSpotlight';

const border = (fields: Partial<ProfileUnlock> & Pick<ProfileUnlock, 'key' | 'name'>) =>
  ({
    kind: 'border',
    requirement: 'Do the thing',
    unlocked_on: '2026-12-01',
    rarity: 'common',
    family: null,
    tier: null,
    ...fields,
  }) as ProfileUnlock;

const badge = (fields: Partial<ProfileUnlock> & Pick<ProfileUnlock, 'key' | 'name'>) =>
  ({
    kind: 'badge',
    requirement: 'Earn it',
    unlocked_on: '2026-12-01',
    badge_kind: 'badge',
    ...fields,
  }) as ProfileUnlock;

const bench = (tier: number, rarity: ProfileUnlock['rarity']) =>
  border({
    key: `bench-club-${tier}`,
    name: `Bench Club ${['I', 'II', 'III', 'IV', 'V'][tier - 1]}`,
    family: 'bench',
    tier,
    rarity,
    requirement: `Bench press ${tier * 40} kg`,
  });

const grades: Record<string, CelebrationGrade> = { 'first-pr': 1, 'bodyweight-bar': 2 };
const badgeGrade = (key: string) => grades[key] ?? 1;

describe('the celebration queue', () => {
  it('celebrates the rarest first, a family once at its top tier, borders before badges', () => {
    const queue = celebrationQueue(
      [
        border({ key: 'first-steps', name: 'First Steps' }),
        bench(1, 'common'),
        bench(2, 'rare'),
        bench(3, 'epic'),
        badge({ key: 'bodyweight-bar', name: 'Bodyweight Bar' }),
        border({ key: 'locked-in', name: 'Locked In', rarity: 'rare', family: 'streak', tier: 2 }),
        badge({ key: 'first-pr', name: 'First PR' }),
      ],
      badgeGrade,
    );
    expect(queue.items.map((item) => [item.unlock.key, item.grade])).toEqual([
      ['bench-club-3', 3],
      ['locked-in', 2],
      ['bodyweight-bar', 2],
      ['first-steps', 1],
      ['first-pr', 1],
    ]);
    expect(queue.items[0].also.map((unlock) => unlock.key)).toEqual([
      'bench-club-1',
      'bench-club-2',
    ]);
    expect(alsoUnlockedLabel(queue.items[0])).toBe('Also unlocked: Bench Club I–II');
    expect(alsoUnlockedLabel(queue.items[1])).toBeNull();
    expect(queue.more).toBe(0);
    // Everything is marked seen, including the tiers a family's top tier stood for.
    expect(queue.seen.borders).toHaveLength(5);
    expect(queue.seen.badges).toEqual(['bodyweight-bar', 'first-pr']);
  });

  it('shows at most five and sums up the rest', () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      border({ key: `single-${index}`, name: `Single ${index}` }),
    );
    const queue = celebrationQueue(many, badgeGrade);
    expect(queue.items).toHaveLength(5);
    expect(queue.more).toBe(3);
    expect(queue.seen.borders).toHaveLength(8);
  });

  it('names lower tiers that have names of their own', () => {
    const queue = celebrationQueue(
      [
        border({ key: 'on-the-clock', name: 'On the Clock', family: 'hours', tier: 1 }),
        border({
          key: 'hundred-hours',
          name: 'Hundred Hours',
          family: 'hours',
          tier: 2,
          rarity: 'rare',
        }),
      ],
      badgeGrade,
    );
    expect(alsoUnlockedLabel(queue.items[0])).toBe('Also unlocked: On the Clock');
  });

  it('celebrates a badge family once at its top tier, apart from borders of the same family', () => {
    const grade = (key: string): CelebrationGrade => (key.endsWith('-2') ? 2 : 1);
    const tier = (key: string, name: string, number: number) =>
      badge({ key, name, family: 'there-and-back', tier: number, badge_kind: 'challenge' });
    const queue = celebrationQueue(
      [
        tier('there-and-back', 'There and Back I', 1),
        tier('there-and-back-2', 'There and Back II', 2),
        border({ key: 'shared-1', name: 'Shared I', family: 'there-and-back', tier: 1 }),
      ],
      grade,
    );
    expect(queue.items.map((item) => item.unlock.key)).toEqual(['there-and-back-2', 'shared-1']);
    expect(alsoUnlockedLabel(queue.items[0])).toBe('Also unlocked: There and Back I');
    expect(queue.seen.badges).toEqual(['there-and-back', 'there-and-back-2']);
  });
});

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

let root: Root;
let container: HTMLDivElement;
const dialog = () => document.querySelector<HTMLDialogElement>('dialog.unlock-spotlight');
const button = (text: string) =>
  [...(dialog()?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
    (item) => item.textContent === text,
  );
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
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('UnlockSpotlight', () => {
  it('shows each unlock in turn, with its own entrance, and wears a border', async () => {
    const queue = celebrationQueue(
      [bench(4, 'legendary'), bench(3, 'epic'), badge({ key: 'first-pr', name: 'First PR' })],
      badgeGrade,
    );
    const onWear = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    await act(async () =>
      root.render(
        <UnlockSpotlight
          items={queue.items}
          more={2}
          user={user}
          onWear={onWear}
          onPin={vi.fn()}
          onClose={onClose}
        />,
      ),
    );

    // The legendary border first, around the account's own photo, with its ascension.
    expect(dialog()?.open).toBe(true);
    expect(dialog()?.classList.contains('unlock-grade-4')).toBe(true);
    expect(dialog()?.querySelector('h2')?.textContent).toBe('New border unlocked');
    expect(dialog()?.querySelector('.unlock-name')?.textContent).toBe('Bench Club IV');
    expect(dialog()?.querySelector('.border-rarity')?.textContent).toBe('Legendary');
    expect(dialog()?.querySelector('.unlock-requirement')?.textContent).toBe('Bench press 160 kg');
    expect(dialog()?.querySelector('.unlock-also')?.textContent).toBe(
      'Also unlocked: Bench Club III',
    );
    expect(dialog()?.querySelector('.unlock-beam')).not.toBeNull();
    expect(
      dialog()?.querySelector('.unlock-avatar svg.profile-border-art')?.getAttribute('data-border'),
    ).toBe('bench-club-4');
    expect(dialog()?.querySelector('.unlock-count')?.textContent).toBe('1 of 2');

    await press(button('Wear border')!);
    expect(onWear).toHaveBeenCalledWith('bench-club-4');

    // Then the badge, at its own grade, with the rest summed up on the last one.
    expect(dialog()?.classList.contains('unlock-grade-1')).toBe(true);
    expect(dialog()?.querySelector('h2')?.textContent).toBe('New badge earned');
    expect(dialog()?.querySelector('.badge-kind')?.textContent).toBe('Badge');
    expect(dialog()?.querySelector('.unlock-dust')).not.toBeNull();
    expect(dialog()?.textContent).toContain('2 more unlocks in your Collection');
    await press(button('Done')!);
    expect(onClose).toHaveBeenCalled();
  });

  it('gives each rarity its own effects', async () => {
    const effects: Record<string, string> = {
      common: '.unlock-dust',
      rare: '.unlock-ripple',
      epic: '.unlock-rays',
      legendary: '.unlock-runes',
      mythic: '.unlock-shockwave',
    };
    for (const [rarity, selector] of Object.entries(effects)) {
      const queue = celebrationQueue(
        [
          border({
            key: 'seven-straight',
            name: 'Seven Straight',
            rarity: rarity as ProfileUnlock['rarity'],
          }),
        ],
        badgeGrade,
      );
      await act(async () =>
        root.render(
          <UnlockSpotlight
            key={rarity}
            items={queue.items}
            more={0}
            user={user}
            onWear={vi.fn()}
            onPin={vi.fn()}
            onClose={vi.fn()}
          />,
        ),
      );
      expect(dialog()?.querySelector(selector), rarity).not.toBeNull();
      for (const other of Object.values(effects).filter((item) => item !== selector)) {
        expect(dialog()?.querySelector(other), `${rarity} without ${other}`).toBeNull();
      }
    }
  });

  it('keeps a failed wear on screen with an error, and offers no wear for the worn border', async () => {
    const queue = celebrationQueue([bench(1, 'common')], badgeGrade);
    const props = {
      items: queue.items,
      more: 0,
      onPin: vi.fn(),
      onClose: vi.fn(),
    };
    await act(async () =>
      root.render(
        <UnlockSpotlight
          {...props}
          user={user}
          onWear={vi.fn().mockRejectedValue(new Error('no'))}
        />,
      ),
    );
    await press(button('Wear border')!);
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(
      "Couldn't wear this border. Try again.",
    );
    expect(props.onClose).not.toHaveBeenCalled();

    await act(async () =>
      root.render(
        <UnlockSpotlight
          {...props}
          user={{ ...user, profile_border: 'bench-club-1' }}
          onWear={vi.fn()}
        />,
      ),
    );
    expect(button('Wear border')).toBeUndefined();
  });

  it('says a badge was pinned once the popup has closed, not over the next celebration', async () => {
    const queue = celebrationQueue(
      [badge({ key: 'first-pr', name: 'First PR' }), badge({ key: 'early-bird', name: 'Early' })],
      badgeGrade,
    );
    const toasts = () => document.querySelector('.toast')?.textContent ?? '';
    function Popup() {
      const [open, setOpen] = useState(true);
      return open ? (
        <UnlockSpotlight
          items={queue.items}
          more={0}
          user={user}
          onWear={vi.fn()}
          onPin={vi.fn().mockResolvedValue(undefined)}
          onClose={() => setOpen(false)}
        />
      ) : null;
    }
    const show = (key: string) =>
      act(async () =>
        root.render(
          <ToastProvider key={key}>
            <Popup />
          </ToastProvider>,
        ),
      );

    await show('pinned');
    await press(button('Pin badge')!);
    expect(dialog()?.querySelector('.unlock-count')?.textContent).toBe('2 of 2');
    expect(toasts()).toBe('');
    await press(button('Done')!);
    expect(dialog()).toBeNull();
    expect(toasts()).toContain('Badge pinned to your profile');

    // Closed without pinning, it says nothing.
    await show('closed');
    await press(button('Next')!);
    await press(button('Done')!);
    expect(dialog()).toBeNull();
    expect(toasts()).toBe('');
  });
});

describe('UnlockCelebrations', () => {
  function Harness({
    revision,
    ready,
    children,
  }: {
    revision: string | null;
    ready: boolean;
    children?: ReactNode;
  }) {
    const [current, setCurrent] = useState(user);
    const session: UserSession = {
      user: current,
      updateUser: setCurrent,
      signOut: async () => undefined,
      accountDeleted: async () => undefined,
    };
    return (
      <UserContext.Provider value={session}>
        <output data-testid="worn">{current.profile_border ?? 'none'}</output>
        <UnlockCelebrations revision={revision} ready={ready} />
        {children}
      </UserContext.Provider>
    );
  }

  it('asks what is new after a save, once ready, and marks it seen as it shows', async () => {
    vi.useFakeTimers();
    // The reply comes back a while after the request, as over a network.
    let reply: (value: { unlocks: ProfileUnlock[] }) => void = () => undefined;
    const unlocks = vi
      .spyOn(api, 'profileUnlocks')
      .mockImplementation(() => new Promise((resolve) => (reply = resolve)));
    const markSeen = vi.spyOn(api, 'markUnlocksSeen').mockResolvedValue(undefined);
    vi.spyOn(api, 'chooseProfileBorder').mockResolvedValue({
      ...user,
      profile_border: 'bench-club-2',
    });

    // Mid-workout: nothing is asked yet.
    await act(async () => root.render(<Harness revision="r1" ready={false} />));
    await act(async () => vi.advanceTimersByTime(2000));
    expect(unlocks).not.toHaveBeenCalled();

    // Back on Home after finishing it.
    await act(async () => root.render(<Harness revision="r1" ready />));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(unlocks).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTime(500));
    await act(async () => reply({ unlocks: [bench(2, 'rare'), bench(1, 'common')] }));
    expect(markSeen).toHaveBeenCalledWith({
      borders: ['bench-club-2', 'bench-club-1'],
      badges: [],
    });
    expect(dialog()?.querySelector('.unlock-name')?.textContent).toBe('Bench Club II');

    vi.useRealTimers();
    await press(button('Wear border')!);
    expect(container.querySelector('[data-testid="worn"]')?.textContent).toBe('bench-club-2');
    expect(dialog()).toBeNull();
  });

  it('waits for an open dialog to close before it plays', async () => {
    vi.useFakeTimers();
    const unlocks = vi
      .spyOn(api, 'profileUnlocks')
      .mockResolvedValue({ unlocks: [bench(2, 'rare')] });
    vi.spyOn(api, 'markUnlocksSeen').mockResolvedValue(undefined);
    await act(async () =>
      root.render(
        <Harness revision="r1" ready>
          <dialog open />
        </Harness>,
      ),
    );
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(unlocks).not.toHaveBeenCalled();

    await act(async () => root.render(<Harness revision="r1" ready />));
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(unlocks).toHaveBeenCalledTimes(1);
    expect(dialog()?.querySelector('.unlock-name')?.textContent).toBe('Bench Club II');
  });

  it('marks unlocks seen once they show, and comes back to the same one after hiding', async () => {
    vi.useFakeTimers();
    let reply: (value: { unlocks: ProfileUnlock[] }) => void = () => undefined;
    vi.spyOn(api, 'profileUnlocks').mockImplementation(
      () => new Promise((resolve) => (reply = resolve)),
    );
    const markSeen = vi.spyOn(api, 'markUnlocksSeen').mockResolvedValue(undefined);
    await act(async () => root.render(<Harness revision="r1" ready />));
    await act(async () => vi.advanceTimersByTime(1000));

    // The next workout starts before the reply comes back: nothing shows or is marked yet.
    await act(async () => root.render(<Harness revision="r1" ready={false} />));
    await act(async () =>
      reply({ unlocks: [bench(2, 'rare'), border({ key: 'first-steps', name: 'First Steps' })] }),
    );
    expect(dialog()).toBeNull();
    expect(markSeen).not.toHaveBeenCalled();

    // Back on Home it plays, and is marked seen then.
    await act(async () => root.render(<Harness revision="r1" ready />));
    expect(dialog()?.querySelector('.unlock-name')?.textContent).toBe('Bench Club II');
    expect(markSeen).toHaveBeenCalledTimes(1);

    // Hidden part way through, it comes back at the same celebration.
    await press(button('Next')!);
    expect(dialog()?.querySelector('.unlock-name')?.textContent).toBe('First Steps');
    await act(async () => root.render(<Harness revision="r1" ready={false} />));
    expect(dialog()).toBeNull();
    await act(async () => root.render(<Harness revision="r1" ready />));
    expect(dialog()?.querySelector('.unlock-name')?.textContent).toBe('First Steps');
    expect(markSeen).toHaveBeenCalledTimes(1);
  });

  it('runs one check at a time, and checks again for saves that came in meanwhile', async () => {
    vi.useFakeTimers();
    let reply: (value: { unlocks: ProfileUnlock[] }) => void = () => undefined;
    const unlocks = vi
      .spyOn(api, 'profileUnlocks')
      .mockImplementation(() => new Promise((resolve) => (reply = resolve)));
    vi.spyOn(api, 'markUnlocksSeen').mockResolvedValue(undefined);
    await act(async () => root.render(<Harness revision="r1" ready />));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(unlocks).toHaveBeenCalledTimes(1);

    // Another save while the first check is out: no second request until it answers.
    await act(async () => root.render(<Harness revision="r2" ready />));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(unlocks).toHaveBeenCalledTimes(1);
    await act(async () => reply({ unlocks: [bench(1, 'common')] }));
    expect(dialog()?.querySelector('.unlock-name')?.textContent).toBe('Bench Club I');

    // A save while a celebration is on screen waits until it closes.
    await act(async () => vi.advanceTimersByTime(1000));
    expect(unlocks).toHaveBeenCalledTimes(1);
    await press(button('Done')!);
    await act(async () => vi.advanceTimersByTime(1000));
    expect(unlocks).toHaveBeenCalledTimes(2);
  });

  it('shows nothing when there is nothing new, and asks again after the next save', async () => {
    vi.useFakeTimers();
    const unlocks = vi.spyOn(api, 'profileUnlocks').mockResolvedValue({ unlocks: [] });
    const markSeen = vi.spyOn(api, 'markUnlocksSeen').mockResolvedValue(undefined);
    await act(async () => root.render(<Harness revision="r1" ready />));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(dialog()).toBeNull();
    expect(markSeen).not.toHaveBeenCalled();

    await act(async () => root.render(<Harness revision="r2" ready />));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(unlocks).toHaveBeenCalledTimes(2);
  });
});
