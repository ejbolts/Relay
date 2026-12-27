// @vitest-environment jsdom
import { act, useState, type ComponentProps, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { holdUnits } from './profileBorderLabels';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from './api';
import {
  alsoUnlockedLabel,
  celebrationQueue,
  moreRewardsLabel,
  seenUnlocks,
  withoutUnlocks,
  type CelebrationGrade,
  type ShownUnlock,
} from './profileUnlocks';
import { readShownUnlocks, writeShownUnlocks } from './shownUnlocks';
import { ToastProvider, useToast, type ToastApi } from './Toast';
import type { ProfileUnlock, User } from './types';
import { IN_USE_MS } from './useAppInUse';
import { useLaunchPrompt } from './useLaunchPrompt';
import { UserContext, type UserSession } from './userContext';
import { UnlockCelebrations, UnlockSpotlight, type MoreRewards } from './UnlockSpotlight';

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

  it('knows an unlock earned again from the one already shown', () => {
    const first = border({ key: 'first-steps', name: 'First Steps' });
    const again = { ...first, unlocked_on: '2026-12-20' };
    const asBadge = badge({ key: 'first-steps', name: 'First Steps' });
    expect(withoutUnlocks([first], [first])).toEqual([]);
    expect(withoutUnlocks([again, asBadge], [first])).toEqual([again, asBadge]);
  });

  it('says how many rewards went by', () => {
    expect(moreRewardsLabel(4)).toBe('4 more rewards in\u00a0your\u00a0Collection');
    expect(moreRewardsLabel(1)).toBe('1 more reward in\u00a0your\u00a0Collection');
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
  window.localStorage.clear();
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
    expect(dialog()?.querySelector('.unlock-requirement')?.textContent).toBe(
      holdUnits('Bench press 160 kg'),
    );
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

    // Then the badge, at its own grade.
    expect(dialog()?.classList.contains('unlock-grade-1')).toBe(true);
    expect(dialog()?.querySelector('h2')?.textContent).toBe('New badge earned');
    expect(dialog()?.querySelector('.badge-kind')?.textContent).toBe('Badge');
    expect(dialog()?.querySelector('.unlock-dust')).not.toBeNull();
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
});

describe('UnlockCelebrations', () => {
  let toast: ToastApi;
  function ToastHandle() {
    toast = useToast();
    return null;
  }

  /** The celebrations with the turn the app gives them; `ready` is Home rather than a workout. */
  function InTurn({
    account,
    ready,
    ...props
  }: { account: string } & ComponentProps<typeof UnlockCelebrations>) {
    const [waiting, setWaiting] = useState<'earned-reward' | 'reward' | null>(null);
    const turn = useLaunchPrompt({
      userId: account,
      waiting: waiting ? { [waiting]: true } : {},
      place: ready ? 'home' : 'workout',
      covered: useToast().active,
      workoutRunning: false,
      workoutStartedAt: null,
      notices: { ready: true, answered: true, askAgain: () => undefined },
    });
    return <UnlockCelebrations {...props} ready={turn !== null} onWaiting={setWaiting} />;
  }

  function Harness({
    revision,
    ready,
    mayAsk = ready,
    account = user,
    onMoreRewards,
    children,
  }: {
    revision: string | null;
    ready: boolean;
    mayAsk?: boolean;
    account?: User;
    onMoreRewards?: (more: MoreRewards) => void;
    children?: ReactNode;
  }) {
    const [changed, setChanged] = useState<User | null>(null);
    const current = changed?.id === account.id ? changed : account;
    const session: UserSession = {
      user: current,
      updateUser: setChanged,
      signOut: async () => undefined,
      accountDeleted: async () => undefined,
    };
    return (
      <UserContext.Provider value={session}>
        <ToastProvider>
          <ToastHandle />
          <output data-testid="worn">{current.profile_border ?? 'none'}</output>
          <InTurn
            account={account.id}
            revision={revision}
            mayAsk={mayAsk}
            ready={ready}
            onMoreRewards={onMoreRewards}
          />
          {children}
        </ToastProvider>
      </UserContext.Provider>
    );
  }

  /** A server holding `earned`: it lists what it has not been told about yet. */
  function serverWith(earned: ProfileUnlock[]) {
    const seen: ShownUnlock[] = [];
    const unlocks = vi.spyOn(api, 'profileUnlocks').mockImplementation(async () => ({
      unlocks: withoutUnlocks(earned, seen),
    }));
    const markSeen = vi
      .spyOn(api, 'markUnlocksSeen')
      .mockImplementation(async ({ unlocks: shown }) => void seen.push(...shown));
    return { unlocks, markSeen };
  }

  /** What the server hears about these unlocks. */
  const told = (unlocks: ProfileUnlock[], account = 'sample') => ({
    ...seenUnlocks(unlocks),
    account,
  });

  const single = (index: number) => border({ key: `single-${index}`, name: `Single ${index}` });
  const singles = (count: number) => Array.from({ length: count }, (_, index) => single(index));
  const name = () => dialog()?.querySelector('.unlock-name')?.textContent;
  const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
  const show = (node: ReactNode) => act(async () => root.render(node));
  const setVisibility = (state: 'visible' | 'hidden') =>
    act(async () => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
      document.dispatchEvent(new Event('visibilitychange'));
      if (state === 'hidden') window.dispatchEvent(new Event('pagehide'));
    });
  /** Closes the page without telling anyone, and opens it again. */
  async function reload() {
    await act(async () => root.unmount());
    root = createRoot(container);
  }

  beforeEach(() => vi.useFakeTimers());

  it('asks what is new after a save, shows it, and tells the server once at the end', async () => {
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
    await show(<Harness revision="r1" ready={false} />);
    await wait(2000);
    expect(unlocks).not.toHaveBeenCalled();

    // Back on Home after finishing it.
    await show(<Harness revision="r1" ready />);
    await wait(1000);
    expect(unlocks).toHaveBeenCalledTimes(1);
    await wait(500);
    await act(async () => reply({ unlocks: [bench(2, 'rare'), bench(1, 'common')] }));
    expect(name()).toBe('Bench Club II');
    // Noted on this device with the tier it stands for; the server hears of it at the end.
    expect(readShownUnlocks('sample').map((unlock) => unlock.key)).toEqual([
      'bench-club-2',
      'bench-club-1',
    ]);
    expect(markSeen).not.toHaveBeenCalled();

    await press(button('Wear border')!);
    expect(container.querySelector('[data-testid="worn"]')?.textContent).toBe('bench-club-2');
    expect(dialog()).toBeNull();
    expect(markSeen).toHaveBeenCalledTimes(1);
    expect(markSeen).toHaveBeenCalledWith({
      borders: ['bench-club-2', 'bench-club-1'],
      badges: [],
      unlocks: [bench(2, 'rare'), bench(1, 'common')].map(({ kind, key, unlocked_on }) => ({
        kind,
        key,
        unlocked_on,
      })),
      account: 'sample',
    });
    expect(readShownUnlocks('sample')).toEqual([]);
  });

  it('asks behind the finish pop-up and shows once it has closed', async () => {
    const earned: ProfileUnlock[] = [];
    const { unlocks, markSeen } = serverWith(earned);
    const popup = <dialog open />;
    // Opening the app asked once; then a tap on Finish saves the workout that earns one.
    await show(
      <Harness revision="r1" ready>
        <button type="button" className="finish" />
      </Harness>,
    );
    await wait(1000);
    await press(container.querySelector('.finish')!);
    earned.push(bench(2, 'rare'));
    await show(
      <Harness revision="r2" mayAsk ready={false}>
        {popup}
      </Harness>,
    );
    await wait(5000);
    expect(unlocks).toHaveBeenCalledTimes(2);
    expect(dialog()).toBeNull();
    expect(readShownUnlocks('sample')).toEqual([]);
    expect(markSeen).not.toHaveBeenCalled();

    // The screen behind it shows for a beat first.
    await show(<Harness revision="r2" ready />);
    expect(dialog()).toBeNull();
    await wait(250);
    expect(name()).toBe('Bench Club II');
    expect(unlocks).toHaveBeenCalledTimes(2);
  });

  it('waits for an open dialog to close before it plays', async () => {
    serverWith([bench(2, 'rare')]);
    await show(
      <Harness revision="r1" ready>
        <dialog open />
      </Harness>,
    );
    await wait(5000);
    expect(dialog()).toBeNull();

    await show(<Harness revision="r1" ready />);
    await wait(1000);
    expect(name()).toBe('Bench Club II');
  });

  it('never opens under a toast, which would cover its title and close button', async () => {
    serverWith([bench(2, 'rare')]);
    await show(<Harness revision="r1" ready />);
    await act(async () => toast.show({ message: '2 new PRs', variant: 'celebrate' }));
    await wait(4000);
    expect(dialog()).toBeNull();
    // It clears itself after five seconds, and the celebration follows a beat later.
    await wait(1000);
    await wait(700);
    expect(name()).toBe('Bench Club II');
  });

  it('marks unlocks once they show, and comes back to the same one after hiding', async () => {
    let reply: (value: { unlocks: ProfileUnlock[] }) => void = () => undefined;
    vi.spyOn(api, 'profileUnlocks').mockImplementation(
      () => new Promise((resolve) => (reply = resolve)),
    );
    const markSeen = vi.spyOn(api, 'markUnlocksSeen').mockResolvedValue(undefined);
    await show(<Harness revision="r1" ready />);
    await wait(1000);
    // The next workout starts before the reply comes back: nothing shows or is noted yet.
    await show(<Harness revision="r1" ready={false} />);
    await act(async () =>
      reply({ unlocks: [bench(2, 'rare'), border({ key: 'first-steps', name: 'First Steps' })] }),
    );
    expect(dialog()).toBeNull();
    expect(readShownUnlocks('sample')).toEqual([]);

    await show(<Harness revision="r1" ready />);
    await wait(1000);
    expect(name()).toBe('Bench Club II');

    // Hidden part way through, it comes back at the same celebration.
    await press(button('Next')!);
    expect(name()).toBe('First Steps');
    await show(<Harness revision="r1" ready={false} />);
    expect(dialog()).toBeNull();
    await show(<Harness revision="r1" ready />);
    expect(name()).toBe('First Steps');
    expect(markSeen).not.toHaveBeenCalled();
    await press(button('Done')!);
    expect(markSeen).toHaveBeenCalledTimes(1);
  });

  it('runs one check at a time, and checks again for saves that came in meanwhile', async () => {
    let reply: (value: { unlocks: ProfileUnlock[] }) => void = () => undefined;
    const unlocks = vi
      .spyOn(api, 'profileUnlocks')
      .mockImplementation(() => new Promise((resolve) => (reply = resolve)));
    vi.spyOn(api, 'markUnlocksSeen').mockResolvedValue(undefined);
    await show(<Harness revision="r1" ready />);
    await wait(1000);
    expect(unlocks).toHaveBeenCalledTimes(1);

    // Another save while the first check is out: no second request until it answers.
    await show(<Harness revision="r2" ready />);
    await wait(1000);
    expect(unlocks).toHaveBeenCalledTimes(1);

    // The answer may be from before that save, so the next one is what shows.
    await act(async () => reply({ unlocks: [bench(1, 'common')] }));
    await wait(1000);
    expect(unlocks).toHaveBeenCalledTimes(2);
    expect(dialog()).toBeNull();
    await act(async () => reply({ unlocks: [bench(2, 'rare'), bench(1, 'common')] }));
    expect(name()).toBe('Bench Club II');

    // A save while a celebration is on screen waits until it closes.
    await show(<Harness revision="r3" ready />);
    await wait(1000);
    expect(unlocks).toHaveBeenCalledTimes(2);
    await press(button('Done')!);
    await wait(1000);
    expect(unlocks).toHaveBeenCalledTimes(3);
  });

  it('shows nothing when there is nothing new, and asks again after the next save', async () => {
    const { unlocks, markSeen } = serverWith([]);
    await show(<Harness revision="r1" ready />);
    await wait(1000);
    expect(dialog()).toBeNull();
    expect(markSeen).not.toHaveBeenCalled();

    await show(<Harness revision="r2" ready />);
    await wait(1000);
    expect(unlocks).toHaveBeenCalledTimes(2);
  });

  describe('ending it early', () => {
    const close = () => press(dialog()!.querySelector('.popup-dialog-close')!);
    /** The phone's Back and Escape both reach the dialog as a cancel. */
    const back = () =>
      act(async () => dialog()!.dispatchEvent(new Event('cancel', { cancelable: true })));

    it.each([
      ['the close button', close],
      ['Back or Escape', back],
    ])('says what went by after %s on the second of five', async (_, leave) => {
      const { markSeen } = serverWith([...singles(4), badge({ key: 'first-pr', name: 'PR' })]);
      const onMoreRewards = vi.fn();
      const app = <Harness revision="r1" ready onMoreRewards={onMoreRewards} />;
      await show(app);
      await wait(1000);
      await press(button('Next')!);
      expect(name()).toBe('Single 1');
      await leave();

      expect(dialog()).toBeNull();
      expect(onMoreRewards).toHaveBeenCalledExactlyOnceWith({
        count: 3,
        tab: 'borders',
        key: 'single-2',
      });
      // All five count as seen, told in one request.
      expect(markSeen).toHaveBeenCalledTimes(1);
      expect(markSeen.mock.calls[0][0].borders).toHaveLength(4);
      expect(markSeen.mock.calls[0][0].badges).toEqual(['first-pr']);

      await reload();
      await show(app);
      await wait(2000);
      expect(dialog()).toBeNull();
      expect(markSeen).toHaveBeenCalledTimes(1);
    });

    it('counts one left, on the tab it is on', async () => {
      serverWith([single(0), badge({ key: 'first-pr', name: 'First PR' })]);
      const onMoreRewards = vi.fn();
      await show(<Harness revision="r1" ready onMoreRewards={onMoreRewards} />);
      await wait(1000);
      await close();
      expect(onMoreRewards).toHaveBeenCalledExactlyOnceWith({
        count: 1,
        tab: 'badges',
        key: 'first-pr',
      });
    });

    it('says nothing after the last one', async () => {
      serverWith(singles(2));
      const onMoreRewards = vi.fn();
      await show(<Harness revision="r1" ready onMoreRewards={onMoreRewards} />);
      await wait(1000);
      await press(button('Next')!);
      await close();
      expect(dialog()).toBeNull();
      expect(onMoreRewards).not.toHaveBeenCalled();
    });

    it('shows five in a row and says the same about the ones beyond them', async () => {
      const { markSeen } = serverWith(singles(7));
      const onMoreRewards = vi.fn();
      await show(<Harness revision="r1" ready onMoreRewards={onMoreRewards} />);
      await wait(1000);
      for (let index = 0; index < 4; index += 1) await press(button('Next')!);
      expect(dialog()?.querySelector('.unlock-count')?.textContent).toBe('5 of 5');
      await press(button('Done')!);
      expect(onMoreRewards).toHaveBeenCalledExactlyOnceWith({
        count: 2,
        tab: 'borders',
        key: 'single-5',
      });
      expect(markSeen).toHaveBeenCalledTimes(1);
      expect(markSeen.mock.calls[0][0].borders).toHaveLength(7);
    });
  });

  describe('leaving the app part way', () => {
    it('tells the server what was shown, once, and shows the rest next time', async () => {
      const { markSeen } = serverWith(singles(4));
      const app = <Harness revision="r1" ready />;
      await show(app);
      await wait(1000);
      await press(button('Next')!);
      await setVisibility('hidden');
      expect(markSeen).toHaveBeenCalledExactlyOnceWith(told([single(0), single(1)]));

      await reload();
      await setVisibility('visible');
      await show(app);
      await wait(1000);
      expect(name()).toBe('Single 2');
      expect(dialog()?.querySelector('.unlock-count')?.textContent).toBe('1 of 2');
      await press(button('Next')!);
      await press(button('Done')!);
      expect(markSeen).toHaveBeenCalledTimes(2);
      expect(markSeen).toHaveBeenLastCalledWith(told([single(2), single(3)]));
    });

    it('leaves out what the server never heard about, and tells it with the rest', async () => {
      const { markSeen } = serverWith(singles(3));
      const app = <Harness revision="r1" ready />;
      await show(app);
      await wait(1000);
      await press(button('Next')!);
      // Closed so suddenly that nothing was sent.
      await reload();
      expect(markSeen).not.toHaveBeenCalled();

      await show(app);
      await wait(1000);
      expect(name()).toBe('Single 2');
      await press(button('Done')!);
      expect(markSeen).toHaveBeenCalledTimes(1);
      expect(new Set(markSeen.mock.calls[0][0].borders)).toEqual(
        new Set(['single-0', 'single-1', 'single-2']),
      );
    });

    it('tells the server at the next check when it ended offline, and shows none again', async () => {
      const { markSeen } = serverWith([single(0)]);
      markSeen.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      await show(<Harness revision="r1" ready />);
      await wait(1000);
      await press(button('Done')!);
      expect(readShownUnlocks('sample')).toHaveLength(1);

      await show(<Harness revision="r2" ready />);
      await wait(1000);
      expect(dialog()).toBeNull();
      expect(markSeen).toHaveBeenCalledTimes(2);
      expect(markSeen).toHaveBeenLastCalledWith(told([single(0)]));
      expect(readShownUnlocks('sample')).toEqual([]);
    });
  });

  it('keeps one account’s list from hiding, or marking, another account’s rewards', async () => {
    const { markSeen } = serverWith(singles(2));
    // The first account's list never reached the server.
    writeShownUnlocks('sample', singles(2));
    const other: User = { ...user, id: 'other', username: 'other' };
    const app = <Harness revision="r1" ready account={other} />;
    await show(app);
    await wait(1000);
    expect(name()).toBe('Single 0');

    // The first account has signed in again by the time these are sent, so the server refuses
    // them: they stay listed for the account they were shown to.
    markSeen.mockRejectedValueOnce(new ApiError('Not signed in', 'unlocks_account_mismatch', 409));
    await press(button('Next')!);
    await press(button('Done')!);
    expect(markSeen).toHaveBeenCalledExactlyOnceWith(told([single(0), single(1)], 'other'));
    expect(readShownUnlocks('other')).toHaveLength(2);
    expect(readShownUnlocks('sample')).toHaveLength(2);
  });

  it('drops a celebration when the account changes under it', async () => {
    const { markSeen } = serverWith([single(0)]);
    await show(<Harness revision="r1" ready />);
    await wait(1000);
    expect(name()).toBe('Single 0');
    vi.spyOn(api, 'profileUnlocks').mockResolvedValue({ unlocks: [] });
    await show(<Harness revision="r1" ready account={{ ...user, id: 'other' }} />);
    expect(dialog()).toBeNull();
    await wait(1000);
    expect(markSeen).not.toHaveBeenCalled();
    expect(readShownUnlocks('other')).toEqual([]);
    expect(readShownUnlocks('sample')).toHaveLength(1);
  });

  it.each([
    ['touches it', 'pointerdown'],
    ['presses a button with an assistive tool', 'click'],
  ])('stays quiet on a screen nobody is using, until someone %s', async (_, event) => {
    const { unlocks, markSeen } = serverWith([single(0)]);
    await show(<Harness revision={null} ready />);
    await wait(IN_USE_MS + 1000);
    // A workout finished on the phone reaches this open desktop window.
    await show(<Harness revision="r1" ready />);
    await wait(5000);
    expect(unlocks).not.toHaveBeenCalled();
    // The phone celebrated it.
    await markSeen(told([single(0)]));
    await act(async () => document.dispatchEvent(new Event(event)));
    await wait(1000);
    expect(unlocks).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
  });

  it('shows the answer it has, however long the finish pop-up stayed open', async () => {
    const { unlocks } = serverWith([single(0)]);
    await show(<Harness revision="r1" mayAsk ready={false} />);
    await wait(IN_USE_MS + 15_000);
    await act(async () => document.dispatchEvent(new Event('pointerdown')));
    await act(async () => document.dispatchEvent(new Event('pointerup')));
    await show(<Harness revision="r1" ready />);
    await wait(600);
    expect(name()).toBe('Single 0');
    expect(unlocks).toHaveBeenCalledTimes(1);
  });

  it('does not repeat a reward from an answer worked out before the server heard of it', async () => {
    const { unlocks, markSeen } = serverWith([single(0)]);
    await show(<Harness revision="r1" ready />);
    await wait(1000);
    // Something is saved meanwhile, so another check follows this celebration.
    await show(<Harness revision="r2" ready />);
    let heard: () => void = () => undefined;
    markSeen.mockImplementationOnce(() => new Promise<void>((resolve) => (heard = resolve)));
    let reply: (value: { unlocks: ProfileUnlock[] }) => void = () => undefined;
    unlocks.mockImplementationOnce(() => new Promise((resolve) => (reply = resolve)));
    await press(button('Done')!);
    await wait(1000);
    expect(unlocks).toHaveBeenCalledTimes(2);
    await act(async () => heard());
    expect(readShownUnlocks('sample')).toEqual([]);
    await act(async () => reply({ unlocks: [single(0)] }));
    await wait(1000);
    expect(dialog()).toBeNull();
  });

  it.each([
    ['border', (unlocked_on: string) => border({ key: 'club', name: 'Club', unlocked_on })],
    ['badge', (unlocked_on: string) => badge({ key: 'first-pr', name: 'PR', unlocked_on })],
  ])('celebrates a %s earned again, and names only the new day', async (_, earnedOn) => {
    const [first, again] = [earnedOn('2026-12-01'), earnedOn('2026-12-03')];
    const { markSeen } = serverWith([first]);
    markSeen.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await show(<Harness revision="r1" ready />);
    await wait(1000);
    await press(button('Done')!);
    expect(markSeen).toHaveBeenLastCalledWith(told([first]));
    expect(readShownUnlocks('sample')).toHaveLength(1);

    // Shown offline: the server hasn't heard of it when the training is deleted and done again,
    // before the app is opened the next time.
    await reload();
    vi.spyOn(api, 'profileUnlocks').mockResolvedValue({ unlocks: [again] });
    await show(<Harness revision="r2" ready />);
    await wait(1000);
    expect(name()).toBe(again.name);
    await press(button('Done')!);
    expect(markSeen).toHaveBeenCalledTimes(2);
    expect(markSeen).toHaveBeenLastCalledWith(told([again]));
  });

  it('names the account, in a request that outlives the page', async () => {
    vi.spyOn(api, 'profileUnlocks').mockResolvedValue({ unlocks: [single(0)] });
    const fetched = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetched);
    await show(<Harness revision="r1" ready />);
    await wait(1000);
    await setVisibility('hidden');
    // Hiding and leaving come together, and tell the server once.
    expect(fetched).toHaveBeenCalledTimes(1);
    const [url, init] = fetched.mock.calls[0];
    expect(url).toBe('/api/profile/unlocks/seen');
    expect(init?.keepalive).toBe(true);
    expect(JSON.parse(String(init?.body))).toEqual({
      borders: ['single-0'],
      badges: [],
      unlocks: [{ kind: 'border', key: 'single-0', unlocked_on: single(0).unlocked_on }],
      account: 'sample',
    });
  });
});
