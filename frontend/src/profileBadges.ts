import { dayMonth } from './trainingSummary';
import type { BadgeGoal, BadgeKind, ChallengeRun, PinnedBadge, ProfileBadges } from './types';

/** The collection's badge groups, in order. A kind this build doesn't know joins the firsts. */
export const BADGE_GROUPS: readonly [string, (kind: string) => boolean][] = [
  ['Challenges', (kind) => kind === 'challenge'],
  ['Firsts', (kind) => kind !== 'challenge' && kind !== 'milestone'],
  ['Milestones', (kind) => kind === 'milestone'],
];

/** Badges a profile shows under the name. */
export const MAX_PINNED_BADGES = 4;

export const BADGE_KIND_LABELS: Record<BadgeKind, string> = {
  first: 'First',
  milestone: 'Milestone',
  challenge: 'Challenge',
};

/** "Challenge · 7 days" or "First"; an unknown kind from a newer server reads as "Badge". */
export function badgeKindLabel(badge: { kind: string; days?: number | null }): string {
  const label = BADGE_KIND_LABELS[badge.kind as BadgeKind] ?? 'Badge';
  return badge.days ? `${label} · ${badge.days} days` : label;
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

/** "5 days left", "Last day", or when an unfinished run ended. */
export function challengeRunLabel(run: ChallengeRun): string {
  if (run.status === 'active') {
    return run.days_left <= 1 ? 'Last day' : `${run.days_left} days left`;
  }
  return `Ended ${dayMonth(run.ends_on)}`;
}

const amount = (value: number) =>
  Number.isInteger(value) ? value.toLocaleString('en-AU') : value.toFixed(1);

/** "120 / 300 m" */
export function badgeGoalLabel(goal: BadgeGoal): string {
  const unit = goal.unit ? ` ${goal.unit}` : '';
  return `${amount(Math.min(goal.current, goal.target))} / ${amount(goal.target)}${unit}`;
}

export function badgeGoalPercent(goal: BadgeGoal): number {
  if (goal.target <= 0) return 100;
  return Math.round(Math.min(1, Math.max(0, goal.current / goal.target)) * 1000) / 10;
}

/** The pin list with `key` added or removed; null when adding would pass the limit. */
export function togglePinned(pinned: readonly string[], key: string): string[] | null {
  if (pinned.includes(key)) return pinned.filter((item) => item !== key);
  return pinned.length >= MAX_PINNED_BADGES ? null : [...pinned, key];
}

/** The profile row's badges, in pin order, from the account's full list. */
export function pinnedBadges(data: ProfileBadges): PinnedBadge[] {
  return data.pinned.flatMap((key) => {
    const badge = data.badges.find((item) => item.key === key && item.earned_on);
    return badge
      ? [{ key: badge.key, name: badge.name, kind: badge.kind, earned_on: badge.earned_on }]
      : [];
  });
}
