import { timeLeftLabel, timeLeftShort } from './timeLeft';
import { dayMonth } from './trainingSummary';
import type {
  ProfileBadge,
  BadgeGoal,
  BadgeKind,
  ChallengeRun,
  PinnedBadge,
  ProfileBadges,
} from './types';

/** The collection's badge groups, in order. A kind this build doesn't know joins the badges. */
export const BADGE_GROUPS: readonly [string, (kind: string) => boolean][] = [
  ['Challenges', (kind) => kind === 'challenge'],
  ['Badges', (kind) => kind !== 'challenge'],
];

/** Badges a profile shows under the name. */
export const MAX_PINNED_BADGES = 4;

export const BADGE_KIND_LABELS: Record<BadgeKind, string> = {
  badge: 'Badge',
  challenge: 'Challenge',
};

/** "Challenge · 7 days" or "Badge"; an unknown kind from a newer server reads as "Badge". */
export function badgeKindLabel(badge: { kind: string; days?: number | null }): string {
  const label = BADGE_KIND_LABELS[badge.kind as BadgeKind] ?? 'Badge';
  return badge.days ? `${label} · ${badge.days} days` : label;
}

type Tiered = { key: string; family?: string | null; tier?: number | null };

/**
 * Badges as their families, each easiest tier first, in the order the families first appear. A
 * badge without a family is a family of one.
 */
export function badgeSets<T extends Tiered>(badges: readonly T[]): T[][] {
  const sets = new Map<string, T[]>();
  for (const badge of badges) {
    const id = badge.family ? `family:${badge.family}` : `badge:${badge.key}`;
    const set = sets.get(id) ?? [];
    set.push(badge);
    sets.set(id, set);
  }
  return [...sets.values()].map((set) => [...set].sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0)));
}

/** The tier a family's tile shows: its best tier earned, else its first. */
export function shownBadgeTier<T extends { earned_on?: string | null }>(set: readonly T[]): T {
  return [...set].reverse().find((badge) => badge.earned_on) ?? set[0];
}

function shortDate(day?: string | null): string | null {
  const match = typeof day === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
  if (!match) return null;
  const [, , month, date] = match.map(Number);
  if (month < 1 || month > 12 || date < 1 || date > 31) return null;
  return `${dayMonth(match[0])} ${match[1]}`;
}

/** "Earned 14 Nov 2026", or null when the day is missing or unreadable. */
export function badgeEarnedLabel(day?: string | null): string | null {
  const shown = shortDate(day);
  return shown ? `Earned ${shown}` : null;
}

/** "5 days left", "5 hours left" on the last day, or when an unfinished run ended. */
export function challengeRunLabel(run: ChallengeRun, now: Date = new Date()): string {
  if (run.status === 'active') return timeLeftLabel(run.ends_on, run.days_left, now);
  return `Ended ${dayMonth(run.ends_on)}`;
}

/** A running challenge's tile chip: "5d", then "5h" and "42m". */
export function challengeRunShort(run: ChallengeRun, now: Date = new Date()): string {
  return timeLeftShort(run.ends_on, run.days_left, now);
}

const amount = (value: number) =>
  Number.isInteger(value) ? value.toLocaleString('en-AU') : value.toFixed(1);

/** Seconds as minutes and seconds: 1294 reads as "21:34". */
const clock = (seconds: number) => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/** "120 / 300 m", or for a time "21:34 / 21:00", never better than the target. */
export function badgeGoalLabel(goal: BadgeGoal): string {
  if (goal.kind === 'time') {
    return `${clock(Math.max(goal.current, goal.target))} / ${clock(goal.target)}`;
  }
  const unit = goal.unit ? ` ${goal.unit}` : '';
  return `${amount(Math.min(goal.current, goal.target))} / ${amount(goal.target)}${unit}`;
}

/** How full a goal's bar is; for a time, less is better, so it fills as the time comes down. */
export function badgeGoalPercent(goal: BadgeGoal): number {
  if (goal.target <= 0) return 100;
  const share =
    goal.kind === 'time'
      ? goal.current > 0
        ? goal.target / goal.current
        : 0
      : goal.current / goal.target;
  return Math.round(Math.min(1, Math.max(0, share)) * 1000) / 10;
}

/** The pin list with `key` added or removed; null when adding would pass the limit. */
export function togglePinned(pinned: readonly string[], key: string): string[] | null {
  if (pinned.includes(key)) return pinned.filter((item) => item !== key);
  return pinned.length >= MAX_PINNED_BADGES ? null : [...pinned, key];
}

/** The pinned key in a family, if one of its tiers is pinned. */
export function pinnedInSet(set: readonly { key: string }[], pinned: readonly string[]) {
  return set.find((badge) => pinned.includes(badge.key))?.key ?? null;
}

/** The profile row's badges, in pin order, from the account's full list. */
export function pinnedBadges(data: ProfileBadges): PinnedBadge[] {
  return data.pinned.flatMap((key) => {
    const badge = data.badges.find((item) => item.key === key && item.earned_on);
    return badge
      ? [
          {
            key: badge.key,
            name: badge.name,
            kind: badge.kind,
            requirement: badge.requirement,
            family: badge.family ?? null,
            tier: badge.tier ?? null,
            earned_on: badge.earned_on,
          },
        ]
      : [];
  });
}

/** How many badges are pinned of the most allowed: "2/4". */
export function pinnedCountLabel(pinned: readonly string[]): string {
  return `${Math.min(pinned.length, MAX_PINNED_BADGES)}/${MAX_PINNED_BADGES}`;
}

/** The profile row's slots in pin order, an empty slot as null, always MAX_PINNED_BADGES long. */
export function pinnedSlots(data: ProfileBadges): (PinnedBadge | null)[] {
  return profileBadgeSlots(pinnedBadges(data));
}

export const EMPTY_BADGE_PATH = 'M20 1 37.3 11v18L20 39 2.7 29V11z';

export function profileBadgeSlots(badges: readonly PinnedBadge[]): (PinnedBadge | null)[] {
  const shown = badges.slice(0, MAX_PINNED_BADGES);
  return [...shown, ...Array<null>(MAX_PINNED_BADGES - shown.length).fill(null)];
}

/** The pick to start on: the asked-for badge, else a pinned one, an earned one or the first. */
export function startingKey(data: ProfileBadges, wanted?: string | null): string | null {
  const keys = data.badges.map((badge) => badge.key);
  if (wanted && keys.includes(wanted)) return wanted;
  const earned = badgeSets(data.badges).find((set) => set.some((badge) => badge.earned_on));
  return (
    data.pinned.find((key) => keys.includes(key)) ??
    (earned ? shownBadgeTier(earned).key : null) ??
    keys[0] ??
    null
  );
}

/** A family's challenge run, while one of its tiers is still to earn. */
export function setRun(set: ProfileBadge[]) {
  return set.find((badge) => !badge.earned_on && badge.run)?.run ?? null;
}

/** Inspect a locked tier directly, or show the next goal alongside an earned badge. */
export function badgeProgressTier(set: readonly ProfileBadge[], selected: ProfileBadge) {
  return selected.earned_on ? set.find((item) => !item.earned_on) : selected;
}

/** One preview bar per goal. Finished challenge attempts no longer count. */
export function badgeGoals(tier?: ProfileBadge): BadgeGoal[] {
  if (tier?.progress) return [tier.progress];
  return tier?.run?.status === 'active' ? tier.run.goals : [];
}
