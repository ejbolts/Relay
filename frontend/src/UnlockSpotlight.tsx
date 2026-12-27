import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { api } from './api';
import { useToastOnClose } from './useToastOnClose';
import { PopupDialog } from './PopupDialog';
import { ProfileAvatar } from './ProfileAvatar';
import type { CollectionPlace } from './ProfileBorderPicker';
import { ProfileBadge } from './ProfileBadge';
import { badgeLevel } from './profileBadgeShapes';
import { MAX_PINNED_BADGES, badgeKindLabel } from './profileBadges';
import { RARITY_LABELS, holdUnits } from './profileBorderLabels';
import {
  alsoUnlockedLabel,
  celebrationQueue,
  celebrationUnlocks,
  seenUnlocks,
  withoutUnlocks,
  type Celebration,
  type CelebrationGrade,
  type CelebrationQueue,
} from './profileUnlocks';
import { controlUsed } from './screenUse';
import { readShownUnlocks, writeShownUnlocks } from './shownUnlocks';
import type { PinnedBadge, ProfileUnlock, User } from './types';
import { useAppInUse } from './useAppInUse';
import { useUserSession } from './userContext';
import './unlockSpotlight.css';

/** A beat after a save before asking, so one that follows at once is covered by the same check. */
const CHECK_DELAY_MS = 700;

/** Sparks, embers and confetti: each one's direction, fixed so every render draws the same. */
function particles(count: number, className: string, reach: number): ReactNode[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + (index % 3) * 0.21;
    const distance = reach * (0.65 + ((index * 37) % 50) / 100);
    const style = {
      '--x': `${Math.round(Math.cos(angle) * distance)}px`,
      '--y': `${Math.round(Math.sin(angle) * distance)}px`,
      '--i': index,
    } as CSSProperties;
    return <i key={index} className={className} style={style} />;
  });
}

/**
 * Each rarity's own entrance, behind the art:
 * 1 common, stamped: the frame drops and lands in a puff of dust.
 * 2 rare, polished: silver ripples spread and a glint crosses the frame.
 * 3 epic, golden: rays fan out behind a burst of gold sparks.
 * 4 legendary, ascension: a beam of light, turning rune rings and rising embers.
 * 5 mythic, prismatic: a flash, a shifting aurora, rainbow shockwaves, orbiting light, confetti.
 */
function effects(grade: CelebrationGrade): ReactNode {
  switch (grade) {
    case 1:
      return <span className="unlock-dust" />;
    case 2:
      return (
        <>
          <span className="unlock-ripple" />
          <span className="unlock-ripple unlock-ripple-late" />
          {particles(4, 'unlock-twinkle', 110)}
        </>
      );
    case 3:
      return (
        <>
          <span className="unlock-rays" />
          {particles(18, 'unlock-spark', 150)}
        </>
      );
    case 4:
      return (
        <>
          <span className="unlock-beam" />
          <span className="unlock-runes" />
          <span className="unlock-runes unlock-runes-inner" />
          {particles(14, 'unlock-ember', 120)}
        </>
      );
    default:
      return (
        <>
          <span className="unlock-flash" />
          <span className="unlock-shockwave" />
          <span className="unlock-shockwave unlock-shockwave-late" />
          <span className="unlock-orbit">{particles(8, 'unlock-orbiter', 0)}</span>
          {particles(28, 'unlock-confetti', 170)}
        </>
      );
  }
}

/**
 * The celebration for new borders and badges, one at a time, rarest first. A new border is
 * shown around the account's own photo; Wear border puts it on. A new badge can be pinned.
 */
