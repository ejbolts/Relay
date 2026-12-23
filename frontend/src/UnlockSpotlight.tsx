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
import { readLastUser } from './deviceAccount';
import { topOverlay } from './overlayBack';
import { PopupDialog } from './PopupDialog';
import { ProfileAvatar } from './ProfileAvatar';
import { ProfileBadge } from './ProfileBadge';
import { badgeLevel } from './profileBadgeShapes';
import { MAX_PINNED_BADGES, badgeKindLabel } from './profileBadges';
import { RARITY_LABELS } from './profileBorderLabels';
import type { CollectionPlace } from './ProfileBorderPicker';
import {
  MAX_CELEBRATIONS,
  alsoUnlockedLabel,
  celebrationQueue,
  celebrationUnlocks,
  unlockKeys,
  withoutUnlocks,
  type Celebration,
  type CelebrationGrade,
  type CelebrationQueue,
} from './profileUnlocks';
import { readShownUnlocks, writeShownUnlocks } from './shownUnlocks';
import { useToast } from './Toast';
import type { PinnedBadge, ProfileUnlock, User } from './types';
import { IN_USE_MS, useAppInUse } from './useAppInUse';
import { useUserSession } from './userContext';
import './unlockSpotlight.css';

/** A beat after a save before asking, so one that follows at once is covered by the same check. */
const CHECK_DELAY_MS = 700;
/** The screen is seen for a moment after what covered it has gone, then the celebration opens. */
const OPEN_DELAY_MS = 250;
/** An answer that has waited longer than this is asked for again: another device may have shown it. */
const ANSWER_KEPT_MS = IN_USE_MS;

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
          <p className="unlock-requirement">{unlock.requirement}</p>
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
  answeredAt: number;
  unlocks: ProfileUnlock[];
  queue: CelebrationQueue;
  started: boolean;
  step: number;
}

/** The unlocks of the celebrations up to and including the one at `step`. */
const unlocksUpTo = ({ queue, step }: Celebrating): ProfileUnlock[] =>
  queue.items.slice(0, step + 1).flatMap(celebrationUnlocks);

/** The same celebration, with what is still to come worked out again from a later answer. */
function withRest(current: Celebrating, listed: ProfileUnlock[]): Celebrating {
  const passed = current.queue.items.slice(0, current.step + 1);
  const shown = unlocksUpTo(current);
  const unlocks = [...shown, ...withoutUnlocks(listed, shown)];
  const rest = celebrationQueue(
    unlocks.slice(shown.length),
    badgeLevel,
    MAX_CELEBRATIONS - passed.length,
  );
  const items = [...passed, ...rest.items];
  return { ...current, unlocks, queue: { items, more: rest.more, seen: unlockKeys(unlocks) } };
}

/**
 * Celebrates new borders and badges. After any save (a workout, cardio, a weigh-in) the data
 * revision changes; setting your sex can unlock strength borders too. Each change asks the server
 * what is new once the app `mayAsk` (not mid-workout, no prompt open), so a workout's unlocks are
 * asked for behind its finish pop-up. They play once the app is `ready` for them and someone is
 * in front of it.
 *
 * Each unlock is noted on this device as it shows, and the server is told once: when the
 * celebration ends or the app is hidden. Closing it early counts the rest as seen too, and
 * `onMoreRewards` says how many went by; an app closed part way shows the rest next time.
 */
export function UnlockCelebrations({
  revision,
  mayAsk,
  ready,
  onOpenChange,
  onMoreRewards,
}: {
  /** The account's data revision; a new one means something was saved. */
  revision: string | null;
  mayAsk: boolean;
  ready: boolean;
  /** Told when the celebration opens and closes, so other prompts can wait for it. */
  onOpenChange?: (open: boolean) => void;
  /** Told when it ends with rewards it did not show, which wait in the Collection. */
  onMoreRewards?: (more: MoreRewards) => void;
}) {
  const { user, updateUser } = useUserSession();
  const { active: toastActive } = useToast();
  const [pending, setPending] = useState(false);
  // Which celebration is showing is kept here, so one hidden for a while (by the live logger,
  // say) comes back where it was.
  const [found, setCelebrating] = useState<Celebrating | null>(null);
  const account = user?.id ?? null;
  const sex = user?.sex ?? null;
  const celebrating = found?.account === account ? found : null;
  const started = celebrating?.started === true;
  // Bumped when a check finishes, and when something in the way may have gone.
  const [looks, lookAgain] = useReducer((count: number) => count + 1, 0);
  // When the screen was last free; the celebration opens a beat after that.
  const freeSince = useRef(0);
  const inUse = useAppInUse(() => {
    freeSince.current = Date.now();
    lookAgain();
  });
  const inFlight = useRef(false);
  /** What the server is being told, so hiding and leaving the app at once tells it only once. */
  const telling = useRef('');

  useEffect(() => {
    if (account && revision) setPending(true);
  }, [account, revision, sex]);

  // The account a reply is for; a reply that comes back after a switch or sign-out is dropped.
  const latestAccount = useRef(account);
  latestAccount.current = account;
  useEffect(() => () => void (latestAccount.current = null), []);

  const tellServer = useCallback(async (owner: string) => {
    const shown = readShownUnlocks(owner);
    // Another tab may have signed someone else in here, whose rewards these are not.
    const signedIn = readLastUser()?.id ?? owner;
    const keys = JSON.stringify(shown);
    if (!shown.length || signedIn !== owner || telling.current === keys) return;
    telling.current = keys;
    try {
      await api.markUnlocksSeen(unlockKeys(shown));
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
              answeredAt: Date.now(),
              unlocks: fresh,
              queue,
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

  useEffect(() => {
    if (ready && !toastActive) freeSince.current = Date.now();
  }, [ready, toastActive]);

  useEffect(() => {
    // Never under a toast, which would cover its title and close button.
    if (!celebrating || started || !ready || toastActive || pending || inFlight.current) return;
    const open = () => {
      if (!inUse()) return;
      if (topOverlay()) {
        // Never over a sheet or dialog that is in use: look again until it has closed.
        freeSince.current = Date.now();
        lookAgain();
      } else if (Date.now() - celebrating.answeredAt >= ANSWER_KEPT_MS) {
        setCelebrating(null);
        setPending(true);
      } else setCelebrating({ ...celebrating, started: true });
    };
    const wait = freeSince.current + OPEN_DELAY_MS - Date.now();
    if (wait <= 0) {
      open();
      return;
    }
    const timer = window.setTimeout(open, wait);
    return () => window.clearTimeout(timer);
  }, [celebrating, started, ready, toastActive, pending, looks, inUse]);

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
      if (document.visibilityState === 'hidden') {
        leave();
        return;
      }
      // Another device may have gone on with the rest meanwhile, so check what is still new.
      const current = latest.current;
      if (!current || current.unlocks.length === unlocksUpTo(current).length) return;
      api
        .profileUnlocks()
        .then(({ unlocks }) => {
          if (latestAccount.current !== account) return;
          const listed = withoutUnlocks(unlocks, readShownUnlocks(account));
          setCelebrating((now) => now && withRest(now, listed));
        })
        .catch(() => undefined);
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
    const rest = withoutUnlocks(current.unlocks, unlocksUpTo(current));
    const noted = readShownUnlocks(owner);
    writeShownUnlocks(owner, [...noted, ...withoutUnlocks(rest, noted)]);
    void tellServer(owner);
    setCelebrating(null);
    const { items, more } = current.queue;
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
