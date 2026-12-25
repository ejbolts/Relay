import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { api } from './api';
import { topOverlay } from './overlayBack';
import { useToastOnClose } from './useToastOnClose';
import { PopupDialog } from './PopupDialog';
import { ProfileAvatar } from './ProfileAvatar';
import { ProfileBadge } from './ProfileBadge';
import { badgeLevel } from './profileBadgeShapes';
import { MAX_PINNED_BADGES, badgeKindLabel } from './profileBadges';
import { RARITY_LABELS } from './profileBorderLabels';
import {
  alsoUnlockedLabel,
  celebrationQueue,
  type Celebration,
  type CelebrationGrade,
  type CelebrationQueue,
} from './profileUnlocks';
import type { PinnedBadge, User } from './types';
import { useUserSession } from './userContext';
import './unlockSpotlight.css';

/** A beat after the save, so the screen it lands on shows before the celebration covers it. */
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
          <span className="unlock-aurora" />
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
  more,
  user,
  initialIndex = 0,
  onIndexChange,
  onWear,
  onPin,
  onClose,
}: {
  items: Celebration[];
  /** Unlocks left out past the limit. */
  more: number;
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
          {last && more > 0 && (
            <p className="unlock-also">
              {more} more {more === 1 ? 'unlock' : 'unlocks'} in your Collection
            </p>
          )}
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

/**
 * Celebrates new borders and badges. After any save (a workout, cardio, a weigh-in) the data
 * revision changes; setting your sex can unlock strength borders too. Each change asks the
 * server what is new, once the app is `ready` (not mid-workout, no other prompt open), so a
 * workout's unlocks play on Home after it is finished. Unlocks are marked seen as they show.
 */
export function UnlockCelebrations({
  revision,
  ready,
  onOpenChange,
}: {
  /** The account's data revision; a new one means something was saved. */
  revision: string | null;
  ready: boolean;
  /** Told when the celebration opens and closes, so other prompts can wait for it. */
  onOpenChange?: (open: boolean) => void;
}) {
  const { user, updateUser } = useUserSession();
  const [pending, setPending] = useState(false);
  const [queue, setQueue] = useState<CelebrationQueue | null>(null);
  // Which celebration is showing, kept here so a celebration hidden for a while (by the live
  // logger, say) comes back where it was.
  const [step, setStep] = useState(0);
  // Bumped when a check finishes or is put off, so one still waiting runs next.
  const [checked, setChecked] = useState(0);
  const inFlight = useRef(false);
  const showingRef = useRef(false);
  const account = user?.id ?? null;
  const sex = user?.sex ?? null;

  useEffect(() => {
    if (account && revision) setPending(true);
  }, [account, revision, sex]);

  // The account a reply is for; a reply that comes back after a switch or sign-out is dropped.
  const latestAccount = useRef(account);
  latestAccount.current = account;
  useEffect(() => () => void (latestAccount.current = null), []);

  useEffect(() => {
    // One check at a time; one waiting behind it runs when it finishes.
    if (!pending || !ready || queue || !account || inFlight.current) return;
    const timer = window.setTimeout(() => {
      // Never over a sheet or dialog that is in use: look again until it has closed.
      if (topOverlay()) {
        setChecked((count) => count + 1);
        return;
      }
      setPending(false);
      inFlight.current = true;
      api
        .profileUnlocks()
        .then((data) => {
          if (latestAccount.current !== account) return;
          const next = celebrationQueue(data.unlocks, badgeLevel);
          if (!next.items.length) return;
          // A celebration already on screen keeps its place; these wait for the next check.
          if (showingRef.current) setPending(true);
          else {
            setStep(0);
            setQueue(next);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          inFlight.current = false;
          setChecked((count) => count + 1);
        });
    }, CHECK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [pending, ready, queue, account, checked]);

  const shown = queue !== null && user !== null && ready;
  showingRef.current = queue !== null;
  useEffect(() => onOpenChange?.(shown), [onOpenChange, shown]);

  // Marked seen once it is actually on screen, not when the reply came back while hidden.
  const markedRef = useRef<CelebrationQueue | null>(null);
  useEffect(() => {
    if (!shown || !queue || markedRef.current === queue) return;
    markedRef.current = queue;
    void api.markUnlocksSeen(queue.seen).catch(() => undefined);
  }, [shown, queue]);

  if (!shown) return null;
  return (
    <UnlockSpotlight
      items={queue.items}
      more={queue.more}
      user={user}
      initialIndex={step}
      onIndexChange={setStep}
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
      onClose={() => setQueue(null)}
    />
  );
}
