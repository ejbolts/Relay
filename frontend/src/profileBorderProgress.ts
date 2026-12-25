import { timeLeftLabel, timeLeftShort } from './timeLeft';
import type { ProfileBorder } from './types';

const amount = (value: number, places = 1) =>
  value.toLocaleString('en-GB', { maximumFractionDigits: places });

type BorderProgress = NonNullable<ProfileBorder['progress']>;

/** Seconds as minutes and seconds: 1530 reads as "25:30". */
const clock = (seconds: number) => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/**
 * "62 / 100 workouts": how far the account is, never past the target. A time reads the same
 * way, "25:00 / 22:00", and "– / 22:00" before a first try.
 */
export function borderProgressLabel(progress: BorderProgress): string {
  if (progress.kind === 'time') {
    if (progress.current <= 0) return `– / ${clock(progress.target)}`;
    return `${clock(Math.max(progress.current, progress.target))} / ${clock(progress.target)}`;
  }
  const shown = Math.min(progress.current, progress.target);
  // The server rounds each measure to its own places; a ratio's target can have two.
  return `${amount(shown, 2)} / ${amount(progress.target, 2)} ${progress.unit}`;
}

/**
 * How long a limited edition has left (hours on its last day), or how soon it opens. An earned one
 * stays, so it has no time left to count down.
 */
export function borderTimeLabel(border: ProfileBorder, now: Date = new Date()): string | null {
  const days = border.days_left;
  if (border.status === 'active' && days != null) {
    return border.unlocked ? null : timeLeftLabel(border.ends_on, days, now);
  }
  if (border.status === 'upcoming' && days != null) {
    return days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`;
  }
  if (border.status === 'ended') return 'Event over';
  return null;
}

/** The same, short enough for a tile: "43d", then "5h", while open, "Soon" before it opens. */
export function borderTimeBadge(border: ProfileBorder, now: Date = new Date()): string | null {
  if (border.status === 'active' && border.days_left != null && !border.unlocked) {
    return timeLeftShort(border.ends_on, border.days_left, now);
  }
  return border.status === 'upcoming' ? 'Soon' : null;
}

/**
 * How full the progress bar is, as a percentage with one decimal. For a time, less is better,
 * so the bar fills as the time comes down to the target.
 */
export function borderProgressPercent(progress: BorderProgress): number {
  if (progress.target <= 0) return 100;
  const share =
    progress.kind === 'time'
      ? progress.current > 0
        ? progress.target / progress.current
        : 0
      : progress.current / progress.target;
  return Math.round(Math.min(1, Math.max(0, share)) * 1000) / 10;
}

/**
 * An award's name on its tile, with a tier's numeral held to the word before it: "Bench" over
 * "Club III". Cardiomaniac is too long to share a line with its numeral, so it may break in two.
 */
export const tileName = (name: string) =>
  name.replace(/ (?=[IVX]+$)/, '\u00a0').replace(/^Cardiomaniac/, 'Cardio\u00admaniac');

/** A single border, or a family's tiers from the easiest. */
export type BorderSet = ProfileBorder[];

/** Groups in order, each with its borders and families in the order the server lists them. */
export function borderSets(borders: ProfileBorder[]): [string, BorderSet[]][] {
  const groups = new Map<string, BorderSet[]>();
  const families = new Map<string, BorderSet>();
  for (const border of borders) {
    const sets = groups.get(border.group) ?? [];
    groups.set(border.group, sets);
    if (!border.family) {
      sets.push([border]);
      continue;
    }
    const family = families.get(border.family);
    if (family) family.push(border);
    else {
      const created = [border];
      families.set(border.family, created);
      sets.push(created);
    }
  }
  for (const family of families.values()) family.sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
  return [...groups];
}

/** The tier a set shows: the one worn, else the highest earned, else the first. */
export function shownTier(set: BorderSet, worn: string | null): ProfileBorder {
  return (
    set.find((border) => border.key === worn) ??
    [...set].reverse().find((border) => border.unlocked) ??
    set[0]
  );
}