export function UnlockSpotlight({
  items,
  user,
  initialIndex = 0,
  onIndexChange,
  onWear,
  onPin,
  onClose,
}: {
  items: Celebration[];
  user: User;
  /** Where to start, and where it is: for coming back to the same place after being hidden. */
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  onWear: (key: string) => Promise<void>;
  onPin: (key: string) => Promise<void>;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const item = items[Math.min(index, items.length - 1)];
  const { unlock, grade } = item;
  const last = index >= items.length - 1;
  const border = unlock.kind === 'border';
  const pinned = user.profile_badges ?? [];
  const action = border
    ? user.profile_border === unlock.key
      ? null
      : 'Wear border'
    : pinned.some((badge) => badge.key === unlock.key) || pinned.length >= MAX_PINNED_BADGES
      ? null
      : 'Pin badge';
  const also = alsoUnlockedLabel(item);
  const confirmation = useToastOnClose();

  function next() {
    setError(null);
    if (last) onClose();
    else {
      setIndex(index + 1);
      onIndexChange?.(index + 1);
    }
  }

  async function act() {
    setSaving(true);
    setError(null);
    try {
      await (border ? onWear(unlock.key) : onPin(unlock.key));
      confirmation.current = border
        ? 'Border worn on your profile'
        : 'Badge pinned to your profile';
      setSaving(false);
      next();
    } catch {
      setSaving(false);
      setError(
        border ? "Couldn't wear this border. Try again." : "Couldn't pin this badge. Try again.",
      );
    }
  }

  return (
    <PopupDialog
      title={border ? 'New border unlocked' : 'New badge earned'}
      className={`unlock-spotlight unlock-grade-${grade}`}
      busy={saving}
      dismissOnBackdrop={false}
      onClose={onClose}
      actions={
        <>
          <button type="button" disabled={saving} onClick={next}>
            {last ? 'Done' : 'Next'}
          </button>
          {action && (
            <button
              type="button"
              className="popup-primary-action"
              disabled={saving}
              onClick={() => void act()}
            >
              {saving ? (border ? 'Wearing…' : 'Pinning…') : action}
            </button>
          )}
        </>
      }
    >
      {grade === 5 && (
        <div className="unlock-sky" key={`sky-${index}`} aria-hidden="true">
          <span className="unlock-aurora" />
          <span className="unlock-aurora unlock-aurora-late" />
        </div>
      )}
      {/* Keyed by step, so each unlock plays its own entrance from the start. */}
      <div className="unlock-stage" key={index}>
        <div className="unlock-scene">
          <div className="unlock-fx" aria-hidden="true">
            {effects(grade)}
          </div>
          <div className="unlock-art">
            {border ? (
              <ProfileAvatar
                className="profile-avatar unlock-avatar"
                user={{ ...user, profile_border: unlock.key }}
                animated
              />
            ) : (
              <ProfileBadge
                badge={{ key: unlock.key, kind: unlock.badge_kind ?? 'badge' }}
                className="unlock-badge"
              />
            )}
          </div>
        </div>
        <div className="unlock-copy">
          <p className="unlock-name">{unlock.name}</p>
          {border ? (
            unlock.rarity && (
              <span className={`border-rarity ${unlock.rarity}`}>
                {RARITY_LABELS[unlock.rarity]}
              </span>
            )
          ) : (
            <span className="badge-kind">{badgeKindLabel({ kind: unlock.badge_kind ?? '' })}</span>
          )}
          <p className="unlock-requirement">{holdUnits(unlock.requirement)}</p>
          {also && <p className="unlock-also">{also}</p>}
          {items.length > 1 && (
            <p className="unlock-count">
              {index + 1} of {items.length}
            </p>
          )}
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </PopupDialog>
  );
}

/** How many rewards a celebration ended without showing, and where the first of them is. */
export interface MoreRewards extends CollectionPlace {
  count: number;
}

/** What one check found for an account, and how far showing it has got. */
interface Celebrating {
  account: string;
  unlocks: ProfileUnlock[];
  queue: CelebrationQueue;
  /** Something was done here to earn them, rather than their having waited for the app to open. */
  earnedNow: boolean;
  started: boolean;
  step: number;
}

/**
 * Celebrates new borders and badges. After any save (a workout, cardio, a weigh-in) the data
 * revision changes; setting your sex can unlock strength borders too. Each change asks the server
 * what is new once the app `mayAsk` (not mid-workout, no prompt open), so a workout's unlocks are
 * asked for behind its finish pop-up. They play once it is their turn (`ready`).
 *
 * Each unlock is noted on this device as it shows, and the server is told once: when the
 * celebration ends or the app is hidden. Closing it early counts the rest as seen too, and
 * `onMoreRewards` says how many went by; an app closed part way shows the rest next time.
 */
export function UnlockCelebrations({
  revision,
  mayAsk,
  ready,
  onWaiting,
  onOpenChange,
  onMoreRewards,
}: {
  /** The account's data revision; a new one means something was saved. */
  revision: string | null;
  mayAsk: boolean;
  /** It is their turn on screen (see launchPrompts), which they keep until they are closed. */
  ready: boolean;
  /** Told what is waiting for its turn: rewards just earned, or ones from before this visit. */
  onWaiting?: (waiting: 'earned-reward' | 'reward' | null) => void;
  /** Told when the celebration opens and closes, so other prompts can wait for it. */
  onOpenChange?: (open: boolean) => void;
  /** Told when it ends with rewards it did not show, which wait in the Collection. */
  onMoreRewards?: (more: MoreRewards) => void;
}) {
  const { user, updateUser } = useUserSession();
  const [pending, setPending] = useState(false);
  // Which celebration is showing is kept here, so one hidden for a while (by the live logger,
  // say) comes back where it was.
  const [found, setCelebrating] = useState<Celebrating | null>(null);
  const account = user?.id ?? null;
  const sex = user?.sex ?? null;
  const celebrating = found?.account === account ? found : null;
  const started = celebrating?.started === true;
  // Bumped when a check finishes, and when someone comes back to the app.
  const [looks, lookAgain] = useReducer((count: number) => count + 1, 0);
  const inUse = useAppInUse(lookAgain);
  const inFlight = useRef(false);
  /** What the server is being told, so hiding and leaving the app at once tells it only once. */
  const telling = useRef('');

  /** The account whose opening check is due or done; a later one follows a change. */
  const openedFor = useRef<string | null>(null);
  const earnedNow = useRef(false);
  useEffect(() => {
    if (!account || !revision) return;
    // Another device can change the training too, but not after a tap on this one.
    earnedNow.current = openedFor.current === account && controlUsed();
    openedFor.current = account;
    setPending(true);
  }, [account, revision, sex]);

  // The account a reply is for; a reply that comes back after a switch or sign-out is dropped.
  const latestAccount = useRef(account);
  latestAccount.current = account;
  useEffect(() => () => void (latestAccount.current = null), []);

  const tellServer = useCallback(async (owner: string) => {
    const shown = readShownUnlocks(owner);
    const keys = JSON.stringify(shown);
    if (!shown.length || telling.current === keys) return;
    telling.current = keys;
    try {
      await api.markUnlocksSeen({ ...seenUnlocks(shown), account: owner });
      writeShownUnlocks(owner, withoutUnlocks(readShownUnlocks(owner), shown));
    } catch {
      // Still noted on this device: the next check leaves them out and tells the server then.
    } finally {
      if (telling.current === keys) telling.current = '';
    }
  }, []);

  useEffect(() => {
    // One check at a time, and none while a celebration is on: what a save adds follows it.
    if (!pending || !mayAsk || !account || started || inFlight.current) return;
    const timer = window.setTimeout(() => {
      if (!inUse()) return;
      setPending(false);
      inFlight.current = true;
      const notedBefore = readShownUnlocks(account);
      api
        .profileUnlocks()
        .then(({ unlocks }) => {
          if (latestAccount.current !== account) return;
          // Left out too: what the server was told while it worked this answer out.
          const news = withoutUnlocks(unlocks, notedBefore);
          const fresh = withoutUnlocks(news, readShownUnlocks(account));
          // Of what this device has shown, only what the server still lists is left to tell.
          writeShownUnlocks(account, withoutUnlocks(unlocks, fresh));
          const queue = celebrationQueue(fresh, badgeLevel);
          if (queue.items.length)
            setCelebrating({
              account,
              unlocks: fresh,
              queue,
              earnedNow: earnedNow.current,
              started: false,
              step: 0,
            });
          else {
            setCelebrating(null);
            void tellServer(account);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          inFlight.current = false;
          lookAgain();
        });
    }, CHECK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [pending, mayAsk, account, started, looks, inUse, tellServer]);

  const kind = celebrating && (celebrating.earnedNow ? 'earned-reward' : 'reward');
  useEffect(() => {
    // An answer about to be replaced by a newer one waits, so what a save adds is shown with it.
    if (!started && (pending || inFlight.current)) onWaiting?.(null);
    else onWaiting?.(kind);
  }, [onWaiting, kind, started, pending, looks]);

  useEffect(() => {
    if (celebrating && !started && ready) setCelebrating({ ...celebrating, started: true });
  }, [celebrating, started, ready]);

  const shown = started && user !== null && ready;
  useEffect(() => onOpenChange?.(shown), [onOpenChange, shown]);

  // Noted once it is actually on screen, not when the reply came back while hidden.
  const step = celebrating?.step ?? 0;
  const latest = useRef(celebrating);
  latest.current = celebrating;
  useEffect(() => {
    const item = latest.current?.queue.items[step];
    if (!shown || !account || !item) return;
    const noted = readShownUnlocks(account);
    writeShownUnlocks(account, [...noted, ...withoutUnlocks(celebrationUnlocks(item), noted)]);
  }, [shown, account, step]);

  useEffect(() => {
    if (!started || !account) return;
    const leave = () => void tellServer(account);
    const changed = () => {
      if (document.visibilityState === 'hidden') leave();
    };
    document.addEventListener('visibilitychange', changed);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', changed);
      window.removeEventListener('pagehide', leave);
    };
  }, [started, account, tellServer]);

  if (!shown) return null;

  /** Done, the close button, Escape and Back all end here: whatever was not shown counts as seen. */
  function end() {
    const current = latest.current;
    if (!current) return;
    const owner = current.account;
    const { items, more } = current.queue;
    const passed = items.slice(0, current.step + 1).flatMap(celebrationUnlocks);
    const rest = withoutUnlocks(current.unlocks, passed);
    const noted = readShownUnlocks(owner);
    writeShownUnlocks(owner, [...noted, ...withoutUnlocks(rest, noted)]);
    void tellServer(owner);
    setCelebrating(null);
    const count = items.length - (current.step + 1) + more;
    if (count <= 0) return;
    const { kind, key } = items[current.step + 1]?.unlock ?? rest[0];
    onMoreRewards?.({ count, tab: kind === 'badge' ? 'badges' : 'borders', key });
  }

  return (
    <UnlockSpotlight
      items={celebrating.queue.items}
      user={user}
      initialIndex={celebrating.step}
      onIndexChange={(index) => setCelebrating((now) => now && { ...now, step: index })}
      onWear={async (key) => updateUser(await api.chooseProfileBorder(key))}
      onPin={async (key) => {
        const keys = [...(user.profile_badges ?? []).map((badge) => badge.key), key];
        const saved = await api.pinProfileBadges(keys);
        const byKey = new Map(saved.badges.map((badge) => [badge.key, badge]));
        const profileBadges: PinnedBadge[] = saved.pinned.flatMap((pinnedKey) => {
          const badge = byKey.get(pinnedKey);
          return badge
            ? [
                {
                  key: badge.key,
                  name: badge.name,
                  kind: badge.kind,
                  requirement: badge.requirement,
                  earned_on: badge.earned_on,
                },
              ]
            : [];
        });
        updateUser({ ...user, profile_badges: profileBadges });
      }}
      onClose={end}
    />
  );
}
